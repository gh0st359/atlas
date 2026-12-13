import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { randomUUID, createHash } from "node:crypto";
import lockfile from "proper-lockfile";

export const home = path.resolve(
  process.env.ATLAS_HOME || path.join(os.homedir(), ".atlas"),
);
export const configPath = path.join(home, "config.json");
export function load(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT" && fallback !== undefined) return fallback;
    throw new Error("Cannot load " + file + " • " + e.message);
  }
}
export function save(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + randomUUID();
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), {
      mode: 0o600,
      flag: "wx",
      flush: true,
    });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
export function config() {
  return {
    keys: {},
    providers: {},
    servers: {},
    recent: [],
    ...load(configPath, {}),
  };
}
export function configure(update) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const release = lockfile.lockSync(configPath, { realpath: false });
  try {
    const c = config();
    update(c);
    save(configPath, c);
    return c;
  } finally {
    release();
  }
}
export function remember(root) {
  configure((c) => {
    c.recent = [root, ...c.recent.filter((p) => p !== root)].slice(0, 12);
  });
}
export function workspace(dir) {
  const root = fs.realpathSync(dir);
  if (!fs.statSync(root).isDirectory()) throw Error("Choose a folder");
  return root;
}
export const hash = (text) => createHash("sha256").update(text).digest("hex");
function directory(root) {
  return path.join(home, "sessions", hash(root));
}
export function filename(root, id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Invalid session");
  return path.join(directory(root), id + ".json");
}
export function fresh(root) {
  return {
    id: randomUUID(),
    root,
    title: "New session",
    messages: [],
    changes: [],
    updated: Date.now(),
    revision: 0,
  };
}
export function open(root, id) {
  const session = load(filename(root, id));
  if (session.root !== root || session.id !== id)
    throw Error("Session belongs to another workspace");
  return session;
}
export function persist(session) {
  const file = filename(session.root, session.id);
  session.updated = Date.now();
  session.revision++;
  save(file, session);
  const { title, updated, id } = session;
  save(file + ".meta", { title, updated, id });
}
export function exclusive(session, fn) {
  const file = filename(session.root, session.id);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  let release;
  try {
    release = lockfile.lockSync(file, { realpath: false, stale: 60000 });
  } catch {
    throw Error("This session is busy. Try again later.");
  }
  try {
    if ((load(file, null)?.revision ?? 0) !== session.revision)
      throw Error("Session changed elsewhere. Reopen it to continue.");
    return Promise.resolve(fn()).finally(release);
  } catch (e) {
    release();
    throw e;
  }
}
export function sessions(root) {
  const dir = directory(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".json.meta"))
    .map((n) => load(path.join(dir, n)))
    .sort((a, b) => b.updated - a.updated);
}
export function fork(session) {
  const copy = {
    ...structuredClone(session),
    id: randomUUID(),
    revision: 0,
    title: "Fork · " + session.title,
    parent: { id: session.id },
    changes: [],
  };
  persist(copy);
  return copy;
}
export function remove(session) {
  return exclusive(session, () => {
    const file = filename(session.root, session.id);
    for (const name of [file, file + ".meta"]) fs.rmSync(name, { force: true });
  });
}

// Explicit, workspace-scoped notes. Keep them out of the working tree and Git.
export function memory(root) {
  return load(path.join(directory(root), "memory.json"), { text: "" }).text;
}
export function setMemory(root, text, previous) {
  if (typeof text !== "string" || text.length > 8000)
    throw Error("Workspace memory is limited to 8,000 characters");
  const file = path.join(directory(root), "memory.json");
  fs.mkdirSync(directory(root), { recursive: true, mode: 0o700 });
  const release = lockfile.lockSync(file, { realpath: false });
  try {
    if (memory(root) !== previous)
      throw Error("Notes changed elsewhere. Reload before editing.");
    save(file, { text: text.trim() });
  } finally {
    release();
  }
}
