import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createTwoFilesPatch } from "diff";
import ignore from "ignore";
import { hash, home, persist, exclusive } from "./store.js";

const max = 1024 * 1024;
export function clip(s, limit = 24000) {
  return s.length > limit ? s.slice(0, limit) + "\n… [truncated]" : s;
}
function inside(root, file) {
  const rel = path.relative(root, file);
  return (
    !rel.startsWith(".." + path.sep) && rel !== ".." && !path.isAbsolute(rel)
  );
}
export function resolveFile(root, name) {
  if (
    !name ||
    path.isAbsolute(name) ||
    name.includes("\0") ||
    name.includes(":")
  )
    throw Error("Use a relative workspace path");
  const file = path.resolve(root, name);
  if (!inside(root, file) || inside(home, file) || root === file)
    throw Error("Outside workspace or protected path");
  let current = root;
  for (const part of path.relative(root, file).split(path.sep)) {
    if (
      /^(\.git|\.atlas|\.ssh|\.aws|\.env(?:\..*)?|\.npmrc|\.netrc|.*\.(pem|key|p12))$/i.test(
        part,
      ) ||
      /[. ]$/.test(part)
    )
      throw Error("Protected path: " + part);
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw Error("Symlink traversal is disabled");
    if (stat && !stat.isFile() && !stat.isDirectory())
      throw Error("Expected a regular file");
  }
  return file;
}
export function read(root, name, optional = false) {
  const file = resolveFile(root, name);
  const stat = fs.statSync(file, { throwIfNoEntry: false });
  if (optional && !stat) return null;
  if (!stat?.isFile()) throw Error("File not found: " + name);
  if (stat.size > max) throw Error("Text files must be under 1 MiB");
  const bytes = fs.readFileSync(file);
  if (bytes.includes(0)) throw Error("Binary file");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    bytes,
  );
}
export function* walk(root, dir = "", budget = { left: 15000 }) {
  const folder = dir ? resolveFile(root, dir) : root;
  const ig = ignore().add([
    ".git/",
    "node_modules/",
    "dist/",
    "target/",
    "build/",
    ".venv/",
    ".next/",
    "vendor/",
    "__pycache__/",
  ]);
  try {
    ig.add(read(root, ".gitignore", true) || "");
  } catch {}
  function* visit(folder, prefix) {
    let items;
    try {
      items = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of items) {
      if (--budget.left < 0) return;
      const name = prefix + item.name;
      if (
        item.isSymbolicLink() ||
        ig.ignores(name + (item.isDirectory() ? "/" : ""))
      )
        continue;
      try {
        resolveFile(root, name);
      } catch {
        continue;
      }
      if (item.isDirectory())
        yield* visit(path.join(folder, item.name), name + "/");
      else if (item.isFile()) yield name;
    }
  }
  yield* visit(
    folder,
    dir && dir !== "."
      ? path.relative(root, folder).split(path.sep).join("/") + "/"
      : "",
  );
}
export function search(root, { query = "", path: dir = "" }) {
  const lines = [];
  let budget = 16000000;
  for (const file of walk(root, dir === "." ? "" : dir)) {
    if (!query) {
      lines.push(file);
      if (lines.length >= 500) break;
      continue;
    }
    let text;
    try {
      text = read(root, file);
    } catch {
      continue;
    }
    budget -= text.length;
    const rows = text.split("\n");
    for (let i = 0; i < rows.length && lines.length < 150; i++) {
      if (rows[i].toLowerCase().includes(query.toLowerCase()))
        lines.push(file + ":" + (i + 1) + ": " + clip(rows[i], 300));
    }
    if (lines.length >= 150 || budget < 0) {
      lines.push("… refine search");
      break;
    }
  }
  return clip(lines.join("\n") || "No matches");
}
function replace(root, name, expected, next) {
  const file = resolveFile(root, name);
  if (read(root, name, true) !== expected)
    throw Error("File changed. Read it again first.");
  if (next === null) return fs.unlinkSync(file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".atlas-" + randomUUID();
  try {
    const mode = fs.statSync(file, { throwIfNoEntry: false })?.mode ?? 0o644;
    fs.writeFileSync(tmp, next, { mode, flag: "wx", flush: true });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function prepare(session, { path: name, content, oldText, newText }) {
  const before = read(session.root, name, true);
  let after = content;
  if (oldText !== undefined) {
    if (
      before?.includes("\r\n") &&
      !before.replaceAll("\r\n", "").includes("\n")
    ) {
      oldText = oldText.replace(/\r?\n/g, "\r\n");
      newText = newText.replace(/\r?\n/g, "\r\n");
    }
    if (
      !oldText ||
      before === null ||
      before.indexOf(oldText) < 0 ||
      before.indexOf(oldText) !== before.lastIndexOf(oldText)
    )
      throw Error("oldText must match exactly once");
    after = before.replace(oldText, () => newText);
  }
  if (before === after) return null;
  if (Buffer.byteLength(after) > max || after.includes("\0"))
    throw Error("Expected UTF-8 text up to 1 MiB");
  const patch = createTwoFilesPatch(
    "a/" + name,
    "b/" + name,
    before || "",
    after,
    "",
    "",
    { timeout: 1000 },
  );
  if (!patch || patch.length > 200000)
    throw Error("Diff too large. Use smaller edits.");
  return { name, before, after, patch };
}
export async function change(session, args, permit, signal) {
  const entry = prepare(session, args);
  if (!entry) return "Already up to date";
  const { before, after, name, patch } = entry;
  await permit({
    kind: "edit",
    title: (before === null ? "Create " : "Edit ") + name,
    detail: patch,
  });
  signal.throwIfAborted();
  replace(session.root, name, before, after);
  session.changes.push({
    turn: session.messages.findLast((m) => m.turn)?.turn,
    name,
    before,
    afterHash: hash(after),
    patch,
  });
  return "Saved " + name;
}
export async function approvedSet(session, entries, title, permit, signal) {
  if (!entries.length) return "Already up to date";
  const detail = entries.map((e) => e.patch).join("\n");
  if (detail.length > 400000)
    throw Error("Change set too large. Split the request.");
  await permit({ kind: "edit", title, detail });
  signal.throwIfAborted();
  commitSet(session, entries);
  return "Saved " + entries.map((e) => e.name).join(", ");
}
export async function editSet(session, edits, permit, signal) {
  const entries = edits.map((args) => prepare(session, args)).filter(Boolean);
  return approvedSet(
    session,
    entries,
    "Edit " + entries.length + " files together",
    permit,
    signal,
  );
}
// Validate the full set first. A synchronous commit keeps competing Atlas
// operations in this process out of the transaction. Cross-process changes
// are checked again immediately before each rename.
function transact(root, entries, commit) {
  const seen = new Set();
  for (const { name, before } of entries) {
    const target = resolveFile(root, name);
    const key = process.platform === "linux" ? target : target.toLowerCase();
    if (seen.has(key)) throw Error("Duplicate target: " + name);
    seen.add(key);
    if (read(root, name, true) !== before)
      throw Error("File changed: " + name + ". No edits applied.");
  }
  const done = [];
  try {
    for (const entry of entries) {
      replace(root, entry.name, entry.before, entry.after);
      done.push(entry);
    }
    commit();
  } catch (e) {
    const conflicts = [];
    for (const { name, before, after } of done.reverse()) {
      try {
        replace(root, name, after, before);
      } catch {
        conflicts.push(name);
      }
    }
    if (conflicts.length)
      throw Error(
        e.message + " · Rollback needs review: " + conflicts.join(", "),
      );
    throw e;
  }
}
export function commitSet(session, entries, saveSession = false) {
  if (!entries.length) throw Error("No changes to apply");
  const batch = randomUUID();
  const updates = entries.map(({ name, before, after, patch }) => ({
    batch,
    name,
    before,
    turn: saveSession
      ? undefined
      : session.messages.findLast((m) => m.turn)?.turn,
    afterHash: after === null ? null : hash(after),
    patch,
  }));
  const next = { ...session, changes: [...session.changes, ...updates] };
  transact(session.root, entries, () => {
    if (saveSession) persist(next);
  });
  Object.assign(session, next);
}
export function applySet(session, entries) {
  return exclusive(session, () => commitSet(session, entries, true));
}
export async function undo(session) {
  return exclusive(session, () => {
    const last = session.changes.at(-1);
    if (!last) throw Error("No Atlas file edits to undo");
    const group = last.batch
      ? session.changes.filter((c) => c.batch === last.batch)
      : [last];
    const entries = group.map((item) => {
      const current = read(session.root, item.name, true);
      if ((current === null ? null : hash(current)) !== item.afterHash)
        throw Error(
          "File changed since this edit. Undo cancelled: " + item.name,
        );
      return { name: item.name, before: current, after: item.before };
    });
    const names = group.map((c) => c.name).join(", ");
    const next = {
      ...session,
      changes: session.changes.slice(0, -group.length),
      messages: [
        ...session.messages,
        { role: "notice", text: "Undid edit to " + names },
      ],
    };
    transact(session.root, entries, () => persist(next));
    Object.assign(session, next);
    return names;
  });
}
export async function attachments(root, names, signal) {
  let extra = "",
    images = [];
  for (const name of names) {
    const file = resolveFile(root, name);
    const ext = path.extname(file).slice(1).toLowerCase();
    if (["png", "jpeg", "jpg", "webp"].includes(ext)) {
      if (images.length >= 4 || fs.statSync(file).size > 4 * max)
        throw Error("Attach up to four images, max 4 MiB each");
      images.push({
        mime: "image/" + (ext === "jpg" ? "jpeg" : ext),
        data: fs.readFileSync(file, "base64"),
      });
    } else {
      const { extract } = await import("./documents.js");
      extra +=
        "\n\n--- " + name + " ---\n" + (await extract(root, name, signal));
    }
    if (extra.length > 60000)
      throw Error("Attached text exceeds 60,000 characters");
  }
  return { extra, images };
}
