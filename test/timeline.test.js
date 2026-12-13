import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test, { after } from "node:test";
const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-history-")),
);
process.env.ATLAS_HOME = path.join(dir, "state");
const { fresh, open, persist } = await import("../src/store.js");
const { editSet, change, undo, read } = await import("../src/files.js");
const { recall, previewRestore, branch, timeline } =
  await import("../src/timeline.js");
const allow = async () => {},
  signal = new AbortController().signal;
function start() {
  const root = fs.mkdtempSync(path.join(dir, "case-"));
  fs.writeFileSync(path.join(root, "index.md"), "original");
  const session = fresh(root);
  session.messages.push(
    { role: "user", text: "Choose a pattern", turn: "a" },
    { role: "assistant", text: "Try compact." },
  );
  return session;
}
const write = (s, content) =>
  change(s, { path: "index.md", content }, allow, signal);
after(() => fs.rmSync(dir, { recursive: true, force: true }));
test("rewind combines repeated changes and new files, supports a grouped undo and preserves its source", async () => {
  const s = start();
  await write(s, "v1");
  s.messages.push(
    { role: "user", turn: "b", text: "Implement" },
    { role: "user", steering: true, text: "Also handle empty files" },
  );
  await editSet(
    s,
    [
      { path: "./index.md", content: "v2" },
      { path: "empty.md", content: "" },
    ],
    allow,
    signal,
  );
  await write(s, "v3");
  persist(s);
  assert.deepEqual(
    timeline(s).map((i) => i.edits),
    [1, 3],
  );
  const preview = previewRestore(s, 2);
  assert.equal(preview.files.length, 2);
  assert.equal(preview.files[1].operation, "delete");
  const child = await branch(s, 2, true, preview.stamp);
  assert.equal(child.parent.id, s.id);
  assert.equal(child.messages.length, 3);
  assert.equal(read(s.root, "index.md"), "v1");
  assert.equal(read(s.root, "empty.md", true), null);
  assert.deepEqual(open(s.root, s.id), s);
  assert.equal(timeline(child)[0].restorable, false);
  await undo(child);
  assert.equal(read(s.root, "index.md"), "v3");
  assert.equal(read(s.root, "empty.md"), "");
  assert.equal(previewRestore(s, 1).files.length, 2);
});
test("outside edits between turns and edits after a preview stop the whole operation", async () => {
  const s = start();
  await write(s, "v1");
  fs.writeFileSync(path.join(s.root, "index.md"), "editor");
  s.messages.push({ role: "user", turn: "b", text: "Next" });
  await editSet(
    s,
    [
      { path: "index.md", content: "v2" },
      { path: "extra.txt", content: "note" },
    ],
    allow,
    signal,
  );
  persist(s);
  assert.throws(() => previewRestore(s, 1), /Outside/);
  const preview = previewRestore(s, 2);
  await assert.rejects(branch(s, 2, true, "stale"), /Preview changed/);
  fs.writeFileSync(path.join(s.root, "index.md"), "other");
  await assert.rejects(branch(s, 2, true, preview.stamp), /Outside/);
  assert.equal(read(s.root, "extra.txt"), "note");
  const child = await branch(s, 2);
  assert.equal(child.changes.length, 0);
  assert.equal(read(s.root, "index.md"), "other");
  const concurrent = open(s.root, s.id);
  persist(concurrent);
  await assert.rejects(branch(s, 1), /changed elsewhere/);
});
test("local recall matches only conversation text in this workspace and supports historical chat-only branches", async () => {
  const s = start(),
    other = start();
  delete s.messages[0].turn;
  s.messages.push(
    { role: "tool", text: "private log" },
    {
      role: "assistant",
      text: "Document COMPACT",
      extra: "private attachment",
      reasoning: "private analysis",
    },
  );
  persist(s);
  persist(other);
  assert.equal(recall(s.root, "private").matches.length, 0);
  const result = recall(s.root, "compact");
  assert.equal(result.matches.length, 1);
  assert.equal(result.matches[0].count, 2);
  assert.match(result.matches[0].excerpt, /Document/);
  assert.throws(() => previewRestore(s, 1), /No tracked/);
  assert.equal((await branch(s, 1)).messages[0].role, "notice");
});
test("CLI history commands preview before restoring with an explicit flag", async () => {
  const s = start();
  await write(s, "new");
  persist(s);
  function cli(...args) {
    return JSON.parse(
      execFileSync(
        process.execPath,
        ["bin/atlas.js", "--json", "-C", s.root, "-r", s.id, ...args],
        { encoding: "utf8" },
      ),
    );
  }
  assert.equal(cli("recall", "pattern").matches[0].id, s.id);
  assert.equal(cli("timeline")[0].number, 1);
  assert.equal(cli("timeline", "1").files[0].name, "index.md");
  assert.equal(read(s.root, "index.md"), "new");
  const result = cli("timeline", "1", "--apply");
  assert.equal(result.parent.id, s.id);
  assert.equal(read(s.root, "index.md"), "original");
});
