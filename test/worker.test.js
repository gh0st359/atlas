import { test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
const temp = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-service-")),
);
process.env.ATLAS_HOME = path.join(temp, "profile");
const root = path.join(temp, "project");
fs.mkdirSync(root);
fs.writeFileSync(path.join(root, "report.txt"), "quarterly report");
const { configure, home } = await import("../src/store.js");
const { enqueue, mission, control, executeMission, guide } =
  await import("../src/missions.js");
const { waves } = await import("../src/waves.js");
configure((c) => {
  c.providers.fixture = {
    api: "extension",
    models: ["alpha", "beta"],
    keyless: true,
  };
});
fs.mkdirSync(path.join(home, "providers"), { recursive: true });
fs.writeFileSync(
  path.join(home, "providers", "fixture.mjs"),
  `
export async function* stream({messages,tools}){
 const prompt=messages[0].text;
 if(tools.some(t=>["shell","write","edit","research"].includes(t.name)))throw Error("privileges");
 const plan=prompt.includes("role: Coordinator.");
 if(plan&&!globalThis.called){globalThis.called=true;throw Error("Unavailable")}
 if(prompt.includes("role: Draft.")&&(!prompt.includes("## Expert 1")||!prompt.includes("## Expert 2")))throw Error("incomplete");
 yield {type:"text",text:plan?JSON.stringify({roles:[{name:"Finance",task:"Read invoices",model:"other/private",kind:"patch"},{name:"Design",task:"Analyze requirements"}]}):"checked"};
 yield {type:"done",usage:{input:20,output:10}};
}`,
);
after(() => fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 }));
test("dynamic teams retry transient errors, validate model assignments and rebuild cleanly on repeat", async () => {
  const j = enqueue(root, {
    workflow: "team",
    prompt: "Compare quotes",
    models: ["fixture/alpha", "fixture/beta"],
    retries: 1,
  });
  guide(root, j.id, "Compare the deadlines");
  const result = await executeMission(root, j.id);
  assert.ok(result.stages.every((s) => s.guided));
  assert.equal(result.status, "done", JSON.stringify(result.stages));
  assert.equal(result.stages[0].attempts, 2);
  assert.equal(result.stages[1].kind, "research");
  assert.equal(result.stages[1].model, "fixture/beta");
  assert.deepEqual(
    waves(result.stages).map((g) => g.length),
    [1, 2, 1, 1, 1],
  );
  const repeat = control(root, j.id, "repeat");
  assert.equal(repeat.stages.length, 4);
  assert.equal((await executeMission(root, repeat.id)).status, "done");
});
test("a different worker process consumes an offline mission once and shuts down on request", async () => {
  const cli = (op) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        ["bin/atlas.js", "worker", op, "-C", root, "--json"],
        { encoding: "utf8", timeout: 20000 },
      ),
    );
  const job = enqueue(root, {
    prompt: "quarterly report",
    stages: [{ id: "Look", kind: "locate" }],
  });
  try {
    assert.equal(cli("start").active, true);
    for (let i = 0; i < 100 && mission(root, job.id).status !== "done"; i++)
      await sleep(100);
    assert.equal(mission(root, job.id).status, "done");
    assert.deepEqual(cli("unwatch").roots, []);
  } finally {
    assert.equal(cli("stop").active, false);
  }
});
