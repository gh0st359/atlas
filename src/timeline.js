import fs from "node:fs";
import { createTwoFilesPatch } from "diff";
import {
  hash,
  sessions,
  open,
  filename,
  fresh,
  persist,
  exclusive,
} from "./store.js";
import { applySet, read, resolveFile } from "./files.js";

// The timeline lives outside model context. A queued instruction belongs to
// the surrounding turn so a branch never splits an unfinished tool exchange.
function points(session) {
  const counts = new Map();
  for (const c of session.changes)
    if (c.turn) counts.set(c.turn, (counts.get(c.turn) || 0) + 1);
  const list = [];
  session.messages.forEach((m, index) => {
    if (m.role !== "user" || m.steering) return;
    list.push({
      index,
      number: list.length + 1,
      prompt: m.text.replace(/\s+/g, " ").slice(0, 180),
      edits: counts.get(m.turn) || 0,
    });
  });
  let edits = 0;
  for (const point of list.toReversed()) {
    edits += point.edits;
    point.restorable = !!session.messages[point.index].turn && edits > 0;
  }
  return list;
}
export function timeline(session) {
  return points(session).map(({ index, ...point }) => point);
}
function position(session, number) {
  const point = points(session).find((p) => p.number === number);
  if (!point) throw Error("Select a valid turn number from the timeline.");
  return point;
}
function prepare(session, number) {
  const point = position(session, number);
  if (!point.restorable)
    throw Error(
      "No tracked edits to restore from this turn. You can still branch the conversation.",
    );
  const turns = new Set(
    session.messages
      .slice(point.index)
      .map((m) => m.turn)
      .filter(Boolean),
  );
  const files = new Map();
  for (const c of session.changes.toReversed()) {
    if (!turns.has(c.turn)) continue;
    const path = resolveFile(session.root, c.name);
    const key = process.platform === "linux" ? path : path.toLowerCase();
    if (!files.has(key)) {
      const before = read(session.root, c.name, true);
      files.set(key, { name: c.name, before, after: before });
    }
    const entry = files.get(key);
    if ((entry.after === null ? null : hash(entry.after)) !== c.afterHash)
      throw Error(
        "Outside changes detected in " + c.name + ". Nothing restored.",
      );
    entry.after = c.before;
  }
  const entries = [...files.values()].filter((e) => e.before !== e.after);
  if (!entries.length) throw Error("Files already match this point.");
  let budget = 400000;
  for (const e of entries) {
    e.patch = createTwoFilesPatch(
      e.before === null ? "/dev/null" : "a/" + e.name,
      e.after === null ? "/dev/null" : "b/" + e.name,
      e.before ?? "",
      e.after ?? "",
      "",
      "",
      { timeout: 500 },
    );
    if (!e.patch || (budget -= e.patch.length) < 0)
      throw Error("Restore preview is too large. Select a later turn.");
  }
  return {
    entries,
    stamp: hash(
      JSON.stringify([session.id, session.revision, number, entries]),
    ),
  };
}
export function previewRestore(session, number) {
  const { entries, stamp } = prepare(session, number);
  return {
    number,
    stamp,
    files: entries.map(({ name, patch, before, after }) => ({
      name,
      patch,
      operation:
        after === null ? "delete" : before === null ? "create" : "modify",
    })),
  };
}
export async function branch(session, number, restore = false, stamp) {
  return exclusive(session, async () => {
    const point = position(session, number);
    const child = fresh(session.root);
    child.model = session.model;
    child.parent = { id: session.id, number };
    child.title = ("Branch · " + session.title).slice(0, 100);
    child.messages = structuredClone(session.messages.slice(0, point.index));
    // The source history and undo log belong only to the parent.
    for (const m of child.messages) delete m.turn;
    child.messages.push({
      role: "notice",
      text:
        "Branched before turn " +
        number +
        " of " +
        session.id.slice(0, 8) +
        ". " +
        (restore
          ? "Restored tracked Atlas edits. Other actions were not reversed."
          : "Workspace files were left unchanged.") +
        " Check current files before editing.",
    });
    if (restore) {
      const plan = prepare(session, number);
      if (plan.stamp !== stamp)
        throw Error("Preview changed. Review the file changes again.");
      await applySet(child, plan.entries);
    } else persist(child);
    return child;
  });
}

// Search is local and explicit. Exclude raw tool logs, attachments, model
// reasoning and configuration, and bound the work for large workspaces.
export function recall(root, query) {
  const term = query?.trim().toLowerCase();
  if (!term || term.length > 200)
    throw Error("Enter a phrase of 1 to 200 characters.");
  let bytes = 16 * 1024 * 1024,
    scanned = 0;
  const matches = [],
    all = sessions(root);
  for (const row of all.slice(0, 100)) {
    if (matches.length === 30) break;
    let s;
    try {
      const size = fs.statSync(filename(root, row.id)).size;
      if (size > bytes) continue;
      bytes -= size;
      s = open(root, row.id);
    } catch {
      continue;
    }
    scanned++;
    let hit,
      number = 0,
      count = 0;
    for (const m of s.messages) {
      if (m.role === "user" && !m.steering) number++;
      if (!["user", "assistant"].includes(m.role) || !m.text) continue;
      const at = m.text.toLowerCase().indexOf(term);
      if (at < 0) continue;
      count++;
      const start = Math.max(0, at - 68),
        end = at + term.length + 98;
      hit = {
        number,
        role: m.role,
        excerpt:
          (start ? "…" : "") +
          m.text.slice(start, end).replace(/\s+/g, " ") +
          (end < m.text.length ? "…" : ""),
      };
    }
    if (hit) matches.push({ ...row, ...hit, count });
  }
  return { matches, scanned, total: all.length };
}
