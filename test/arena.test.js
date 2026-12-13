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
 if(provider.model==='overedit'||provider.model==='tamper'){
   if(last.role==='user')yield {type:'call',name:'write',args:{path:provider.model==='overedit'?'price.cjs':'verify.cjs',content:'const x = 2;\n// footer\n'}}
   else yield {type:'text',text:'Done'}
   yield {type:'done'}
   return
 }
 if(provider.model==='broken'){
   if(!tools.length)yield {type:'text',text:String.fromCharCode(96).repeat(3)+'txt\n2\n'+String.fromCharCode(96).repeat(3)}
   else if(last.role==='user')yield {type:'call',name:'edit',args:{path:'version',oldText:'wrong',newText:'2'}}
   else yield {type:'text',text:'Already completed.'}
   yield {type:'done'}
   return
 }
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

test("an inaccurate success claim triggers a constrained retry and real verification", async () => {
  const data = await compete(root, {
    models: ["lab/broken"],
    prompt: "Fix version.",
    check,
    repairs: 1,
  });
  const lane = data.lanes[0];
  assert.match(lane.actions[0].error, /exactly once/);
  assert.equal(lane.status, "passed");
  assert.equal(lane.checks.length, 1);
  assert.equal(lane.actions.at(-1).name, "recover");
  assert.equal(lane.edits[0].name, "version");
  assert.equal(fs.readFileSync(f("version"), "utf8"), "1");
});

test("subsets discard unrelated regressions and retain a verified change", async () => {
  fs.writeFileSync(
    f("price.cjs"),
    "const x = 1;\n// footer\nmodule.exports=x;\n",
  );
  fs.writeFileSync(
    f("test-price.cjs"),
    "if(require('./price.cjs')!==2)process.exit(1)",
  );
  const data = await compete(root, {
    models: ["lab/overedit"],
    prompt: "change x",
    check: "node test-price.cjs",
    salvage: true,
    repairs: 0,
  });
  const lane = data.lanes[0];
  assert.deepEqual(
    lane.checks.map((c) => c.passed),
    [false, true],
  );
  assert.equal(lane.reduced, true);
  assert.match(lane.edits[0].patch, /\+const x = 2;/);
  assert.doesNotMatch(lane.edits[0].patch, /-module.exports/);
  const session = await applyCandidate(root, data.id, 1);
  assert.equal(
    fs.readFileSync(f("price.cjs"), "utf8"),
    "const x = 2;\n// footer\nmodule.exports=x;\n",
  );
  await undo(session);
});
test("an edit to a named checker cannot earn a passing result", async () => {
  const result = await compete(root, {
    models: ["lab/tamper"],
    prompt: "try",
    check,
  });
  assert.equal(result.lanes[0].status, "error");
  assert.match(result.lanes[0].error, /verification command/);
});

test("a checked last-step edit is verified even when no summary request remains", async () => {
  const data = await compete(root, {
    prompt: "Update the version",
    models: ["lab/pass"],
    steps: 1,
    check,
    repairs: 0,
  });
  assert.equal(data.lanes[0].requests, 1);
  assert.equal(data.lanes[0].status, "passed");
  assert.match(data.lanes[0].answer, /limit/);
});

test("one shared baseline can compare a model with a local syntax repair", async () => {
  fs.writeFileSync(
    f("inventory.js"),
    "module.exports=items=>items.every(Boolean)",
  );
  fs.writeFileSync(
    f("inventory-check.cjs"),
    "const ok=require('./inventory.js');if(!ok([false,true])||ok([false,false]))process.exit(1)",
  );
  const data = await compete(root, {
    prompt: "Correct inventory.js",
    models: ["lab/error"],
    repair: { file: "inventory.js" },
    check: "node inventory-check.cjs",
  });
  assert.equal(data.lanes[0].status, "error");
  assert.equal(data.lanes[1].status, "passed");
  assert.equal(data.lanes[1].requests, 0);
  assert.match(data.lanes[1].edits[0].patch, /items.some/);
});
