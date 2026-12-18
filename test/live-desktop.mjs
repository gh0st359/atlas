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
let gotImage = false,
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
            function: { name: "browser", arguments: JSON.stringify(args) },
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
  await request({});
  await remote("history.pushState(null,'','/changed')");
  assert.match(await allow(), /approved tab changed/);
  console.log("Live browser desktop checks passed.");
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
