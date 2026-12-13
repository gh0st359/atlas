import { test, after } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
const parent = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-flow-")),
);
const root = path.join(parent, "project");
fs.mkdirSync(root);
process.env.ATLAS_HOME = path.join(parent, "profile");
const { configure, open, home } = await import("../src/store.js");
const {
  mission,
  control,
  enqueue,
  executeMission,
  workNext,
  listMissions,
  validateFlow,
} = await import("../src/missions.js");
const { review } = await import("../src/arena.js");
configure((c) => {
  c.providers.lab = { api: "extension", keyless: true, models: ["one", "two"] };
});
fs.mkdirSync(path.join(home, "providers"), { recursive: true });
fs.writeFileSync(
  path.join(home, "providers", "lab.mjs"),
  `
import {setTimeout as sleep} from "node:timers/promises";
export async function* stream({messages,tools,provider,signal}){
 const input=messages[0].text;
 const patch=input.includes("Your role: Implement");
 if(tools.some(t=>["research","remember","shell","fetch"].includes(t.name)||(!patch&&["edit","rename_symbol","edit_set","write"].includes(t.name))))throw Error("Privilege leak");
 if(input.startsWith("cancel me"))await sleep(4000,null,{signal});
 if(input.includes("Your role: Trace.")&&input.startsWith("recover")&&!globalThis.tried){globalThis.tried=true;throw Error("Unavailable");}
 if(input.includes("Your role: Report.")&&!(input.includes("trace fact")&&input.includes("coverage fact")&&input.includes("challenge fact")))throw Error("Missing prior findings");
 await sleep(35);
 if(patch && messages.length===1)yield {type:"call",name:"write",args:{path:"result.txt",content:"ok"}};
 else yield {type:"text",text:input.match(/Your role: (\\w+)/)[1].toLowerCase()+" fact via "+provider.model};
 yield {type:"done",usage:{input:20,output:5}};
}
`,
);
after(() => fs.rmSync(parent, { recursive: true, force: true, maxRetries: 3 }));
const add = (prompt, o = {}) =>
  enqueue(root, { prompt, models: ["lab/one", "lab/two"], ...o });
test("specialists overlap, share evidence with the reviewer and produce a resumable session", async () => {
  const j = add("find behavior");
  const result = await executeMission(root, j.id);
  assert.equal(result.status, "done", JSON.stringify(result.stages));
  assert.equal(result.spent, 100);
  const [a, b, c, d] = result.stages;
  assert.ok(a.started < b.finished && b.started < a.finished);
  assert.ok(c.started >= Math.max(a.finished, b.finished));
  assert.match(d.output, /report fact via two/);
  assert.match(open(root, result.session).messages.at(-1).text, /report fact/);
  assert.equal(listMissions(root)[0].status, "done");
});
test("failed dependencies block synthesis and resume reuses previous successful stages", async () => {
  const job = add("recover work");
  const failed = await executeMission(root, job.id);
  assert.deepEqual(
    failed.stages.map((s) => s.status),
    ["failed", "done", "blocked", "blocked"],
  );
  const end = failed.stages[1].finished;
  control(root, job.id, "resume");
  const result = await workNext(root);
  assert.equal(result.status, "done");
  assert.equal(result.stages[1].finished, end);
  assert.equal(result.spent, 100);
});
test("a scheduled job has one owner, cancellation from another client terminates calls", async () => {
  const job = add("cancel me");
  const started = executeMission(root, job.id);
  await assert.rejects(executeMission(root, job.id), /worker/);
  assert.equal(await workNext(root), null);
  control(root, job.id, "stop");
  const stopped = await started;
  assert.equal(stopped.status, "stopped");
  assert.equal(mission(root, job.id).session, undefined);
});
test("implementation creates only a reviewable Arena patch", async () => {
  const job = await executeMission(
    root,
    add("implement", { workflow: "implement" }).id,
  );
  assert.equal(job.status, "done", JSON.stringify(job.stages));
  assert.equal(fs.existsSync(path.join(root, "result.txt")), false);
  const lane = review(root, job.stages.at(-1).arena).lanes[0];
  assert.equal(lane.status, "ready");
  assert.match(lane.edits[0].patch, /\+ok/);
});
test("recurrence is finite, validates the graph and defers future work", async () => {
  assert.throws(() => add("invalid", { runs: 9999 }));
  assert.throws(
    () =>
      validateFlow([
        { id: "a", needs: ["b"] },
        { id: "b", needs: ["a"] },
      ]),
    /cycle/,
  );
  const job = add("repeat", { workflow: "review", every: 60000, runs: 2 });
  const result = await executeMission(root, job.id);
  const second = mission(root, result.next);
  assert.equal(second.remaining, 0);
  assert.equal(second.series, job.id);
  assert.equal(await workNext(root), null);
  control(root, second.id, "stop");
  assert.equal(mission(root, second.id).status, "stopped");
});
test("an exhausted budget prevents dependent stages from starting model calls", async () => {
  const job = await executeMission(root, add("budget", { tokens: 5 }).id);
  assert.equal(job.status, "failed");
  assert.match(job.stages[2].error, /budget/);
});
test("staged changes require explicit checks, preserve evidence, block failing or stale applies and support offline CLI verification", async () => {
  const { verifyCandidate, applyCandidate } = await import("../src/arena.js");
  const { execFileSync } = await import("node:child_process");
  const { undo } = await import("../src/files.js");
  const j = await executeMission(
    root,
    add("Verify later", { workflow: "implement" }).id,
  );
  const id = j.stages.at(-1).arena;
  const check = "node check.cjs";
  fs.writeFileSync(
    path.join(root, "check.cjs"),
    "const fs=require('node:fs');if(!fs.existsSync('result.txt')||fs.readFileSync('result.txt','utf8')!=='ok')process.exit(1)",
  );
  fs.writeFileSync(path.join(root, "fail.cjs"), "process.exit(1)");
  await assert.rejects(verifyCandidate(root, id, 1, { check }), /Authorize/);
  await assert.rejects(
    verifyCandidate(root, id, 1, { check: "node result.txt", trusted: true }),
    /input/,
  );
  const failed = await verifyCandidate(root, id, 1, {
    check: "node fail.cjs",
    trusted: true,
  });
  assert.equal(failed.lanes[0].status, "failed");
  await assert.rejects(applyCandidate(root, id, 1), /failed checks/);
  const args = [
    "bin/atlas.js",
    "arena",
    "verify",
    id,
    "1",
    "-C",
    root,
    "--check",
    check,
    "--json",
  ];
  assert.throws(
    () => execFileSync(process.execPath, args, { stdio: "pipe" }),
    /trust-check/,
  );
  const { lanes } = JSON.parse(
    execFileSync(process.execPath, [...args, "--trust-check"], {
      encoding: "utf8",
    }),
  );
  assert.deepEqual(
    lanes[0].checks.map((c) => c.passed),
    [false, true, false, true],
  );
  assert.equal(lanes[0].status, "passed");
  assert.equal(fs.existsSync(path.join(root, "result.txt")), false);
  const other = path.join(root, "new.txt");
  fs.writeFileSync(other, "unrelated change");
  await assert.rejects(applyCandidate(root, id, 1), /Workspace changed/);
  fs.unlinkSync(other);
  const session = await applyCandidate(root, id, 1);
  assert.equal(fs.readFileSync(path.join(root, "result.txt"), "utf8"), "ok");
  await undo(session);
});
