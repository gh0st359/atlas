// Local, repeatable task evaluation. Run ONLY in a disposable development environment.
// Model-generated code has the same privileges as the person running this script.
import { parseArgs } from "node:util";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { compete } from "../src/arena.js";
import { catalog } from "../src/models.js";

const tasks = [
  {
    id: "shipping",
    file: "pricing.cjs",
    prompt:
      "Shipping should be free at and above a subtotal of 5000 cents. Fix the threshold in pricing.cjs. All smaller orders still cost 499 cents to ship.",
    code: "function shipping(subtotal) {\n  if (subtotal > 5000) return 0;\n  return 499;\n}\nmodule.exports = { shipping };\n",
    fix: ["> 5000", ">= 5000"],
    tests:
      "for (const n of [5000,0,4999,5001,9000]) assert.equal(api.shipping(n), n >= 5000 ? 0 : 499, 'shipping at '+n);",
  },
  {
    id: "config",
    file: "options.cjs",
    prompt:
      "Fix the fallback in options.cjs. A setting of 0, false or an empty string must be preserved. Only null and undefined should use the fallback.",
    code: "function setting(value, fallback) {\n  return value || fallback;\n}\nmodule.exports = { setting };\n",
    fix: ["||", "??"],
    tests:
      "for (const value of [0,false,'',null,undefined,3,'hello',NaN]) assert.equal(api.setting(value, 42),value ?? 42,'value '+value);",
  },
  {
    id: "leaderboard",
    file: "ranking.cjs",
    prompt:
      "In ranking.cjs, topScores must never mutate the caller's array. Return the highest scores in descending numeric order with duplicates intact and at most count results. Preserve the default count.",
    code: "function topScores(scores, count = 3) {\n  return scores.sort((a, b) => b - a).slice(0, count);\n}\nmodule.exports = { topScores };\n",
    fix: ["scores.sort", "scores.slice().sort"],
    tests:
      "const input = [10, 2, 20, -3, 20]; assert.deepEqual(api.topScores(input),[20,20,10]); assert.deepEqual(input,[10,2,20,-3,20],'input changed'); assert.deepEqual(api.topScores(Object.freeze(input),0),[]); assert.deepEqual(api.topScores([2,10,-7],5),[10,2,-7]); assert.deepEqual(api.topScores([]),[]);",
  },
];
const { values: options } = parseArgs({
  options: {
    model: { type: "string", short: "m", multiple: true },
    "trust-check": { type: "boolean" },
    "fixtures-only": { type: "boolean" },
    task: { type: "string" },
    local: { type: "boolean" },
  },
});
const dry = options["fixtures-only"];
if (!dry && !options["trust-check"])
  throw Error(
    "Use --fixtures-only to test the suite, or --trust-check to permit executing generated code with your account permissions.",
  );
if (options.local && options.model)
  throw Error("Choose --local or one or more -m models.");
const models = options.local
  ? []
  : (options.model ?? Array(2).fill(catalog().selected));
const selected = tasks.filter((t) => !options.task || t.id === options.task);
if (!selected.length) throw Error("Choose shipping, config or leaderboard");
const summary = [];
const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
for (const task of selected) {
  controller.signal.throwIfAborted();
  const dir = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "atlas-eval-")),
  );
  try {
    const root = path.join(dir, "project");
    fs.mkdirSync(root);
    const source = path.join(root, task.file);
    const oracle = path.join(dir, "check.cjs");
    fs.writeFileSync(
      oracle,
      "const assert=require('node:assert/strict');\nconst api=require(require('node:path').join(process.cwd()," +
        JSON.stringify(task.file) +
        "));\n" +
        task.tests +
        "\nconsole.log('PASS');\n",
    );
    const check = () =>
      execFileSync(process.execPath, [oracle], { cwd: root, stdio: "pipe" });
    fs.writeFileSync(source, task.code.replace(...task.fix));
    check();
    fs.writeFileSync(source, task.code);
    let failed = false;
    try {
      check();
    } catch (error) {
      if (!error.stderr.toString().includes("AssertionError")) throw error;
      failed = true;
    }
    if (!failed) throw Error("Invalid baseline");
    if (dry) {
      console.log(task.id + " · broken rejected, reference passed");
      continue;
    }
    if (process.platform === "win32" && oracle.includes("'"))
      throw Error("Choose a temp directory without quotes");
    const quoted = "'" + oracle.replaceAll("'", "'\\''") + "'";
    const result = await compete(root, {
      prompt:
        task.prompt +
        " Read " +
        task.file +
        " first, then use the edit tool. Preserve the module exports.",
      models,
      repair: options.local ? { file: task.file } : undefined,
      steps: 6,
      repairs: 1,
      salvage: true,
      tokens: 32000,
      check: "node " + quoted,
      signal: controller.signal,
    });
    if (
      result.baseline.passed ||
      !result.baseline.output.includes("AssertionError")
    )
      throw Error("Invalid check command. Ensure node is on PATH.");
    const row = {
      task: task.id,
      run: result.id,
      elapsedMs: result.finished - result.date,
      candidates: result.lanes.map((l) => ({
        strategy: l.strategy,
        model: l.model,
        status: l.status,
        requests: l.requests,
        tokens: l.tokens,
        checks: l.checks.map((c) => c.passed),
        recovered: l.actions.some((a) => a.name === "recover"),
        reduced: !!l.reduced,
        elapsedMs: l.elapsed,
      })),
    };
    summary.push(row);
    console.log(JSON.stringify(row));
  } finally {
    fs.rmSync(dir, { force: true, recursive: true, maxRetries: 3 });
  }
}
if (!dry) {
  const solved = summary.filter((t) =>
    t.candidates.some((c) => c.status === "passed"),
  ).length;
  console.log(JSON.stringify({ solved, total: summary.length }));
  if (solved !== summary.length) process.exitCode = 2;
}
