// A real Electron tab, loopback site and tool-calling provider. No paid model,
// credentials or external navigation required for this test.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { _electron } from "playwright-core";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-live-"));
const home = path.join(dir, "state"),
  root = path.join(fs.realpathSync(dir), "Travel");
fs.mkdirSync(home);
fs.mkdirSync(root);
let auth,
  gotImage = false,
  pending = [],
  requests = 0,
  results = [],
  browserTool;
const site = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Field Notes · Lisbon</title>
<style>
body{background:#f8f6f0;color:#163a46;margin:0;font:15px system-ui}main{max-width:490px;padding:8%}
small{font-size:11px;letter-spacing:2px;font-weight:600} h1{font:normal 57px Georgia;margin:33px 0 5px;letter-spacing:-3px}
p{line-height:1.6;color:#55747e;margin:6px 0 30px}i{color:#eb5e24;font-size:25px;vertical-align:middle;margin-right:8px}
input,button,select{font:inherit;box-sizing:border-box;width:100%;padding:13px;border-radius:9px;border:1px solid #cfcebf;background:#fffdf8;color:#153d4e;margin:7px 0 21px}
label{font-weight:600;font-size:13px;display:block}input:focus{outline:2px solid #385cf9}button{background:#163a46;color:white;cursor:pointer;border:0}button:hover{background:#205972}
output{display:block;font:italic 22px Georgia;}footer{margin-top:560px}</style>
<main><small><i>✳</i> FIELD NOTES</small><h1>Lisbon</h1><p>Plan an afternoon along the Tagus.</p>
<label for="route">Where would you like to go?</label><input id="route" type="text" placeholder="Choose a destination">
<label for="time">Departure</label><select id="time"><option>Morning</option><option>Afternoon</option><option>Sunset</option></select>
<button id="save">Save itinerary</button><output></output>
<footer><label>Passcode<input id="secret" type="password"></label><a href="/next">More ideas</a></footer></main>
<script>
window.changes=[];window.clicks=0;window.frames=0;window.pressed=0;
function frame(){if(document.querySelector('[data-atlas-pointer]'))window.frames++;requestAnimationFrame(frame)}frame();
route.oninput=()=>window.changes.push(route.value);
route.onkeydown=e=>{if(e.key==='Enter')window.pressed++};
save.onclick=()=>{window.clicks++;document.querySelector('output').textContent='Saved · '+route.value+' at '+document.getElementById('time').value.toLowerCase()};
</script></html>`;
const server = http.createServer(async (req, res) => {
  if (req.method === "GET") {
    if (req.url === "/") requests++;
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(req.url === "/next" ? "<h1>Waterfront</h1>" : site);
    return;
  }
  let body = "";
  for await (const c of req) body += c;
  auth = req.headers.authorization;
  const payload = JSON.parse(body);
  browserTool = payload.tools?.find((t) => t.function?.name === "browser");
  const latest = payload.messages.at(-1);
  if (
    Array.isArray(latest.content) &&
    latest.content.some(
      (e) =>
        e.type === "image_url" &&
        e.image_url.url.startsWith("data:image/png;base64,"),
    )
  )
    gotImage = true;
  const tool = payload.messages.filter((m) => m.role === "tool").at(-1);
  if (tool && payload.messages.at(-1).role !== "user")
    results.push(tool.content);
  const args = pending.shift();
  const delta = args
    ? {
        tool_calls: [
          {
            id: "visit-" + (results.length + 1),
            index: 0,
            function: {
              name: args.tool || "browser",
              arguments: JSON.stringify(args.data || args),
            },
          },
        ],
      }
    : { content: "Test finished." };
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end(
    "data: " +
      JSON.stringify({
        choices: [{ delta, finish_reason: args ? "tool_calls" : "stop" }],
      }) +
      "\n\ndata: [DONE]\n\n",
  );
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = "http://127.0.0.1:" + server.address().port + "/";
fs.writeFileSync(
  path.join(home, "config.json"),
  JSON.stringify({
    recent: [root],
    theme: "dark",
    model: "studio/Local demo",
    providers: {
      studio: {
        api: "chat",
        baseUrl: url + "v1",
        models: ["Local demo"],
        keyless: true,
      },
    },
  }),
);
const app = await _electron.launch({
  executablePath:
    process.env.ATLAS_EXEC || createRequire(import.meta.url)("electron"),
  args: [
    ...(process.env.ATLAS_EXEC ? [] : ["desktop/main.js"]),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []),
    "--user-data-dir=" + path.join(dir, "electron-profile"),
    "--disable-gpu",
  ],
  env: { ...process.env, ATLAS_HOME: home },
});
const page = await app.firstWindow();
page.setDefaultTimeout(20000);
await page.emulateMedia({ reducedMotion: "no-preference" });
const button = (name) => page.getByRole("button", { name, exact: true });
const remote = (expr) =>
  app.evaluate(
    ({ BrowserWindow }, expr) =>
      BrowserWindow.getAllWindows()[0]
        .contentView.children.find((v) => v.getVisible())
        .webContents.executeJavaScript(expr),
    expr,
  );
async function request(args, query = "Check the travel page") {
  pending = [args];
  await page.getByLabel("Task", { exact: true }).fill(query);
  await button("Send").click();
  await button("Allow once").waitFor();
}
async function finish() {
  await button("Send").waitFor();
  return results.at(-1);
}
async function allow() {
  await button("Allow once").click();
  return finish();
}
try {
  await page.locator("textarea").waitFor();
  const destination = "Ferry to Cacilhas";
  const flow = {
    url,
    steps: [
      {
        action: "fill",
        target: "Where would you like to go?",
        value: destination,
      },
      { action: "select", target: "Departure", value: "Sunset" },
      { action: "click", target: "Save itinerary" },
      { action: "expect", target: "Saved · Ferry to Cacilhas" },
    ],
  };
  await request(
    flow,
    "Plan a sunset ferry ride to Cacilhas and save it in Field Notes.",
  );
  assert.equal(requests, 0);
  assert.ok(browserTool?.function.parameters.properties.steps);
  await button("Allow once").click();
  const first = await finish();

  assert.match(first, /Saved · Ferry to Cacilhas at sunset/);
  const state = await remote(
    "({changes,frames,clicks,pointer:!!document.querySelector('[data-atlas-pointer]'),bridge:typeof window.atlas,driver:typeof window.atlasDriver})",
  );
  console.log(
    "Browser input events",
    state.changes.length,
    "pointer frames",
    state.frames,
  );
  assert.ok(state.frames >= 3);
  assert.equal(state.changes.at(-1), destination);
  assert.ok(state.changes.length > 4);
  assert.equal(state.clicks, 1);
  assert.equal(state.pointer, false);
  assert.equal(state.bridge, "undefined");
  assert.equal(state.driver, "undefined");
  assert.equal(await page.locator(".conversation article").count(), 1);
  const summary = JSON.parse(first.split("\n").at(-1));
  const ref = summary.controls.find(
    (e) => e.name === "Where would you like to go?",
  ).ref;
  await button("Use tab").click();
  assert.match(
    await page.getByLabel("Task", { exact: true }).inputValue(),
    /current browser tab/,
  );
  await request({
    steps: [
      { action: "type", target: ref, value: " 🚤" },
      { action: "press", target: ref, value: "Enter" },
    ],
  });
  assert.match(await allow(), /"completed":2/);
  assert.equal(await remote("route.value"), destination + " 🚤");
  assert.equal(await remote("pressed"), 1);
  assert.equal(requests, 1);
  await request({ steps: [{ action: "click", target: "Save itinerary" }] });
  await button("Deny").click();
  assert.match(await finish(), /Denied/);
  assert.equal(await remote("clicks"), 1);
  await request({
    steps: [{ action: "fill", target: "Passcode", value: "blocked" }],
  });
  assert.match(await allow(), /Protected fields/);
  assert.equal(await remote("secret.value"), "");
  await request({
    steps: [
      { action: "fill", target: ref, value: "a".repeat(150) },
      { action: "click", target: "Save itinerary" },
    ],
  });
  await button("Allow once").click();
  await button("Take over").waitFor();
  for (
    let i = 0;
    i < 120 && !(await remote("route.value.startsWith('aaa')"));
    i++
  )
    await wait(20);
  await button("Take over").click();
  await finish();
  await wait(120);
  const stopped = await remote("route.value");
  assert.ok(stopped.startsWith("aaa") && stopped.length < 150);
  await wait(160);
  assert.equal(await remote("route.value"), stopped);
  assert.equal(await remote("clicks"), 1);
  assert.equal(
    await remote("!!document.querySelector('[data-atlas-pointer]')"),
    false,
  );
  await request({ vision: true });
  assert.match(await allow(), /protected fields/);
  assert.equal(gotImage, false);
  await remote(
    `document.querySelector("footer").insertAdjacentHTML("beforeend",'<a href="http://localhost:'+location.port+'/other">Outside</a>')`,
  );
  await request({ steps: [{ action: "click", target: "Outside" }] });
  assert.match(await allow(), /another site|different site/);
  assert.equal(await remote("location.href"), url);
  await request({
    steps: [
      { action: "click", target: "More ideas" },
      { action: "expect", target: "Waterfront" },
    ],
  });
  assert.match(await allow(), /Waterfront/);
  await request({ vision: true });
  await allow();
  assert.equal(gotImage, true);
  await remote(`
    document.body.insertAdjacentHTML("beforeend",'<div id="fixture"><label><input type="checkbox" id="box">Reminder</label><label><input type="radio" id="radio">Sunrise</label><button id="toggle" role="switch" aria-checked="false">Alerts</button><div id="component"></div><div id="pane" style="height:68px;overflow:auto"><div style="height:195px"></div><button id="details">Details</button></div></div>');
    window.toggles=0; window.doubles=0; window.keys=[];
    box.onchange=()=>window.toggles++;
    toggle.onclick=()=>toggle.setAttribute('aria-checked',toggle.getAttribute('aria-checked')==='false'?'true':'false');
    details.ondblclick=()=>window.doubles++;
    const inner=component.attachShadow({mode:"open"});
    inner.innerHTML='<label for="q">Trip name</label><input id="q"><input type="password" aria-label="Secret code">';
    inner.querySelector('#q').onkeydown=e=>window.keys.push(e.key);
    void 0;
  `);
  await request({
    steps: [
      { action: "check", target: "Reminder" },
      { action: "check", target: "Reminder" },
      { action: "uncheck", target: "Reminder" },
      { action: "check", target: "Sunrise" },
      { action: "check", target: "Alerts" },
      { action: "fill", target: "Trip name", value: "Ocean 🌊" },
      { action: "press", target: "Trip name", value: "Home" },
      { action: "press", target: "Trip name", value: "ArrowRight" },
      { action: "doubleClick", target: "Details" },
    ],
  });
  const advanced = await allow();
  assert.match(advanced, /"completed":9/);
  const fields = JSON.parse(advanced.split("\n").at(-1)).controls;
  assert.equal(fields.find((c) => c.name === "Alerts").checked, true);
  assert.equal(fields.find((c) => c.name === "Sunrise").checked, true);
  assert.equal(fields.find((c) => c.name === "Reminder").checked, false);
  assert.equal(
    fields.some((c) => c.name === "Secret code"),
    false,
  );
  assert.deepEqual(
    await remote(
      "({toggles,doubles,keys,text:component.shadowRoot.querySelector('#q').value,scrolled:pane.scrollTop>0})",
    ),
    {
      toggles: 2,
      doubles: 1,
      keys: ["Home", "ArrowRight"],
      text: "Ocean 🌊",
      scrolled: true,
    },
  );
  await request({ vision: true });
  assert.match(await allow(), /protected fields/);
  await request({
    steps: [{ action: "fill", target: "Secret code", value: "no" }],
  });
  assert.match(await allow(), /Protected fields/);
  await remote(
    `details.onclick=()=>{details.outerHTML='<button onclick="window.doubles++">Details</button>'};void 0`,
  );
  await request({ steps: [{ action: "doubleClick", target: "Details" }] });
  assert.match(await allow(), /target changed/);
  assert.equal(await remote("doubles"), 1);
  await remote(`fixture.remove();
    document.body.insertAdjacentHTML("beforeend",'<div id="archive">'+Array.from({length:100},(_,i)=>'<p>'+('notes '.repeat(20))+'<button>Record '+i+'</button></p>').join('')+'</div>');void 0;`);
  await request({
    steps: [
      { action: "scroll", target: "down" },
      { action: "scroll", target: "Record 99" },
    ],
  });
  const bottom = JSON.parse((await allow()).split("\n").at(-1));
  assert.equal(bottom.scroll.above, true);
  assert.ok(bottom.text.includes("Record 99"));
  assert.ok(bottom.controls.some((c) => c.name === "Record 99"));
  await remote("archive.remove()");
  console.log(
    "Stateful controls, web components, nested scrolling and double-click guards passed.",
  );
  await request({});
  await remote("history.pushState(null,'','/changed')");
  assert.match(await allow(), /approved tab changed/);
  console.log("Live browser desktop checks passed.");
  assert.equal(await page.getByTitle("Edit in Workbench").count(), 0);
  await page
    .locator("article .responseTools")
    .first()
    .getByTitle("Copy response")
    .waitFor();
  const permissions = button("Permissions · Default");
  const elevated = button("Permissions · Full access");
  const enable = async () => {
    await permissions.click();
    await page
      .locator(".permissions button")
      .filter({ hasText: "Full access" })
      .click();
    await button("Enable for this chat").click();
    await elevated.waitFor();
  };
  await button("Agent").click();
  assert.equal(
    await page
      .locator(".modes")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await page.locator(".modes button").filter({ hasText: "Chat" }).click();
  assert.equal(await page.locator(".access").count(), 0);
  await button("Chat").click();
  await page.locator(".modes button").filter({ hasText: "Agent" }).click();
  await enable();
  pending = [
    { tool: "write", data: { path: "permission.txt", content: "trusted" } },
    { tool: "shell", data: { command: "echo permission-check" } },
    { steps: [{ action: "expect", target: "Waterfront" }] },
  ];
  await page
    .getByLabel("Task", { exact: true })
    .fill("Write a test file, run echo and check this page");
  await button("Send").click();
  assert.match(await finish(), /Waterfront/);
  assert.equal(
    fs.readFileSync(path.join(root, "permission.txt"), "utf8"),
    "trusted",
  );
  assert.match(results.at(-2), /Exit 0[\s\S]*permission-check/);
  await elevated.click();
  await page
    .locator(".permissions button")
    .filter({ hasText: "Default" })
    .click();
  await request({});
  await button("Deny").click();
  await finish();
  await enable();
  await button("Agent").click();
  await page.locator(".modes button").filter({ hasText: "Plan" }).click();
  assert.equal(await page.locator(".access").count(), 0);
  await button("Plan").click();
  await page.locator(".modes button").filter({ hasText: "Agent" }).click();
  await permissions.waitFor();
  await enable();
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+n" : "Control+n",
  );
  await permissions.waitFor();
  console.log(
    "Response controls, Agent-only permissions, full access and reset passed.",
  );
  await page.locator(".controls .model").click();
  await page
    .getByLabel("API key", { exact: true })
    .fill("synthetic-window-key");
  await page
    .getByLabel("Key storage")
    .selectOption({ label: "This session only" });
  await button("Use model").click();
  await request({});
  await button("Deny").click();
  await finish();
  assert.equal(auth, "Bearer synthetic-window-key");
  assert.ok(
    !fs
      .readFileSync(path.join(home, "config.json"), "utf8")
      .includes("synthetic-window-key"),
  );
  await page.locator(".controls .model").click();
  await button("Forget temporary key").click();
  await button("Forget temporary key").waitFor({ state: "hidden" });
  await button("Use model").click();
  await request({});
  await button("Deny").click();
  await finish();
  assert.equal(auth, undefined);
  console.log("Temporary key added, used and removed without saving.");
  // Narrow windows hide the sidebar while the native browser is docked.
  await button("Hide browser").click();
  await page.locator(".recent").waitFor();
  const task = page.getByLabel("Task", { exact: true });
  const prompt =
    "Hi Atlas! Could you please help me compare trains to Porto?\nInclude  prices.";
  await page.keyboard.press(
    process.platform === "darwin" ? "Meta+n" : "Control+n",
  );
  await task.fill(prompt);
  await button("Send").click();
  await finish();
  await button("Compare trains to Porto").waitFor();
  await button("Copy prompt").click();
  await page.locator(".promptTools").getByTitle("Copied").waitFor();
  assert.equal(
    await app.evaluate(({ clipboard }) =>
      clipboard.readText().replaceAll("\r\n", "\n"),
    ),
    prompt,
  );
  await task.fill("Keep this draft");
  const old = page.locator(".sessionRow:not(.current) .trigger").first();
  await old.click();
  const menu = page.getByRole("menu");
  await menu.getByText("Rename").waitFor();
  await page.keyboard.press("Escape");
  assert.ok(await old.evaluate((el) => document.activeElement === el));
  await old.click();
  await menu.getByText("Rename").click();
  const title = page.getByLabel("Session title");
  await title.fill("   ");
  assert.ok(await button("Save").isDisabled());
  await title.fill(" Lisbon ferry ");
  await button("Save").click();
  await button("Lisbon ferry").waitFor();
  assert.equal(await task.inputValue(), "Keep this draft");
  await button("Options for Lisbon ferry").click();
  await menu.getByText("Delete").click();
  await button("Cancel").click();
  await button("Options for Lisbon ferry").click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await button("Delete permanently").click();
  await button("Lisbon ferry").waitFor({ state: "detached" });
  assert.equal(await task.inputValue(), "Keep this draft");
  assert.equal(await page.locator(".question").textContent(), prompt);
  await button("Session options").click();
  await page.locator(".popup.session").getByText("Rename").click();
  await title.fill("Porto fares");
  await button("Save").click();
  await button("Porto fares").waitFor();
  await button("Send").click();
  await finish();
  await button("Options for Porto fares").click();
  await menu.getByText("Delete").click();
  await button("Delete permanently").click();
  await button("Porto fares").waitFor({ state: "detached" });
  assert.equal(await page.locator(".question").count(), 0);
  console.log("Prompt copy, titles, history menus and draft isolation passed.");
} catch (e) {
  console.error(
    "last response",
    results.at(-1)?.slice(0, 360),
    (await page.locator("body").innerText()).slice(-850),
  );
  throw e;
} finally {
  await app.close();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
