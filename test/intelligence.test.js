import { test, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-mind-")),
);
process.env.ATLAS_HOME = path.join(dir, "state");
const { home, configure, fresh } = await import("../src/store.js");
const { route, usage, retrieve, setRoutes, updateKnowledge } =
  await import("../src/intelligence.js");
const { run } = await import("../src/agent.js");
const root = path.join(dir, "work");
fs.mkdirSync(root);
configure((c) => {
  c.providers.test = { keyless: true, models: ["a"], api: "extension" };
  c.prices = { "test/b": { input: 1, output: 4 } };
});
fs.mkdirSync(path.join(home, "providers"), { recursive: true });
fs.writeFileSync(
  path.join(home, "providers", "test.mjs"),
  `export async function* stream({system,provider}){
 if(provider.model==="down")throw Error("offline");
 if(provider.model==="partial"){yield {type:"text",text:"hello"};throw Error("partial")}
 yield {type:"text",text:system.includes("invoice")?"memory":"ordinary"};yield {type:"done",usage:{input:20,output:5}};
}`,
);
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
test("workspace knowledge connects curated notes, can be pinned and forgotten", async () => {
  for (const text of ["Keep invoice references", "Contact Carol"])
    await updateKnowledge(root, { action: "add", text, tags: ["clients"] });
  const list = await retrieve(root, "payment");
  assert.equal(list[0].text, "Keep invoice references");
  assert.equal(list.length, 2);
  assert.deepEqual(await retrieve(dir, "invoice"), []);
  const id = list[1].id;
  await updateKnowledge(root, { action: "pin", id });
  assert.equal((await retrieve(root, "unrelated"))[0].id, id);
  await updateKnowledge(root, { action: "forget", id });
  assert.equal((await retrieve(root, "unrelated")).length, 0);
});
test("approved routes pass curated context, estimate cost and do not retry a partial response", async () => {
  setRoutes({
    quick: "test/down",
    code: "test/a",
    deep: "test/partial",
    fallback: "test/b",
  });
  assert.equal(route("auto", "fix the code").model, "test/a");
  const result = await run(fresh(root), { model: "auto", prompt: "payment" });
  assert.equal(result, "memory");
  assert.equal(usage(root).find((v) => v.model === "test/b").usd, 0.00004);
  await assert.rejects(
    run(fresh(root), { model: "auto", prompt: "design" }),
    /partial/,
  );
  assert.equal(usage(root).find((v) => v.model === "test/b").calls, 1);
  configure((c) => (c.providers.test.baseUrl = "http://localhost:9000/"));
  assert.throws(() => route("auto", "payment"), /changed/);
});
