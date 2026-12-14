// Run with the Node binary inside an extracted portable distribution.
// Only built-ins may be imported from the checkout.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const dir = path.dirname(path.dirname(process.execPath));
const version = JSON.parse(
  fs.readFileSync(path.join(dir, "package.json"), "utf8"),
).version;
const windows = process.platform === "win32";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "Atlas user files "));
const project = path.join(root, "My Project");
process.env.ATLAS_HOME = path.join(root, "test profile");
delete process.env.ATLAS_VAULT_KEY;
const key = randomUUID();
const id = "sample" + randomUUID().replaceAll("-", "");
const endpoint = "http://127.0.0.1:8080/v1";
const source = path.join(project, "quantities.cjs");
const original = "module.exports=n=>Math.floor(n/10);\n";
const packaged = (name) =>
  import(pathToFileURL(path.join(dir, "src", name + ".js")).href);
const cli = (...args) =>
  execFileSync(process.execPath, [path.join(dir, "bin", "atlas.js"), ...args], {
    cwd: project,
    encoding: "utf8",
  });
try {
  const banner = execFileSync(
    windows ? "cmd.exe" : "./atlas",
    windows ? ["/d", "/c", "atlas.cmd --version"] : ["--version"],
    { cwd: dir, encoding: "utf8" },
  );
  assert.equal(banner.trim(), "atlas " + version);
  fs.mkdirSync(project);
  if (Number(version.split(".")[0]) >= 1) {
    assert.equal(JSON.parse(cli("doctor", "--json")).Atlas, version);
    const notes = "Follow up with Riley on Friday.";
    fs.writeFileSync(path.join(project, "notes.md"), notes);
    cli("word", "notes.md", "notes.docx");
    assert.ok(cli("read", "notes.docx").includes(notes));
  }
  fs.writeFileSync(source, original);
  fs.writeFileSync(
    path.join(project, "verify.cjs"),
    "const units=require('./quantities.cjs'); for(const [n,m] of [[0,0],[1,1],[10,1],[11,2],[23,3]]) if(units(n)!==m)process.exit(1)",
  );
  const log = cli(
    "repair",
    "quantities.cjs",
    "--trust-check",
    "--check",
    "node verify.cjs",
    "--json",
  )
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const { run } = log.at(-1);
  assert.equal(run.lanes[0].status, "passed");
  assert.equal(fs.readFileSync(source, "utf8"), original);
  const { session } = JSON.parse(cli("arena", "apply", run.id, "1", "--json"));
  assert.equal(
    fs.readFileSync(source, "utf8"),
    original.replace("floor", "ceil"),
  );
  const { open, workspace, config } = await packaged("store");
  const { undo } = await packaged("files");
  await undo(open(workspace(project), session));
  assert.equal(fs.readFileSync(source, "utf8"), original);
  console.log(
    "Extracted wrapper, local repair, review, apply and undo passed on",
    process.platform,
    process.arch,
    version,
  );
  fs.writeFileSync(
    path.join(project, "meter.ts"),
    "export function countUnits(n:number){return n+1}\n",
  );
  const symbol = JSON.parse(cli("code", "inspect", "meter.ts:1:17", "--json"));
  assert.match(symbol.signature, /countUnits/);
  const goal = "Track the countUnits call sites";
  const queued = JSON.parse(
    cli("mission", "queue", goal, "--workflow", "health", "--json"),
  );
  cli("mission", "worker", "--once", "--json");
  const done = JSON.parse(cli("mission", "show", queued.id, "--json"));
  assert.equal(done.status, "done");
  assert.equal(done.spent, 0);
  assert.equal(
    JSON.parse(cli("recall", goal, "--json")).matches[0].id,
    done.session,
  );
  console.log(
    "Compiler worker, queued local diagnostics and history search passed.",
  );
  const { connect, lookup, disconnect } = await packaged("models");
  const { reveal } = await packaged("credentials");
  connect({ id, model: "sample", baseUrl: endpoint, key });
  try {
    const settings = config();
    assert.equal(settings.keys[id].store, "keychain");
    assert.equal(JSON.stringify(settings).includes(key), false);
    assert.equal(lookup(id + "/sample").key, key);
  } finally {
    disconnect(id);
  }
  assert.throws(
    () => reveal({ id, baseUrl: endpoint, secret: { store: "keychain" } }),
    /Missing credential/,
  );
  console.log("Native credential write, retrieval and removal passed.");
} finally {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
