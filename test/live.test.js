import test from "node:test";
import assert from "node:assert/strict";
import { planVisit, chunks, approval } from "../desktop/live.js";
import { toolbox } from "../src/tools.js";

const url = "https://example.com/notes";
test("live browsing binds a specific page or opens an explicit search", () => {
  assert.throws(() => planVisit({}), /visible tab/);
  const inspect = planVisit({}, url);
  assert.equal(inspect.open, false);
  assert.equal(inspect.origin, "https://example.com");
  assert.equal(approval(inspect).vision, false);
  const search = planVisit({ search: "Lisbon & ferry" });
  assert.equal(search.open, true);
  assert.equal(new URL(search.url).searchParams.get("q"), "Lisbon & ferry");
  const plan = planVisit({
    url,
    steps: [{ action: "fill", target: "Search", value: "Lisbon" }],
    vision: true,
  });
  assert.deepEqual(approval(plan).items, [
    { label: "Fill", target: "Search", value: "Lisbon" },
  ]);
  assert.equal(approval(plan).vision, true);
});
test("invalid or ambiguous live instructions are rejected before approval", () => {
  for (const args of [
    { url: "file:///private" },
    { url: "https://a:b@example.com" },
    { url, search: "example" },
    { search: " " },
    { url, steps: "click" },
    { url, steps: [{ action: ["click"], target: "x" }] },
    ...[
      { action: "script", target: "console" },
      { action: "press", target: "button", value: "Control+S" },
      { action: "type", target: "x" },
      { action: "fill", target: " ", value: "x" },
      { action: "click", target: "Save", value: "anything" },
      { action: "fill", target: "Name", value: "a".repeat(2001) },
    ].map((step) => ({ url, steps: [step] })),
  ])
    assert.throws(() => planVisit(args));
});
test("live input is grapheme-safe, bounded for long text and respects reduced motion", () => {
  assert.deepEqual(chunks("á👩🏽‍💻🚠"), ["á", "👩🏽‍💻", "🚠"]);
  const value = "São Paulo 🚡 ".repeat(120);
  assert.equal(chunks(value).join(""), value);
  assert.ok(chunks(value).length <= 76);
  assert.deepEqual(chunks(""), [""]);
  assert.deepEqual(chunks(value, true), [value]);
});
test("the desktop capability is scoped to foreground Agent and Edit runs and requires approval", async () => {
  let calls = 0;
  const ctx = {
    session: { root: process.cwd() },
    signal: new AbortController().signal,
    skills: new Map(),
    approve: async () => false,
    liveBrowser: async (args, permit) => {
      await permit(approval(planVisit(args, url)));
      calls++;
      return { summary: { text: "raw page" } };
    },
  };
  for (const mode of ["agent", "edit"]) {
    const browser = toolbox({ ...ctx, mode }).tools.get("browser");
    assert.ok(browser.schema.parameters.properties.search);
    await assert.rejects(browser.run({}), /Denied by user/);
    await assert.rejects(
      browser.run({ script: "bogus" }),
      /additional properties/,
    );
  }
  assert.equal(calls, 0);
  for (const restricted of [
    { mode: "plan" },
    { mode: "agent", worker: true },
  ]) {
    assert.equal(
      toolbox({ ...ctx, ...restricted }).tools.has("browser"),
      false,
    );
  }
  const cli = toolbox({
    ...ctx,
    mode: "agent",
    liveBrowser: undefined,
  }).tools.get("browser");
  assert.ok(cli.schema.parameters.properties.device);
  await assert.rejects(cli.run({}), /required property 'url'/);
});
test("live action plans can progress beyond twenty steps with explicit approval labels", () => {
  const steps = Array.from({ length: 40 }, (_, i) => ({
    action: "check",
    target: "Item " + i,
  }));
  steps.push(
    { action: "doubleClick", target: "Details" },
    { action: "uncheck", target: "Reminder" },
  );
  for (const value of [
    "ArrowLeft",
    "ArrowRight",
    "Home",
    "End",
    "PageUp",
    "PageDown",
    "Escape",
  ])
    steps.push({ action: "press", target: "Panel", value });
  const plan = planVisit({ url, steps });
  assert.equal(approval(plan).items.length, steps.length);
  assert.equal(approval(plan).items[40].label, "Double-click");
  assert.equal(approval(plan).items[41].label, "Uncheck");
});
