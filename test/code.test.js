import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import test, { after } from "node:test";
const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-code-")),
);
process.env.ATLAS_HOME = path.join(dir, "profile");
const { code, preview, acceptRename } = await import("../src/code.js");
const { read, undo, editSet } = await import("../src/files.js");
const { fresh, persist } = await import("../src/store.js");
const root = path.join(dir, "project");
fs.mkdirSync(root);
const put = (name, body) => fs.writeFileSync(path.join(root, name), body);
const def = "export function charge(n:number) {return n * 10;}\n";
const user =
  'import {charge} from "./prices";\nexport const total=charge(4);\n// charge("keep comments")\n';
put("prices.ts", def);
put("client.ts", user);
put(".env.ts", "const key = 'private';");
put(".gitignore", "ignored.ts");
put("ignored.ts", "let ignored: number = 's';");
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const loc = { file: "prices.ts", line: 1, column: 17 };
test("compiler traces a public function, retains unrelated strings and commits one undo group", async () => {
  const info = await code(root, { action: "inspect", ...loc });
  assert.equal(info.count, 2);
  assert.match(info.signature, /charge/);
  assert.equal(info.references.length, 3);
  const change = await code(root, {
    ...loc,
    action: "rename",
    name: "invoice",
  });
  assert.equal(change.edits.length, 2);
  assert.equal(preview(change).edits[0].before, undefined);
  assert.equal(read(root, "prices.ts"), def);
  const session = await acceptRename(root, change);
  assert.match(read(root, "client.ts"), /total=invoice/);
  assert.match(read(root, "client.ts"), /charge\("keep/);
  await undo(session);
  assert.equal(read(root, "client.ts"), user);
  assert.equal(read(root, "prices.ts"), def);
  put("client.ts", user + "// new");
  await assert.rejects(acceptRename(root, change), /changed/);
  assert.equal(read(root, "prices.ts"), def);
  put("client.ts", user);
});
test("compiler catches conflicting rename and identifies type mismatch", async () => {
  put("prices.ts", def + "export const duplicate=12;\n");
  await assert.rejects(
    code(root, { ...loc, action: "rename", name: "duplicate" }),
    /diagnostic/,
  );
  put("prices.ts", def + "export const bad:number = 'hi';\n");
  const { diagnostics } = await code(root, { action: "diagnostics" });
  assert.deepEqual(
    diagnostics.map((d) => [d.file, d.line, d.code]),
    [["prices.ts", 2, 2322]],
  );
  put("prices.ts", def);
});
test("multi-file edits preflight every match, preserve CRLF and honor denial and cancellation", async () => {
  const s = fresh(root);
  persist(s);
  put("sample", "aa\r\nbb\r\n");
  const edits = [
    { path: "sample", oldText: "aa\nbb", newText: "cc\ndd" },
    { path: "prices.ts", oldText: "mistake", newText: "20" },
  ];
  const abort = new AbortController();
  await assert.rejects(
    editSet(s, edits, () => {}, abort.signal),
    /exactly once/,
  );
  edits[1].oldText = "10";
  await assert.rejects(
    editSet(
      s,
      edits,
      () => {
        throw Error("denied");
      },
      abort.signal,
    ),
    /denied/,
  );
  await assert.rejects(editSet(s, edits, () => abort.abort(), abort.signal));
  assert.equal(read(root, "sample"), "aa\r\nbb\r\n");
  await editSet(s, edits, () => {}, new AbortController().signal);
  assert.equal(read(root, "sample"), "cc\r\ndd\r\n");
  assert.match(read(root, "prices.ts"), /20/);
  persist(s);
  await undo(s);
  assert.equal(read(root, "prices.ts"), def);
  assert.equal(read(root, "sample"), "aa\r\nbb\r\n");
});
