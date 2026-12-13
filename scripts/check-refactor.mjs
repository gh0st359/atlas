// Exercise the same worker and transaction path as desktop on a reproducible
// ESM fixture. Only this generated fixture is executed. No provider is used.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const temp = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-refactor-")),
);
const root = path.join(temp, "billing");
process.env.ATLAS_HOME = path.join(temp, "profile");
const { code, acceptRename } = await import("../src/code.js");
const { undo } = await import("../src/files.js");
const original = new Map();
const file = (name) => path.join(root, name);
function add(name, body) {
  original.set(name, body);
  fs.writeFileSync(file(name), body);
}
function unchanged() {
  for (const [name, body] of original)
    assert.equal(fs.readFileSync(file(name), "utf8"), body);
}
const count = 72;
function checkOutputs() {
  const output = JSON.parse(
    execFileSync(process.execPath, ["check.mjs"], {
      cwd: root,
      encoding: "utf8",
    }),
  );
  assert.equal(output.length, count);
  for (const [i, result] of output.entries())
    assert.deepEqual(result, [i * 3, "total", i + 1, 8]);
}
try {
  fs.mkdirSync(root);
  add("rates.mjs", "export function total(n) {return n * 3;}\n");
  const imports = [],
    calls = [];
  for (let i = 0; i < count; i++) {
    const alias = i % 3 === 0;
    const name = "invoice-" + i + ".mjs";
    const lines = [
      alias
        ? 'import {total as charge} from "./rates.mjs";'
        : 'import {total} from "./rates.mjs";',
      "// total is kept in documentation.",
      "function plus(total) { return total + 1; }",
      "const other = {total: 8};",
      "export function calculate(n) {",
      "  return [" +
        (alias ? "charge" : "total") +
        '(n), "total", plus(n), other.total];',
      "}",
      "",
    ];
    add(name, lines.join(i % 2 === 0 ? "\r\n" : "\n"));
    imports.push("import {calculate as f" + i + '} from "./' + name + '";');
    calls.push("f" + i + "(" + i + ")");
  }
  add(
    "check.mjs",
    imports.join("\n") +
      "\nconsole.log(JSON.stringify([" +
      calls.join(",") +
      "]));\n",
  );
  checkOutputs();
  const target = { file: "rates.mjs", line: 1, column: 17 };
  const plan = await code(root, {
    action: "rename",
    ...target,
    name: "invoiceTotal",
  });
  unchanged();
  assert.equal(plan.edits.length, count + 1);
  assert.equal(plan.occurrences, 121);
  const session = await acceptRename(root, plan);
  assert.match(
    fs.readFileSync(file("rates.mjs"), "utf8"),
    /function invoiceTotal/,
  );
  for (let i = 0; i < count; i++) {
    const name = "invoice-" + i + ".mjs";
    const expected = original
      .get(name)
      .replace("{total", "{invoiceTotal")
      .replace("[total(n)", "[invoiceTotal(n)");
    assert.equal(fs.readFileSync(file(name), "utf8"), expected);
  }
  const report = await code(root, { action: "diagnostics" });
  assert.equal(
    report.diagnostics.length,
    0,
    JSON.stringify(report.diagnostics.slice(0, 2)),
  );
  checkOutputs();
  await undo(session);
  unchanged();
  checkOutputs();
  console.log(
    JSON.stringify({
      node: process.version,
      platform: process.platform,
      files: original.size,
      changed: plan.edits.length,
      occurrences: plan.occurrences,
      aliasedImports: count / 3,
      runtimeChecks: count * 3,
      diagnostics: report.diagnostics.length,
      undo: "byte-identical",
    }),
  );
} finally {
  fs.rmSync(temp, { force: true, recursive: true, maxRetries: 3 });
}
