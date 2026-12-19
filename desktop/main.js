import { browser } from "./web.js";
import { shareText } from "./address.js";
import { Selections } from "./attachments.js";
import pkg from "../package.json" with { type: "json" };
import { experiments, experiment, evaluate, adopt } from "../src/lab.js";
import {
  retrieve,
  usage,
  knowledge,
  routes,
  setRoutes,
  updateKnowledge,
} from "../src/intelligence.js";
import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  ipcMain,
  powerMonitor,
  dialog,
  Menu,
} from "electron";
import path from "node:path";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import {
  workspace,
  remember,
  config,
  memory,
  setMemory,
  configure,
  fresh,
  open,
  sessions,
  remove,
  fork,
  persist,
  exclusive,
  configPath,
} from "../src/store.js";
import {
  clearCredentials,
  lockKeychain,
  reuseKeychain,
} from "../src/credentials.js";
import {
  catalog,
  connect,
  disconnect,
  discover,
  removeTemporary,
} from "../src/models.js";
import { visible, run, totals, transcript } from "../src/agent.js";
import { timeline, branch, previewRestore, recall } from "../src/timeline.js";
import { undo, walk } from "../src/files.js";
import {
  verifyCandidate,
  compete,
  history,
  review,
  applyCandidate,
} from "../src/arena.js";
import { code, preview, acceptRename } from "../src/code.js";
import {
  listMissions,
  control,
  mission,
  workflows,
  enqueue,
  workNext,
} from "../src/missions.js";
import { draftSkill, saveSkill } from "../src/learning.js";
import { skills } from "../src/tools.js";

app.setName("Atlas");
const picked = new Selections();
let web;
let win, root, session, active, pending, steering;
let background, drafting;
async function tick() {
  if (!root || !win || win.isDestroyed() || background) return;
  const workspace = root;
  background = new AbortController();
  try {
    const result = await workNext(workspace, {
      signal: background.signal,
      emit: (event) => emit({ ...event, root: workspace }),
    });
    if (result && workspace === root)
      emit({
        type: "mission-finished",
        root: workspace,
        sessions: sessions(workspace),
      });
  } catch (e) {
    emit({ type: "mission-error", root: workspace, text: e.message });
  } finally {
    background = null;
  }
}
function switchTo(dir) {
  root = dir && workspace(dir);
  if (root) remember(root);
  session = root ? fresh(root) : null;
}
function snapshot() {
  const c = config();
  return {
    version: pkg.version,
    arch: process.arch,
    root,
    session: session && visible(session),
    memory: root ? memory(root) : "",
    tokens: session ? totals(session) : 0,
    sessions: root ? sessions(root) : [],
    recent: c.recent,
    ...catalog(),
    theme: c.theme || "light",
    servers: Object.keys(c.servers),
    workflows,
    skills: root ? [...skills(root).keys()] : [],
    configPath,
    routing: routes(),
  };
}
function reply(value) {
  if (pending) {
    pending.resolve(value);
    pending = null;
  }
}
function cancel() {
  active?.abort();
  reply(false);
}
function emit(e) {
  if (!win || win.isDestroyed()) return;
  if (e.type === "message") {
    const { role, text, name, error, id, calls, model, usage, files } =
      e.message;
    e = {
      type: "message",
      turnId: e.turnId,
      message: { role, text, name, error, id, calls, model, usage, files },
    };
  }
  win.webContents.send("atlas:event", e);
}
async function action(_, op, data) {
  if (!win || _.senderFrame !== win.webContents.mainFrame)
    throw Error("Invalid frame");
  if (op === "copy-text") {
    if (typeof data !== "string") throw Error("Expected text");
    return clipboard.writeText(data);
  }
  if (op.startsWith("web-")) return web(op, data);
  if (op === "steer") {
    if (!steering || !data?.trim()) throw Error("No running task");
    steering.push(data.trim());
    return;
  }
  if (op === "skill-cancel") {
    if (drafting?.id === data.id) drafting.controller.abort();
    return;
  }
  if (op === "stop") return cancel();
  if (op === "answer") {
    if (pending?.id === data.id) reply(data.allow === true);
    return;
  }
  if (op.startsWith("missions-")) {
    if (!root || data.root !== root)
      throw Error("Select this workspace first.");
    if (op === "missions-list")
      return {
        rows: listMissions(root),
        job: data.id ? mission(root, data.id) : null,
      };
    if (op === "missions-add") {
      const {
        prompt,
        workflow,
        models,
        every,
        runs,
        steps,
        tokens,
        delay,
        minutes,
        retries,
      } = data;
      const job = enqueue(root, {
        prompt,
        workflow,
        models,
        every,
        runs,
        steps,
        tokens,
        delay,
        minutes,
        retries,
      });
      setImmediate(tick);
      return job;
    }
    if (op === "missions-control") {
      const result = control(root, data.id, data.action);
      setImmediate(tick);
      return result;
    }
  }
  if (active) throw Error("Stop the active task first.");
  switch (op) {
    case "attach-picked":
      return picked.add(data);
    case "detach":
      return picked.remove(data);
    case "clear-picked":
      return picked.clear();
    case "workbench": {
      if (!root || root !== data.root) throw Error("Select a folder first");
      const { workbench } = await import("../src/workbench.js");
      if (data.op !== "command") return workbench(root, data);
      active = new AbortController();
      try {
        return await workbench(root, data, active.signal, emit);
      } finally {
        active = null;
      }
    }
    case "capture-windows": {
      const sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 0, height: 0 },
      });
      return sources
        .filter((s) => s.name && s.name !== "Atlas")
        .map(({ id, name }) => ({ id, name }));
    }
    case "capture-window": {
      const sources = await desktopCapturer.getSources({
        types: ["window"],
        thumbnailSize: { width: 1440, height: 960 },
      });
      const target = sources.find(
        (s) => s.id === data.id && s.name === data.name,
      );
      if (!target || target.thumbnail.isEmpty())
        throw Error(
          "Window changed or screen recording permission unavailable.",
        );
      return target.thumbnail.toDataURL();
    }
    case "browser": {
      if (!root || root !== data.root) throw Error("Reopen the folder first.");
      const { captures, capture, browse } = await import("../src/browser.js");
      if (data.remove) capture(root, data.remove, true);
      let id = data.id;
      if (data.run) {
        active = new AbortController();
        try {
          id = (await browse(root, data.run, active.signal)).id;
        } finally {
          active = null;
        }
      }
      return {
        rows: captures(root).map(({ id, title, url, device }) => ({
          id,
          title,
          url,
          device,
        })),
        item: id ? capture(root, id) : null,
      };
    }
    case "lab": {
      if (!root || root !== data.root) throw Error("Open the workspace first");

      let result, saved;
      if (data.action === "run") {
        active = new AbortController();
        try {
          result = await evaluate(root, {
            name: data.file,
            models: data.models,
            rounds: data.rounds,
            improve: data.improve,
            signal: active.signal,
            emit,
          });
        } finally {
          active = null;
        }
      } else if (data.id) {
        if (data.action === "adopt") saved = adopt(root, data.id, data.name);
        result = experiment(root, data.id);
      }
      return { list: experiments(root), result, saved };
    }
    case "intelligence":
      if (!root || root !== data.root) throw Error("Open the workspace first");
      if (data.action) await updateKnowledge(root, data);
      return {
        facts: await retrieve(root, data.query || ""),
        usage: usage(root),
        embedding: knowledge(root).embedding,
      };
    case "routes":
      setRoutes(data);
      break;
    case "memory":
      setMemory(root, data.text, data.previous);
      break;
    case "state":
      break;
    case "workspace": {
      if (data && config().recent.includes(data)) switchTo(data);
      else {
        const choice = await dialog.showOpenDialog(win, {
          properties: ["openDirectory", "createDirectory"],
        });
        if (!choice.canceled) switchTo(choice.filePaths[0]);
      }
      break;
    }
    case "new":
      session = root ? fresh(root) : null;
      break;
    case "open":
      session = open(root, data);
      break;
    case "skill-draft": {
      if (!session || session.id !== data.id || drafting)
        throw Error("Reopen the session before drafting.");
      if (data.model !== catalog().selected)
        throw Error("Model changed. Reopen the editor.");
      drafting = { id: data.id, controller: new AbortController() };
      try {
        return await draftSkill(
          session,
          data.model,
          drafting.controller.signal,
        );
      } finally {
        drafting = null;
      }
    }
    case "skill-save":
      if (!session || session.id !== data.id)
        throw Error("Reopen the session before saving.");
      saveSkill(root, data.name, data.text);
      break;
    case "recall":
      if (!root || root !== data.root) throw Error("Reopen this workspace.");
      return recall(root, data.query);
    case "timeline":
    case "timeline-preview":
    case "timeline-branch":
      if (!session || data.id !== session.id)
        throw Error("Session changed. Reopen the timeline.");
      if (op === "timeline") return timeline(session);
      if (op === "timeline-preview")
        return previewRestore(session, data.number);
      session = await branch(session, data.number, data.restore, data.stamp);
      break;
    case "fork":
      session = fork(session);
      break;
    case "rename":
    case "remove": {
      if (!root || data?.root !== root)
        throw Error("Select this workspace first.");
      const target = session?.id === data.id ? session : open(root, data.id);
      if (target.updated !== data.updated || target.title !== data.title)
        throw Error("Session changed. Reopen the menu and try again.");
      if (op === "rename") {
        const title = typeof data.name === "string" ? data.name.trim() : "";
        if (!title || title.length > 100 || /[\r\n]/.test(title))
          throw Error("Enter a title of 1 to 100 characters.");
        await exclusive(target, () => {
          target.title = title;
          persist(target);
        });
      } else {
        await remove(target);
        if (target === session) session = fresh(root);
      }
      break;
    }
    case "files":
      return [...walk(root)];
    case "undo":
      await undo(session);
      break;
    case "export": {
      const choice = await dialog.showSaveDialog(win, {
        defaultPath: "atlas-session.md",
        filters: [{ name: "Markdown", extensions: ["md"] }],
      });
      if (!choice.canceled)
        fs.writeFileSync(choice.filePath, transcript(session));
      break;
    }
    case "connect":
      connect(data);
      break;
    case "remove-temporary":
      removeTemporary(data);
      break;
    case "disconnect":
      disconnect(data);
      break;
    case "discover":
      await discover(data);
      break;
    case "theme":
      configure((c) => (c.theme = data));
      break;
    case "reasoning":
      configure((c) => (c.reasoning = data));
      break;
    case "code":
      if (!root) throw Error("Choose a workspace first");
      return preview(await code(root, data));
    case "code-apply": {
      if (!root || data?.action !== "rename")
        throw Error("Preview the rename first");
      active = new AbortController();
      try {
        const result = await code(root, data, active.signal);
        active.signal.throwIfAborted();
        if (preview(result).stamp !== data.stamp)
          throw Error("Files changed since preview. Check the rename again.");
        session = await acceptRename(root, result);
      } finally {
        active = null;
      }
      break;
    }
    case "arena-list":
      return root ? history(root) : [];
    case "arena-review":
      return review(root, data);
    case "arena-verify": {
      if (!root || root !== data.root)
        throw Error("Reopen the workspace first.");
      active = new AbortController();
      try {
        return await verifyCandidate(root, data.id, data.number, {
          check: data.check,
          trusted: data.trusted,
          signal: active.signal,
        });
      } finally {
        active = null;
      }
    }
    case "arena-apply":
      session = await applyCandidate(root, data.id, data.number);
      break;
    case "arena-run": {
      if (!root) throw Error("Open a workspace");
      if (data.check?.trim() && !data.trusted)
        throw Error("Authorize the verification command first");
      active = new AbortController();
      try {
        return await compete(root, {
          prompt: data.prompt,
          models: data.models,
          repair: data.repair,
          check: data.check,
          repairs: data.repairs,
          salvage: data.salvage === true,
          steps: data.steps,
          tokens: data.tokens,
          reasoning: config().reasoning,
          signal: active.signal,
          emit,
        });
      } finally {
        active = null;
      }
    }
    case "send": {
      if (!session) throw Error("Choose a workspace first.");
      const fullAccess =
        data.mode === "agent" &&
        !!session.id &&
        data.fullAccessFor === session.id;
      active = new AbortController();
      try {
        steering = [];
        await run(session, {
          liveBrowser: web.forTurn(active.signal, data.still === true),
          steer: () => steering.splice(0),
          prompt: data.prompt,
          mode: data.mode,
          model: data.model,
          files: data.files,
          picked: [
            ...picked.read(data.picked || []),
            ...(data.page ? [shareText(data.page)] : []),
          ],
          screen: data.screen,
          reasoning: config().reasoning,
          signal: active.signal,
          emit: (event) =>
            emit(
              [
                "delta",
                "message",
                "tool",
                "status",
                "output",
                "session-title",
              ].includes(event.type)
                ? { ...event, turnId: data.turnId }
                : event,
            ),
          approve: fullAccess
            ? async () => true
            : (detail) =>
                new Promise((resolve) => {
                  const id = randomUUID();
                  pending = { id, resolve };
                  emit({ type: "approval", id, ...detail });
                }),
        });
      } catch (e) {
        if (!active.signal.aborted) emit({ type: "failure", text: e.message });
      } finally {
        if (steering?.length)
          emit({ type: "unsent", text: steering.join("\n") });
        steering = null;
        active = null;
        reply(false);
      }
      break;
    }
    default:
      throw Error("Unknown action");
  }
  return snapshot();
}
async function launch() {
  win = new BrowserWindow({
    width: 1290,
    height: 850,
    minWidth: 800,
    minHeight: 580,
    show: false,
    title: "Atlas",
    backgroundColor: "#fafbfc",
    icon: path.join(import.meta.dirname, "icon.png"),
    ...(process.platform === "darwin"
      ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 20 } }
      : {}),
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  web = browser(win, emit, cancel);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) =>
    cb(false),
  );
  win.webContents.on("did-start-navigation", (e) => {
    if (e.isMainFrame) picked.clear();
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => {
    cancel();
    clearCredentials();
    picked.clear();
    background?.abort();
    drafting?.controller.abort();
    win = null;
  });
  await win.loadFile(path.join(import.meta.dirname, "dist", "index.html"));
}
app
  .whenReady()
  .then(async () => {
    if (process.platform === "darwin") {
      reuseKeychain();
      powerMonitor.on("lock-screen", lockKeychain);
      powerMonitor.on("suspend", lockKeychain);
      powerMonitor.on("user-did-resign-active", lockKeychain);
    } else Menu.setApplicationMenu(null);
    app.on("before-quit", clearCredentials);
    const recent = config().recent.find((p) => fs.existsSync(p));
    switchTo(recent || (!app.isPackaged ? process.cwd() : null));
    ipcMain.handle("atlas", action);
    app.on("window-all-closed", () => {
      if (process.platform !== "darwin") app.quit();
    });
    app.on("activate", () => {
      if (!win) launch();
    });
    await launch();
    setInterval(tick, 2500).unref();
  })
  .catch((e) => {
    console.error(e);
    app.quit();
  });
