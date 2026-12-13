import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { repairsFor, findRepair } from "../src/repair.js";

const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-local-check-")),
);
process.env.ATLAS_HOME = path.join(dir, "profile");
const root = path.join(dir, "inventory");
fs.mkdirSync(root);
const { compete, applyCandidate } = await import("../src/arena.js");
const { undo } = await import("../src/files.js");
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
const file = "packs.cjs";
const prompt = "Calculate packs";
const source = path.join(root, file);
const original = "module.exports = count => Math.floor(count / 6);\n";
fs.writeFileSync(source, original);
fs.writeFileSync(
  path.join(root, "verify.cjs"),
  "const packs=require('./packs.cjs'); for (const n of [0,1,5,6,7,12,13]) if(packs(n)!==Math.ceil(n/6)) process.exit(1);",
);
const check = "node verify.cjs";

test("repair respects lines, token boundaries, comments, strings, trial limits and grammar", () => {
  const text =
    "const s = 'v < 5'; // x === y\r\nconst y = (x) /* < */ < 3;\r\nlet f = a || b && c;";
  const output = [...repairsFor(text, { file, line: 2, trials: 1 })];
  assert.equal(output.length, 1);
  assert.equal(output[0].edits[0].after, text.replace("< 3", "<= 3"));
  assert.deepEqual([...repairsFor(text, { file, line: 1 })], []);
  assert(
    ![...repairsFor(text, { file, line: 3 })].some((x) =>
      x.edits[0].after.includes("??"),
    ),
  );
});
test("model-free repair fails and passes twice, survives handoff and refuses drift", async () => {
  const result = await compete(root, { prompt, repair: { file }, check });
  const lane = result.lanes[0];
  assert.equal(lane.status, "passed");
  assert.equal(lane.tokens + lane.requests, 0);
  assert.equal(result.baseline.passed, false);
  assert.deepEqual(
    lane.checks.map((c) => c.passed),
    [true, false, true],
  );
  assert.match(lane.edits[0].patch, /Math.ceil/);
  assert.equal(fs.readFileSync(source, "utf8"), original);
  fs.writeFileSync(source, "my change");
  await assert.rejects(applyCandidate(root, result.id, 1), /changed/);
  fs.writeFileSync(source, original);
  const session = await applyCandidate(root, result.id, 1);
  assert.equal(
    fs.readFileSync(source, "utf8"),
    original.replace("floor", "ceil"),
  );
  await undo(session);
  assert.equal(fs.readFileSync(source, "utf8"), original);
});
test("no patch when the original already passes or results change on repetition", async () => {
  const result = await compete(root, {
    prompt,
    repair: { file },
    check: "node --version",
  });
  assert.equal(result.lanes[0].status, "error");
  assert.match(result.lanes[0].error, /already passes/);
  for (const passes of [
    [true, true],
    [true, false, false],
  ]) {
    const lane = { checks: [], actions: [], edits: [] };
    await assert.rejects(
      findRepair({
        original,
        lane,
        options: { file },
        baseline: { passed: false, output: "error" },
        signal: new AbortController().signal,
        update: () => {},
        execute: async () => ({ passed: passes.shift() }),
      }),
      /inconsistent/,
    );
    assert.deepEqual(lane.edits, []);
  }
});
test("repair validates files, bounds and authorization before running checks", async () => {
  for (const [repair, command] of [
    [{ file }, ""],
    [{ file: ".env" }, check],
    [{ file: "packs.spec.js" }, check],
    [{ file: "verify.cjs" }, check],
    [{ file: "../outside.js" }, check],
    [{ file, trials: 33 }, check],
    [{ file, line: 0 }, check],
  ]) {
    await assert.rejects(compete(root, { prompt, repair, check: command }));
  }
  const result = spawnSync(
    process.execPath,
    ["bin/atlas.js", "repair", file, "-C", root, "--check", check, "--json"],
    { encoding: "utf8" },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /trust-check/);
});
