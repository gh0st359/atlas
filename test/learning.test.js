import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { execFileSync } from "node:child_process";

const dir = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-skill-")),
);
process.env.ATLAS_HOME = path.join(dir, "profile");
const { draftSkill, saveSkill } = await import("../src/learning.js");
const { home, configure, fresh, persist } = await import("../src/store.js");
const { skills } = await import("../src/tools.js");
const { run, visible } = await import("../src/agent.js");
const root = path.join(dir, "project");
fs.mkdirSync(root);
configure((c) => {
  c.providers.writer = {
    api: "extension",
    keyless: true,
    models: ["good", "call"],
  };
});
fs.mkdirSync(path.join(home, "providers"), { recursive: true });
fs.writeFileSync(
  path.join(home, "providers", "writer.mjs"),
  String.raw`
export async function* stream({messages,provider,tools}){
 const msg=messages.at(-1).text;
 if(msg.startsWith("Summarize this session")){
    if(tools.length || msg.includes("sensitive") || !msg.includes("completed"))throw Error("Unsafe summary payload");
    if(provider.model==="call") yield {type:"call",name:"write",args:{path:"never.txt",content:"danger"}};
    else yield {type:"text",text:"# Review files\nCheck the diff."};
 } else{
    if(!msg.includes("Check the diff.")) throw Error("Missing user-selected skill");
    yield {type:"text",text:"Reviewed."};
 }
 yield {type:"done"};
}
`,
);
const s = fresh(root);
s.messages.push(
  { role: "user", text: "Review", extra: "sensitive attachment" },
  {
    role: "assistant",
    text: "Read the changes",
    reasoning: "sensitive",
    calls: [{ name: "read", args: { path: "sensitive" } }],
  },
  { role: "tool", name: "read", text: "sensitive output" },
);
persist(s);
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
const signal = new AbortController().signal;
test("learning excludes tool data and attachment bodies and cannot execute requested actions", async () => {
  const draft = await draftSkill(s, "writer/good", signal);
  assert.equal(skills(root).size, 0);
  await assert.rejects(
    draftSkill(s, "writer/call", signal),
    /requested a tool/,
  );
  assert.equal(fs.existsSync(path.join(root, "never.txt")), false);
  const file = saveSkill(root, "review-files", draft.text);
  assert.equal(fs.readFileSync(file, "utf8"), draft.text + "\n");
  const session = fresh(root);
  await run(session, {
    prompt: "/skill review-files Check work",
    model: "writer/good",
  });
  assert.equal(visible(session).messages[0].extra, undefined);
  assert.equal(session.messages.at(-1).text, "Reviewed.");
});
test("personal skills cannot overwrite files, use unsafe names, include terminal controls or shadow a project skill", () => {
  for (const name of [
    "../outside",
    "con",
    "Name",
    "hidden.md",
    "space task",
    "x".repeat(49),
  ])
    assert.throws(() => saveSkill(root, name, "body"));
  assert.throws(
    () => saveSkill(root, "task-a", "Body\u001b[43m"),
    /characters/,
  );
  assert.throws(
    () => saveSkill(root, "task-a", "a".repeat(16001)),
    /characters/,
  );
  saveSkill(root, "task-a", "First version");
  assert.throws(() => saveSkill(root, "task-a", "Replacement"), /exists/);
  const folder = path.join(root, ".agents", "skills", "existing");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "SKILL.md"), "local");
  assert.throws(() => saveSkill(root, "existing", "body"), /exists/);
});
test("CLI can draft, save, inspect and invoke skills in separate processes", () => {
  const cli = (...args) =>
    execFileSync(
      process.execPath,
      ["bin/atlas.js", "-C", root, "-m", "writer/good", ...args],
      { encoding: "utf8" },
    );
  const draft = cli("learn", "-r", s.id);
  assert.match(draft, /Check the diff/);
  fs.writeFileSync(path.join(root, "draft.md"), draft);
  cli("skill", "save", "from-cli", "-f", "draft.md");
  assert.match(cli("skill", "show", "from-cli"), /Check the diff/);
  assert.match(cli("skill", "run", "from-cli", "Check files"), /Reviewed/);
});
