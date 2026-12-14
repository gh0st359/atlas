import width from "string-width";
import { stripVTControlCharacters } from "node:util";
import { basename } from "node:path";
import { rank } from "./picker.js";
import { totals } from "../src/agent.js";

const palette = {
  blue: 75,
  ice: 111,
  muted: 245,
  faint: 240,
  ok: 78,
  warn: 215,
  red: 203,
  code: 116,
};
const color = (n, s) =>
  process.env.NO_COLOR ? s : "\x1b[" + n + "m" + s + "\x1b[0m";
const ink = (k, s) => color("38;5;" + palette[k], s);
const quiet = (s) => ink("muted", s),
  blue = (s) => ink("blue", s),
  bold = (s) => color(1, s);
export const safe = (s) =>
  stripVTControlCharacters(String(s ?? ""))
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, "  ")
    .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "");
const clean = (s) => safe(s).replaceAll("\n", " ");
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function glyphs(s) {
  return /^[\x20-\x7e]*$/.test(s)
    ? s
    : Array.from(segmenter.segment(s), (v) => v.segment);
}
function short(s, n) {
  s = clean(s);
  if (width(s) <= n) return s;
  let out = "",
    size = 0;
  for (const c of glyphs(s)) {
    size += width(c);
    if (size >= n) break;
    out += c;
  }
  return out + "…";
}
const pad = (s, n) => s + " ".repeat(Math.max(0, n - width(s)));
export function wrap(text, w, words = false) {
  const lines = [];
  for (const raw of safe(text).split("\n")) {
    let row = "",
      size = 0;
    for (const c of glyphs(raw)) {
      const n = c.length === 1 && c.charCodeAt(0) < 127 ? 1 : width(c);
      if (size + n > w) {
        const split = words && c !== " " ? row.lastIndexOf(" ") : -1;
        if (split > 0) {
          lines.push(row.slice(0, split));
          row = row.slice(split + 1);
          size = width(row);
        } else {
          lines.push(row);
          row = "";
          size = 0;
          if (words && c === " ") continue;
        }
      }
      row += c;
      size += n;
    }
    lines.push(row);
  }
  return lines;
}
function markdown(text, w) {
  let code = false;
  return wrap(text, w, !text.includes("```")).map((line) => {
    if (line.startsWith("```")) {
      code = !code;
      return quiet("─ " + (code ? line.slice(3) : ""));
    }
    if (code) return ink("code", line);
    if (/^#{1,5} /.test(line))
      return bold(ink("ice", line.replace(/^#+ /, "")));
    return line
      .replace(/\*\*([^*]+)\*\*/g, (_, s) => bold(s))
      .replace(/`([^`]+)`/g, (_, s) => ink("code", s));
  });
}
function feed(t, w) {
  const lines = [];
  const print = (prefix, text, tone = (s) => s, words = false) => {
    for (const line of wrap(text, w - width(prefix), words))
      lines.push(prefix + tone(line));
  };
  for (const m of t.session.messages) {
    const prev = t.cache.get(m);
    if (prev?.w === w && prev.detail === t.detail) {
      lines.push(...prev.lines);
      continue;
    }
    const start = lines.length;
    if (m.role === "user") {
      lines.push("", blue("  ┃ ") + bold(m.steering ? "Follow-up" : "You"));
      print(blue("  ┃ "), m.text, undefined, true);
      if (m.files?.length) print("    ", m.files.join(" · "), quiet);
    } else if (m.role === "assistant") {
      if (m.text) {
        lines.push(
          "",
          blue("  ◢ ") + bold("Atlas") + quiet("   " + short(m.model, w - 16)),
        );
        for (const row of markdown(m.text, w - 5)) lines.push("    " + row);
      }
      for (const c of m.calls || []) {
        const a = c.args || {};
        lines.push(
          "    " +
            ink("ice", "↳ " + short(c.name, w - 10)) +
            "  " +
            quiet(
              short(
                a.path || a.query || a.command || a.url || a.file || "",
                Math.max(5, w - 12 - c.name.length),
              ),
            ),
        );
        if (t.detail) print("      ", JSON.stringify(c.args), quiet);
      }
    } else if (m.role === "tool") {
      lines.push(
        "    " +
          ink(m.error ? "red" : "ok", m.error ? "× " : "✓ ") +
          quiet(short(m.text, w - 9)),
      );
      if (t.detail || m.error)
        print(
          "      ",
          m.text.slice(0, t.detail ? 16000 : 900),
          m.error ? (s) => ink("red", s) : quiet,
        );
    } else print("    ", m.text, quiet);
    t.cache.set(m, { w, detail: t.detail, lines: lines.slice(start) });
  }
  if (t.delta) {
    lines.push(
      "",
      blue("  ◢ ") +
        bold("Atlas") +
        quiet("   " + short(t.routed || t.model, w - 16)),
    );
    for (const row of markdown(t.delta, w - 5)) lines.push("    " + row);
    lines[lines.length - 1] += blue("▍");
  }
  if (t.output && t.busy)
    print("    ", t.output.split("\n").slice(-5).join("\n"), quiet);
  if (t.extra.length) {
    lines.push("");
    for (const v of t.extra)
      print("  ", v, (s) =>
        s.startsWith("+")
          ? ink("ok", s)
          : s.startsWith("-")
            ? ink("red", s)
            : s,
      );
  }
  return lines;
}
function welcome(t, w, h) {
  const entries = [
    blue("       ╱╲       ") + bold("Atlas"),
    ink("ice", "      ╱  ╲╲     ") + quiet("Personal AI workspace"),
    blue("     ╱  ╱╲ ╲    ") + quiet(short(basename(t.root), w - 26)),
    "",
    bold(t.model ? "What can I help with?" : "Welcome to Atlas"),
    "",
    ...(t.model
      ? [
          quiet("  /attach    ") + "Work with a file",
          quiet("  /resume    ") + "Continue a conversation",
          quiet("  Ctrl K     ") + "Browse everything",
        ]
      : [
          quiet(short("Type /login to choose a model", w - 4)),
          quiet(short("Press Ctrl K to explore local tools", w - 4)),
        ]),
  ];
  const content = entries.map(
    (s) => " ".repeat(Math.max(2, Math.floor((w - 50) / 2))) + s,
  );
  return Array(Math.max(0, Math.floor((h - content.length) / 2)))
    .fill("")
    .concat(content);
}
function rail(t, h, w) {
  const rows = [
    quiet("WORKSPACE"),
    bold(short(basename(t.root), w)),
    "",
    quiet("SESSION"),
    short(t.session.title || "New session", w),
    quiet(t.session.id.slice(0, 8)),
    "",
    quiet("ACTIVITY"),
    short(totals(t.session).toLocaleString() + " tokens", w),
    short(t.session.changes.length + " file edits", w),
  ];
  if (t.files.length)
    rows.push("", quiet("ATTACHED"), ...t.files.map((f) => short(f, w)));
  if (t.session.plan?.length)
    rows.push(
      "",
      quiet("PLAN"),
      ...t.session.plan.map(
        (s) =>
          ink(
            s.status === "done" ? "ok" : "blue",
            s.status === "done" ? "✓ " : s.status === "active" ? "● " : "○ ",
          ) + short(s.text, w - 3),
      ),
    );
  if (t.activity.length)
    rows.push(
      "",
      quiet("RECENT TOOLS"),
      ...t.activity.slice(-6).map((v) => short(v, w)),
    );
  return rows.slice(0, h);
}
function menuLines(t, w, h) {
  const m = t.menu;
  const rows = ["", bold("  " + short(m.title, w - 4))];
  if (m.note && h >= 14)
    rows.push(
      ...wrap(m.note, w - 6)
        .slice(0, h - 12)
        .map((s) => quiet("  " + s)),
    );
  if (m.tabs.length > 1)
    rows.push(
      "  " +
        m.tabs
          .map((label, i) => (m.tab === i ? blue(label) : quiet(label)))
          .join("   "),
    );
  rows.push(
    "",
    blue("  › ") +
      (m.query ? short(m.query, w - 8) : quiet("Type to filter")) +
      blue("▏"),
    quiet("  " + "─".repeat(w - 5)),
  );
  const shown = m.shown,
    limit = Math.max(2, h - rows.length - 3);
  const from = Math.max(
    0,
    Math.min(m.index - Math.floor(limit / 2), shown.length - limit),
  );
  shown.slice(from, from + limit).forEach((r, i) => {
    const name = short(
        r.title,
        Math.min(w - 7, r.detail ? Math.floor(w * 0.56) : w - 8),
      ),
      detail = short(r.detail || "", Math.max(1, w - width(name) - 10));
    const s = pad(name, w - width(detail) - 8) + detail;
    rows.push(
      i + from === m.index
        ? color("1;38;5;117;48;5;24", "  › " + s + " ")
        : "    " + s,
    );
  });
  if (!shown.length) rows.push(quiet("    Nothing matches"));
  rows.push(
    "",
    quiet(
      "  " +
        short(
          "↑↓ Choose   Enter Select   Esc Back" +
            (m.tabs.length > 1 ? "   Tab Switch" : ""),
          w - 3,
        ),
    ),
  );
  return rows;
}
export function filterMenu(m) {
  m.shown = rank(m.groups[m.tabs[m.tab]], m.query);
  if (m.free && m.query.trim())
    m.shown.unshift({
      title: m.query,
      value: m.query.trim(),
      detail: "Use this value",
    });
  m.index = 0;
}
export function frame(t, columns, rows) {
  const w = Math.max(30, columns - 1),
    h = Math.max(9, rows);
  const line = "─".repeat(w - 2);
  const header = right(
    blue("  ◢◤ ") +
      bold("Atlas") +
      quiet("  /  " + short(basename(t.root), Math.max(5, w - 49))),
    quiet("v" + t.version + "  ") +
      ink(t.busy ? "warn" : "ok", t.busy ? "● Working" : "● Ready") +
      "  ",
    w,
  );
  const top = [header, ink("faint", " " + line)];
  if (t.menu)
    return {
      lines: [...top, ...menuLines(t, w, h - 2)].slice(0, h),
      cursor: null,
    };
  const secret = t.field?.secret,
    input = t.approval ? "" : t.field ? t.field.value : t.input,
    position = t.approval ? 0 : t.field ? t.field.pos : t.pos;
  const max = w - 9;
  const value = secret ? "•".repeat(input.length) : input;
  const pre = wrap(value.slice(0, position), max),
    full = wrap(value, max);
  const y = pre.length - 1;
  const first = Math.max(0, y - Math.min(4, Math.floor(h / 5)));
  const shown = full.slice(first, first + Math.min(5, Math.floor(h / 5) + 1));
  const label = t.approval
    ? "Review the request above"
    : t.field
      ? clean(t.field.label)
      : t.busy
        ? t.steer
          ? "Steer the current task…"
          : "Working…"
        : t.model
          ? "Ask Atlas anything…   / for commands"
          : "Enter a task or type /login to connect a model";
  const editor = shown.map(
    (s, i) =>
      " " +
      blue("│") +
      (i === 0 ? blue(" › ") : "   ") +
      pad(!i && !value ? quiet(short(label, max)) : s, w - 7) +
      blue("│"),
  );
  const mode =
    t.mode === "edit"
      ? ink("warn", "Auto-edit")
      : t.mode === "plan"
        ? ink("ok", "Read only")
        : t.mode === "chat"
          ? blue("Chat · tools off")
          : blue("Agent");
  const suggestions =
    !t.field && input.startsWith("/") && !input.includes(" ")
      ? Object.keys(t.commands).filter((cmd) => cmd.startsWith(input))
      : [];
  const guide =
    suggestions.length > 0
      ? input === "/"
        ? "Tab · Browse all commands"
        : suggestions.length === 1
          ? suggestions[0] + " · " + t.commands[suggestions[0]]
          : "Tab · " + suggestions.join("   ")
      : "";
  const status = t.busy
    ? ink("blue", "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"[Math.floor(Date.now() / 95) % 10]) +
      " " +
      short(t.status || "Thinking", Math.max(10, w - 38)) +
      quiet("  " + Math.floor((Date.now() - t.started) / 1000) + "s")
    : guide
      ? blue(short(guide, w - 6))
      : t.offset
        ? quiet("↑ " + t.offset + " lines · End to follow")
        : t.files.length
          ? blue(short("Attached · " + t.files.join(", "), w - 6))
          : quiet(short(t.hint || "", w - 6));
  const bottom = [
    "  " + status,
    " " + blue("╭" + "─".repeat(w - 4) + "╮"),
    ...editor,
    " " + blue("╰" + "─".repeat(w - 4) + "╯"),
    right(
      "  " +
        mode +
        "  " +
        quiet(short(t.routed || t.model || "No model", Math.max(6, w - 40))),
      quiet(
        t.busy
          ? t.steer
            ? "Esc stop  ·  Enter steer  "
            : "Esc stop  "
          : "Ctrl K menu  ·  Ctrl B panel  ",
      ),
      w,
    ),
    quiet(
      "  " +
        short(
          t.field
            ? "Enter confirm   Esc cancel"
            : "Enter send   Alt Enter newline   ↑ history   PgUp scroll   Ctrl T details",
          w - 3,
        ),
    ),
  ];
  const bodyH = Math.max(1, h - top.length - bottom.length);
  let panel = columns >= 110 && t.panel && !t.field;
  const bodyW = w - (panel ? 29 : 0);
  let body = feed(t, bodyW);
  if (t.field) {
    body.push(
      "",
      ink("warn", "  " + short(t.field.title || t.field.label, w - 4)),
    );
    if (t.field.note)
      body.push(...wrap(t.field.note, w - 6).map((s) => "  " + quiet(s)));
  }
  if (!body.length) body = welcome(t, bodyW, bodyH);
  t.maxOffset = Math.max(0, body.length - bodyH);
  t.offset = Math.max(0, Math.min(t.maxOffset, t.offset));
  body = body.slice(
    Math.max(0, body.length - bodyH - t.offset),
    body.length - t.offset,
  );
  if (t.approval) {
    panel = false;
    const d = t.approval;
    const chunks = wrap(d.detail, w - 7);
    const size = Math.max(1, bodyH - 4);
    d.max = Math.max(0, chunks.length - size);
    d.start = Math.min(d.max, Math.max(0, d.start));
    body = [
      ink("warn", "  Approval needed"),
      bold("  " + short(d.title, w - 5)),
      ...chunks
        .slice(d.start, d.start + size)
        .map(
          (s) =>
            "    " +
            (s.startsWith("+")
              ? ink("ok", s)
              : s.startsWith("-")
                ? ink("red", s)
                : s),
        ),
      "",
      ink(
        "warn",
        "  y Allow once    n Deny    ↑↓ Review " +
          (d.max ? Math.round((100 * d.start) / d.max) + "%" : ""),
      ),
    ];
  }
  const side = panel ? rail(t, bodyH, 25) : [];
  const contents = Array.from({ length: bodyH }, (_, i) =>
    panel
      ? pad(body[i] || "", bodyW) + ink("faint", "│") + "  " + (side[i] || "")
      : body[i] || "",
  );
  const lines = [...top, ...contents, ...bottom];
  const cursor = t.approval
    ? null
    : [h - bottom.length + 3 + y - first, 6 + width(pre.at(-1))];
  return { lines, cursor };
}
function right(left, r, w) {
  return width(left) + width(r) > w ? left : pad(left, w - width(r)) + r;
}
