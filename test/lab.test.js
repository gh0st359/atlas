import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
const root = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-lab-")),
);
process.env.ATLAS_HOME = path.join(root, "profile");
const { home, configure } = await import("../src/store.js");
const { evaluate, adopt, experiment, qualifies } =
  await import("../src/lab.js");
const { inspectPlugin, updatePlugin, plugin } =
  await import("../src/plugins.js");
const { serve } = await import("../src/service.js");
const { atlasClient } = await import("../src/client.js");
const { mission } = await import("../src/missions.js");
configure(
  (c) =>
    (c.providers.demo = { api: "extension", keyless: true, models: ["learn"] }),
);
fs.mkdirSync(path.join(home, "providers"));
fs.writeFileSync(
  path.join(home, "providers", "demo.mjs"),
  `export async function* stream({messages,system,tools}){
 if(tools.length)throw Error("No tool allowed");
 let text="try again";
 if(system.startsWith("Revise")){
 if(JSON.stringify(messages).includes("PRIVATE_CASE"))throw Error("Held-out example leaked");
 text="Return only the category."
 }else if(system==="Return only the category.")text="fruit";
 yield {type:"text",text};yield {type:"done",usage:{input:21,output:3}}
}`,
);
const name = "suite.json";
const cases = [
  { id: "a", prompt: "apple", exact: "fruit" },
  {
    id: "b",
    prompt: "PRIVATE_CASE banana",
    heldOut: true,
    includes: ["fruit"],
  },
];
fs.writeFileSync(path.join(root, name), JSON.stringify({ cases }));
after(() => fs.rmSync(root, { force: true, recursive: true, maxRetries: 5 }));
test("no tools or reserved examples in revision, paired repeated trials, regression guard, explicit adoption", async () => {
  const run = await evaluate(root, {
    name,
    models: ["demo/learn"],
    improve: true,
    rounds: 2,
  });
  assert.equal(run.error, undefined);
  assert.equal(run.rows.length, 8);
  assert.equal(run.spent, 9 * 24);
  assert.equal(run.eligible, true);
  assert.equal(experiment(root, run.id.slice(0, 12)).scores[1].passed, 4);
  assert.equal(fs.existsSync(path.join(home, "skills", "fruit")), false);
  const saved = adopt(root, run.id, "fruit");
  assert.equal(fs.readFileSync(saved, "utf8").trim(), run.proposal);
  assert.throws(() => adopt(root, run.id, "fruit"));
  run.rows.find((r) => r.variant === "baseline").passed = true;
  run.rows.find((r) => r.variant === "candidate").passed = false;
  assert.equal(qualifies(run), false);
});
test("budget stop persists partial trials and rules out adoption", async () => {
  const run = await evaluate(root, {
    name,
    models: ["demo/learn"],
    improve: true,
    tokens: 2,
  });
  assert.equal(run.status, "failed");
  assert.equal(experiment(root, run.id).eligible, false);
  assert.throws(() => adopt(root, run.id, "oops"));
});
test("template installs an immutable snapshot, rejecting model overrides and patch stages", () => {
  const file = "template.json";
  function load(stage) {
    fs.writeFileSync(
      path.join(root, file),
      JSON.stringify({
        name: "brief",
        version: "1.0.0",
        stages: [{ id: "Check", ...stage }],
      }),
    );
    return inspectPlugin(root, file);
  }
  const item = load({ prompt: "Compare" });
  updatePlugin(item);
  assert.throws(() => load({ model: "demo/learn" }));
  assert.throws(() => load({ kind: "patch" }));
  assert.equal(plugin("brief").stages[0].prompt, "Compare");
  updatePlugin(item, true);
  assert.throws(() => plugin("brief"));
});
test(
  "loopback API authenticates, rejects web origins and mutating tasks, streams queue state and pins limits",
  { timeout: 10000 },
  async (t) => {
    const token = randomUUID(),
      server = await serve(root, {
        port: 0,
        token,
        model: "demo/learn",
        tokens: 3000,
      });
    t.after(server.close);
    const client = atlasClient({
      port: Number(new URL(server.url).port),
      token,
    });
    const endpoint = server.url + "/v1/missions";
    assert.equal((await fetch(endpoint)).status, 401);
    assert.equal(
      (
        await fetch(endpoint, {
          headers: {
            authorization: "Bearer " + token,
            origin: "https://example.org",
          },
        })
      ).status,
      401,
    );
    await assert.rejects(client.queue("bad", "implement"));
    const event = new Promise((resolve, reject) => {
      const off = client.watch((data) => {
        if (data.length) resolve(data);
      }, reject);
      t.after(off);
    });
    const queued = await client.queue("Compare proposals");
    assert.equal((await event)[0].id, queued.id);
    assert.equal((await client.show(queued.id)).status, "queued");
    assert.equal((await client.list())[0].prompt, undefined);
    assert.equal(mission(root, queued.id).tokens, 3000);
  },
);
