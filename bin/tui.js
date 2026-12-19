import { stdin, stdout } from "node:process";
import { emitKeypressEvents } from "node:readline";
import { filterMenu, frame, safe } from "./screen.js";
import { catalog, connect, discover } from "../src/models.js";

const esc = "\x1b[";
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const previous = (s, i) =>
  i ? segmenter.segment(s).containing(i - 1).index : 0;
const next = (s, i) =>
  i >= s.length
    ? s.length
    : i + segmenter.segment(s).containing(i).segment.length;

export class Terminal {
  constructor(props, input = stdin, output = stdout) {
    Object.assign(this, {
      source: input,
      sink: output,
      offset: 0,
      maxOffset: 0,
      panel: true,
      detail: false,
      input: "",
      pos: 0,
      delta: "",
      activity: [],
      extra: [],
      output: "",
      hint: "",
      history: [],
      index: 0,
      cache: new WeakMap(),
      ...props,
    });
  }
  open() {
    this.original = this.source.isRaw;
    emitKeypressEvents(this.source);
    this.source.setRawMode(true);
    this.source.on("keypress", this.key);
    this.source.resume();
    this.sink.on("resize", this.resize);
    process.once("exit", this.close);
    for (const sig of ["SIGTERM", "SIGHUP"]) process.once(sig, this.terminate);
    this.sink.write(
      esc + "?1049h" + esc + "?25l" + esc + "?2004h" + esc + "?7l" + esc + "2J",
    );
    this.timer = setInterval(() => {
      if (this.busy) this.draw();
    }, 95);
    this.resize();
  }
  close = () => {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.pending);
    this.source.off("keypress", this.key);
    this.sink.off("resize", this.resize);
    process.off("exit", this.close);
    for (const sig of ["SIGTERM", "SIGHUP"]) process.off(sig, this.terminate);
    this.source.setRawMode(!!this.original);
    this.source.pause();
    this.sink.write(
      esc + "0m" + esc + "?7h" + esc + "?2004l" + esc + "?1049l" + esc + "?25h",
    );
  };
  terminate = () => {
    this.close();
    process.exit(1);
  };
  resize = () => {
    this.last = [];
    this.draw();
  };
  draw = () => {
    if (this.closed) return;
    clearTimeout(this.pending);
    this.pending = null;
    const rows = this.sink.rows || 24,
      cols = this.sink.columns || 80;
    this.tiny = cols < 34 || rows < 13;
    const { lines, cursor } = this.tiny
      ? { lines: ["Resize Atlas to 34 × 13"] }
      : frame(this, cols, rows);
    let batch = "";
    for (let i = 0; i < rows; i++) {
      const s = lines[i] || "";
      if (this.last[i] !== s) {
        this.last[i] = s;
        batch += esc + (i + 1) + ";1H" + esc + "2K" + s;
      }
    }
    const caret = cursor
      ? esc + cursor[0] + ";" + cursor[1] + "H" + esc + "?25h"
      : "";
    if (batch || caret !== this.caret) {
      this.sink.write(esc + "?25l" + batch + caret);
      this.caret = caret;
    }
  };
  refresh() {
    this.pending ??= setTimeout(this.draw, 25);
  }
  sync(props) {
    if (props.session !== this.session) {
      this.offset = 0;
      this.activity = [];
      this.extra = [];
    }
    if (props.model !== this.model) this.routed = "";
    Object.assign(this, props);
    this.draw();
  }
  print(...args) {
    this.extra.push(safe(args.join(" ")).slice(-64000));
    this.extra = this.extra.slice(-100);
    this.offset = 0;
    this.refresh();
  }
  begin(steer, controller) {
    this.busy = true;
    this.steer = steer;
    this.controller = controller;
    this.status = "Preparing";
    this.started = Date.now();
    this.delta = "";
    this.output = "";
    this.hint = "";
    this.routed = "";
    this.draw();
  }
  finish() {
    this.busy = false;
    this.controller = null;
    this.steer = null;
    this.status = "";
    this.output = "";
    if (this.delta) this.print("Interrupted reply\n" + this.delta);
    this.delta = "";
    this.draw();
  }
  emit(e) {
    switch (e.type) {
      case "delta":
        this.delta += e.text;
        this.status = "Writing";
        break;
      case "output":
        this.output = (this.output + e.text).slice(-3000);
        break;
      case "message":
        this.delta = "";
        this.output = "";
        break;
      case "status":
        this.status =
          e.text +
          (e.step ? " · " + e.step + (e.limit ? "/" + e.limit : "") : "");
        break;
      case "context":
        this.routed = e.model;
        break;
      case "worker":
        this.status = e.text;
        break;
      case "tool":
        this.status = e.call.name;
        this.activity.push(e.call.name);
        this.activity = this.activity.slice(-6);
        break;
      case "warning":
        this.print(e.text);
        break;
    }
    this.refresh();
  }
  approve(d) {
    if (!this.controller || this.controller.signal.aborted) return false;
    return new Promise((resolve) => {
      const { signal } = this.controller;
      const cancel = () => this.approval?.resolve(false);
      this.offset = 0;
      this.approval = {
        title: d.title,
        detail: d.detail || "",
        start: 0,
        resolve: (value) => {
          signal.removeEventListener("abort", cancel);
          this.approval = null;
          resolve(value);
          this.draw();
        },
      };
      signal.addEventListener("abort", cancel, { once: true });
      this.draw();
    });
  }
  ask(label, secret = false, note = "", title = "") {
    return new Promise((resolve) => {
      this.offset = 0;
      this.field = {
        label,
        title,
        secret,
        note,
        value: "",
        pos: 0,
        resolve: (value) => {
          this.field = null;
          resolve(value);
          this.refresh();
        },
      };
      this.draw();
    });
  }
  pick(groups, free = false, note = "", title = "") {
    return new Promise((resolve) => {
      const tabs = Object.keys(groups);
      this.menu = {
        tabs,
        tab: 0,
        title: title || tabs[0],
        groups,
        note,
        free,
        query: "",
        resolve: (value) => {
          this.menu = null;
          resolve(value);
          this.refresh();
        },
      };
      filterMenu(this.menu);
      this.draw();
    });
  }
  prompt() {
    return new Promise((resolve) => {
      this.submit = (line) => {
        this.submit = null;
        this.extra = [];
        this.hint = "";
        this.offset = 0;
        resolve(line);
      };
      this.draw();
    });
  }
  prefill(s) {
    this.input = s;
    this.pos = s.length;
    this.refresh();
  }
  edit(value, pos) {
    if (this.field) {
      this.field.value = value;
      this.field.pos = pos;
    } else {
      this.input = value;
      this.pos = pos;
    }
    this.refresh();
  }
  insert(text) {
    const f = this.field || this,
      s = this.field ? f.value : f.input;
    const v = safe(text)
      .replace(/\r/g, "\n")
      .slice(0, Math.max(0, (this.field ? 8192 : 64000) - s.length));
    this.edit(s.slice(0, f.pos) + v + s.slice(f.pos), f.pos + v.length);
  }
  key = (str, k = {}) => {
    const name = k.name,
      seq = k.sequence || str || "";
    const cancel = name === "escape" || (k.ctrl && name === "c");
    const enter = name === "return" || name === "enter";
    if (name === "paste-start") {
      this.paste = "";
      return;
    }
    if (this.paste !== undefined) {
      if (name !== "paste-end") {
        if (this.paste.length < 64000) this.paste += seq;
        return;
      }
      const text = this.paste.replace(/\r\n?/g, "\n");
      this.paste = undefined;
      if (!this.approval && !this.menu && !this.tiny)
        this.insert(this.field ? text.replace(/\n/g, "") : text);
      return;
    }
    if (this.approval) {
      const a = this.approval;
      if (cancel || name === "n") return a.resolve(false);
      if (!this.tiny && str === "y" && !k.ctrl && !k.meta)
        return a.resolve(true);
      a.start += { up: -1, down: 1, pageup: -10, pagedown: 10 }[name] || 0;
      this.draw();
      return;
    }
    if (this.menu) {
      const m = this.menu;
      if (cancel) return m.resolve();
      if (this.tiny) return;
      if (enter) {
        if (m.shown[m.index]) m.resolve(m.shown[m.index].value);
        return;
      }
      if (["up", "down", "pageup", "pagedown"].includes(name)) {
        const step = { up: -1, down: 1, pageup: -8, pagedown: 8 }[name];
        m.index = Math.max(0, Math.min(m.shown.length - 1, m.index + step));
      } else {
        if (name === "tab" || name === "right" || name === "left") {
          m.tab =
            (m.tab + (name === "left" || k.shift ? -1 : 1) + m.tabs.length) %
            m.tabs.length;
          m.query = "";
        } else if (name === "backspace")
          m.query = m.query.slice(0, previous(m.query, m.query.length));
        else if (k.ctrl && name === "u") m.query = "";
        else if (str && !k.ctrl && !k.meta)
          m.query = (m.query + safe(str)).slice(0, 240);
        filterMenu(m);
      }
      this.refresh();
      return;
    }
    if (cancel) {
      if (this.field)
        return this.field.resolve(this.field.secret ? undefined : "");
      if (this.busy) {
        this.controller.abort();
        return;
      }
      if (this.input) this.prefill("");
      else if (k.ctrl) this.submit?.("/exit");
      else {
        this.extra = [];
        this.offset = 0;
        this.refresh();
      }
      return;
    }
    if (k.ctrl && name === "d" && !this.busy && !this.field && !this.input)
      return this.submit?.("/exit");
    if (this.tiny) return;
    if (!this.field) {
      if (k.ctrl && name === "b") {
        this.panel = !this.panel;
        this.draw();
        return;
      }
      if (k.ctrl && name === "t") {
        this.detail = !this.detail;
        this.draw();
        return;
      }
      if (k.ctrl && name === "l") {
        this.resize();
        return;
      }
      if (
        name === "pageup" ||
        name === "pagedown" ||
        (name === "end" && this.offset)
      ) {
        this.offset =
          name === "end"
            ? 0
            : this.offset +
              (name === "pageup" ? 1 : -1) * Math.max(3, this.sink.rows - 11);
        this.draw();
        return;
      }
      if (!this.busy && this.submit) {
        const shortcut =
          k.ctrl && { k: "/pick", r: "/resume", p: "/model", n: "/new" }[name];
        if (shortcut) return this.submit(shortcut);
        if (name === "tab" && this.input === "/") {
          this.prefill("");
          return this.submit("/pick");
        }
        if (name === "tab" && this.input.startsWith("/")) {
          const choices = Object.keys(this.commands).filter((v) =>
            v.startsWith(this.input),
          );
          if (choices.length === 1) this.prefill(choices[0] + " ");
          else {
            this.hint = choices.join("  ");
            this.refresh();
          }
          return;
        }
        if (name === "up" || name === "down") {
          if (this.index === this.history.length) this.draft = this.input;
          this.index = Math.max(
            0,
            Math.min(
              this.history.length,
              this.index + (name === "up" ? -1 : 1),
            ),
          );
          this.prefill(this.history[this.index] ?? this.draft ?? "");
          return;
        }
      }
    }
    const f = this.field || this,
      s = this.field ? f.value : f.input,
      i = f.pos;
    if (enter || seq === "\x1b\r") {
      if (this.field) return this.field.resolve(s.trim());
      if (k.meta || k.shift || seq === "\x1b\r" || (name === "enter" && k.ctrl))
        return this.insert("\n");
      if (!s.trim() || (!this.submit && !this.busy)) return;
      if (this.busy && (!this.steer || s.trim().startsWith("/"))) {
        this.print("Wait for this task to finish before using commands.");
        return;
      }
      if (!/^\/login\s/.test(s)) this.history.push(s);
      this.history = this.history.slice(-120);
      this.index = this.history.length;
      this.prefill("");
      this.offset = 0;
      if (this.busy) this.steer(s);
      else this.submit(s.trim());
      return;
    }
    if (name === "home" || (k.ctrl && name === "a")) return this.edit(s, 0);
    if (name === "end" || (k.ctrl && name === "e"))
      return this.edit(s, s.length);
    if (name === "left") return this.edit(s, previous(s, i));
    if (name === "right") return this.edit(s, next(s, i));
    if (name === "backspace" || (k.ctrl && ["u", "w"].includes(name))) {
      const j =
        k.ctrl && name === "u"
          ? 0
          : k.ctrl && name === "w"
            ? s.slice(0, i).replace(/\S+\s*$/, "").length
            : previous(s, i);
      return this.edit(s.slice(0, j) + s.slice(i), j);
    }
    if (name === "delete")
      return this.edit(s.slice(0, i) + s.slice(next(s, i)), i);
    if (str && !k.ctrl && !k.meta) this.insert(str);
  };
}

export async function setup(t, id, first = false) {
  const { providers, protocols } = catalog();
  let local = false;
  if (first) {
    const path = await t.pick(
      {
        Start: [
          {
            title: "Connect a provider",
            detail: "Use an API key",
            value: "cloud",
          },
          {
            title: "Use a local model",
            detail: "Ollama or LM Studio",
            value: "local",
          },
          { title: "Explore Atlas", detail: "Set up later", value: "skip" },
        ],
      },
      false,
      "Start with a model, or look around first. Use Ctrl K to find commands whenever you're ready.",
      "Welcome to Atlas",
    );
    if (!path || path === "skip") return;
    local = path === "local";
  }
  if (!id) {
    const options = providers
      .filter((p) => !first || ["ollama", "lmstudio"].includes(p.id) === local)
      .map((p) => ({
        title: p.name || p.id,
        value: p.id,
        detail: p.ready ? "Configured" : p.id,
      }));
    if (!local)
      options.push({
        title: "Custom endpoint",
        detail: "Bring your own server",
        value: "custom",
      });
    id = await t.pick(
      { "Choose a provider": options },
      false,
      local
        ? "Start the model server on this computer first."
        : "Prompts, attached content and tool results can be sent to this provider.",
    );
  }
  if (!id) return;
  let baseUrl, api;
  const p = providers.find((p) => p.id === id);
  if (id === "custom") {
    id = await t.ask(
      "Provider name",
      false,
      "Use a short lowercase name without spaces.",
    );
    if (!id) return;
    baseUrl = await t.ask(
      "Base URL",
      false,
      "Include the API version, for example https://example.com/v1",
    );
    if (!baseUrl) return;
    api = await t.pick({
      Protocol: protocols.map((s) => ({ title: s, value: s })),
    });
    if (!api) return;
  } else if (!p) throw Error("Unknown provider");
  let models = p?.models || [],
    note =
      "Choose a model or type its exact ID for " +
      id +
      ". You can switch later with Ctrl P.";
  if (!baseUrl && ["ollama", "lmstudio"].includes(id)) {
    const ctl = new AbortController();
    t.begin(null, ctl);
    t.status = "Checking installed models";
    t.draw();
    try {
      models = await discover(
        id,
        AbortSignal.any([ctl.signal, AbortSignal.timeout(3500)]),
      );
      note =
        "Models available on " +
        p.name +
        ". Type an exact model ID to use another.";
    } catch {
      if (ctl.signal.aborted) return;
      note =
        "Could not list local models. Start " +
        p.name +
        " and check the model ID. These are suggestions.";
    } finally {
      t.finish();
    }
  }
  const model = await t.pick(
    { "Choose a model": models.map((s) => ({ title: s, value: s })) },
    true,
    note,
  );
  if (!model) return;
  let key = "";
  if (!["bedrock", "ollama", "lmstudio"].includes(id)) {
    const optional = baseUrl || p.ready;
    key = await t.ask(
      "API key",
      true,
      (optional
        ? "Leave blank to keep existing credentials or use a keyless endpoint. "
        : "") +
        "Your key is hidden here and excluded from history. No test prompt is sent.",
      "Connect " + id + " / " + model,
    );
    if (key === undefined) return;
    if (!key && !optional)
      throw Error(
        "An API key is required for " + id + ". Use /login to try again.",
      );
  }
  connect({ id, baseUrl, api, model, key });
  t.hint = "Model saved · Ctrl P to switch";
  return id + "/" + model;
}
