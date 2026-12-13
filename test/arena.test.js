import test, { after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-check-")),
);
process.env.ATLAS_HOME = path.join(dir, "state");
const { configure, open } = await import("../src/store.js");
const { compete, review, applyCandidate, history } =
  await import("../src/arena.js");
const { undo } = await import("../src/files.js");
const root = path.join(dir, "project");
const f = (name) => path.join(root, name);
const models = ["lab/min", "lab/fix", "lab/pass", "lab/error"];
const check = "node verify.cjs";
fs.mkdirSync(root);
fs.writeFileSync(
  f("verify.cjs"),
  "const fs=require('node:fs');fs.writeFileSync('noise.txt','not a patch');if(fs.readFileSync('version','utf8')!=='2')process.exit(1)",
);
fs.writeFileSync(f("version"), "1");
fs.writeFileSync(f(".env"), "PRIVATE=true");
fs.mkdirSync(path.join(process.env.ATLAS_HOME, "providers"), {
  recursive: true,
});
configure(
  (c) =>
    (c.providers.lab = {
      api: "extension",
      keyless: true,
      models: ["min", "fix", "pass", "error"],
    }),
);
fs.writeFileSync(
  path.join(process.env.ATLAS_HOME, "providers", "lab.mjs"),
  String.raw`
export async function* stream({messages,provider,tools}){
 if(tools.some(t=>['shell','fetch','remember','research'].includes(t.name)))throw Error('Leaked privilege')
 const last=messages.at(-1)
 if(provider.model==='error')throw Error('Lane exception')
 if(last.role==='user'){
   const fixed=provider.model==='pass'||(provider.model==='fix'&&last.text.includes('verification command failed'))
   yield {type:'call',name:'write',args:{path:'version',content:fixed?'2':'3'}}
   yield {type:'call',name:'write',args:{path:'log.md',content:provider.model}}
 }else yield {type:'text',text:'Done'}
 yield {type:'done',usage:{input:20,output:10}}
}
`,
);
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
test("separate candidates, baseline, verification retry, error isolation, transactional apply and undo", async () => {
  const result = await compete(root, { models, prompt: "upgrade", check });
  assert.equal(result.baseline.passed, false);
  assert.equal(result.snapshot.count, 2);
  assert.deepEqual(
    result.lanes.map((l) => l.status),
    ["failed", "passed", "passed", "error"],
  );
  assert.equal(result.lanes[1].checks.length, 2);
  assert.equal(result.lanes[1].edits.length, 2);
  assert.equal(result.lanes[1].tokens, 120);
  assert.equal(result.lanes[2].checks.length, 1);
  assert.equal(result.lanes[3].error, "Lane exception");
  assert.ok(!fs.existsSync(f("noise.txt")));
  assert.ok(!fs.existsSync(f("log.md")));
  assert.equal(fs.readFileSync(f("version"), "utf8"), "1");
  assert.equal(history(root)[0].id, result.id);
  assert.equal(review(root, result.id).lanes[1].status, "passed");
  await assert.rejects(applyCandidate(root, result.id, 1), /Only completed/);
  fs.writeFileSync(f("log.md"), "mine");
  await assert.rejects(applyCandidate(root, result.id, 2), /changed/);
  assert.equal(fs.readFileSync(f("version"), "utf8"), "1");
  fs.unlinkSync(f("log.md"));
  const session = await applyCandidate(root, result.id, 2);
  assert.equal(fs.readFileSync(f("version"), "utf8"), "2");
  assert.equal(fs.readFileSync(f("log.md"), "utf8"), "fix");
  await assert.rejects(applyCandidate(root, result.id, 3), /already/);
  fs.writeFileSync(f("log.md"), "mine");
  await assert.rejects(undo(session), /changed/);
  assert.equal(fs.readFileSync(f("version"), "utf8"), "2");
  fs.writeFileSync(f("log.md"), "fix");
  await undo(open(root, session.id));
  assert.equal(fs.readFileSync(f("version"), "utf8"), "1");
  assert.ok(!fs.existsSync(f("log.md")));
});
test("unchecked runs never launch a command and respect token budgets", async () => {
  const result = await compete(root, {
    models: models.slice(0, 2),
    prompt: "change",
    tokens: 10,
  });
  assert.ok(
    result.lanes.every((l) => l.status === "error" && /budget/.test(l.error)),
  );
  assert.ok(!fs.existsSync(f("log.md")));
});
