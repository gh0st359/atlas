import { _electron } from "playwright-core";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-gui-"));
const root = path.join(fs.realpathSync(dir), "atlas");
fs.mkdirSync(root);
const state = path.join(root, ".state");
fs.mkdirSync(state);
fs.writeFileSync(
  path.join(state, "config.json"),
  JSON.stringify({ recent: [root] }),
);
let received;
const server = http.createServer(async (req, res) => {
  if (req.method === "GET") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    if (req.url === "/route")
      return res.end("<title>Directions</title><h1>Walk along the river.</h1>");
    return res.end(
      "<title>Travel plan</title><style>body{font:20px system-ui;padding:60px;background:#f5f9ff;color:#2b365d}h1{font-size:64px;letter-spacing:-3px}</style><small>Itinerary · Monday</small><h1>Lisbon</h1><p>09:30 &nbsp; Meet at the station</p><p>12:00 &nbsp; Lunch by the river</p><p>14:15 &nbsp; Visit the design museum</p><a href=/route>Directions</a>",
    );
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  if (body.includes("Read my itinerary")) received = body;
  const done = JSON.parse(body).messages.at(-1).role === "tool";
  const learning = JSON.parse(body)
    .messages.at(-1)
    .content.startsWith("Summarize this session");
  const delta =
    received === body
      ? {
          content:
            "Pack for a morning walk. [See directions](http://127.0.0.1:" +
            server.address().port +
            "/route)",
        }
      : JSON.parse(body).messages.at(-1).content === "Which month?"
        ? { content: "June" }
        : learning
          ? { content: "# Welcome files\nReview the wording first." }
          : done
            ? { content: "Saved **hello.txt**." }
            : {
                tool_calls: [
                  {
                    index: 0,
                    id: "call_1",
                    function: {
                      name: "write",
                      arguments:
                        '{"path":"hello.txt","content":"Welcome to Atlas"}',
                    },
                  },
                ],
              };
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end(
    "data: " +
      JSON.stringify({
        choices: [{ delta, finish_reason: done ? "stop" : "tool_calls" }],
      }) +
      "\n\ndata: [DONE]\n\n",
  );
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const app = await _electron.launch({
  executablePath:
    process.env.ATLAS_EXEC || createRequire(import.meta.url)("electron"),
  args: [
    ...(process.env.ATLAS_EXEC ? [] : ["desktop/main.js"]),
    ...(process.platform === "linux" ? ["--no-sandbox"] : []),
    "--user-data-dir=" + path.join(dir, "electron-profile"),
    "--disable-gpu",
  ],
  env: { ...process.env, ATLAS_HOME: state },
  timeout: 15000,
});
try {
  if (process.env.ATLAS_EXEC) {
    const shipped = await app.evaluate(({ app }) => app.getVersion());
    assert.equal(shipped, JSON.parse(fs.readFileSync("package.json")).version);
  }
  const page = await app.firstWindow({ timeout: 10000 });
  page.setDefaultTimeout(25000);
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (e) => {
    if (e.type() === "error") console.log(e.text());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = async (name) => {
    if (process.env.SHOTS) {
      await page.waitForTimeout(350);
      await page.screenshot({
        path: path.join(process.env.SHOTS, name + ".png"),
      });
    }
  };
  await page.locator("textarea").waitFor();
  await shot("home");
  const firstFile = path.join(dir, "Trip budget.txt"),
    secondFile = path.join(dir, "Packing list.md");
  fs.writeFileSync(firstFile, "Original budget");
  fs.writeFileSync(secondFile, "Towels");
  const chooser = page.waitForEvent("filechooser");
  await button("Attach files").click();
  const picker = await chooser;
  assert.ok(picker.isMultiple());
  await picker.setFiles([firstFile, secondFile]);
  await button("Remove Trip budget.txt").waitFor();
  await button("Remove Packing list.md").click();
  await button("Remove Trip budget.txt").click();
  await page.locator(".chips").waitFor({ state: "hidden" });
  const source = await page.evaluateHandle(() => {
    const input = document.createElement("input");
    input.type = "file";
    document.body.append(input);
    return input;
  });
  await source.asElement().setInputFiles(firstFile);
  await source.evaluate((input) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(input.files[0]);
    document
      .querySelector(".chat")
      .dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer }));
    input.remove();
  });
  await button("Remove Trip budget.txt").waitFor();
  await button("Remove Trip budget.txt").click();
  async function openTool(name) {
    await button("Tools").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name, exact: true })
      .click();
  }
  const terrain = () =>
    page.locator(".terrain").evaluate((el) => el.toDataURL());
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const first = await terrain();
  await page.waitForFunction(
    (start) => document.querySelector(".terrain").toDataURL() !== start,
    first,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(150);
  const still = await terrain();
  await page.waitForTimeout(170);
  assert.ok(still === (await terrain()));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Tools").click();
  await button("Pin Workbench").click();
  await shot("tools");
  await page.keyboard.press("Escape");
  await button("Workbench").waitFor();
  await button("Unpin Workbench").click();
  await openTool("Workbench");
  await page
    .locator(".blankBench")
    .getByRole("button", { name: "New file" })
    .click();
  await page.getByPlaceholder("Filename, e.g. plan.md").fill("brief.md");
  await page.locator(".suggest button.primary").click();
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(
    "# Project brief\n\n## Objectives\n\n- Compare the proposals\n- Review the budget\n- Share a recommendation\n",
  );
  await page
    .locator(".docTools")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page.getByText(/Saved · undo in session/).waitFor();
  await button("Preview").click();
  await page.getByRole("heading", { name: "Project brief" }).waitFor();
  await button("Word").click();
  await button("Export to Word").click();
  await page.getByText(/Exported brief.docx/).waitFor();
  await page
    .locator(".fileRows")
    .getByText("brief.docx", { exact: true })
    .click();
  await page.getByText(/Extracted text/).waitFor();
  await button("Terminal").click();
  await page.getByLabel("Command", { exact: true }).fill("node --version");
  await button("Run").click();
  await page.waitForFunction(() =>
    document.querySelector(".terminal pre")?.textContent.includes("Exit 0"),
  );
  await shot("bench");
  await button("Back to session").click();
  await openTool("Visual workspace");
  await page
    .getByLabel("Page URL")
    .fill("http://127.0.0.1:" + server.address().port + "/brief");
  await button("Capture").click();
  await button("Attach to chat").waitFor();
  await shot("browser");
  await button("Attach to chat").click();
  await page.locator(".screenChip").click();
  await openTool("Intelligence");
  await page
    .getByLabel("Memory text")
    .fill("Use a short executive summary for customer proposals.");
  await page.getByLabel("Memory tags").fill("proposals, clients");
  await button("Save memory").click();
  await page.locator(".factText").waitFor();
  await shot("memory");
  await button("Back to session").click();
  await button("Select model").click();
  await button("Custom endpoint").click();
  await page.getByPlaceholder("my-server").fill("local");
  await page
    .getByPlaceholder("http://localhost:8000/v1")
    .fill("http://127.0.0.1:" + server.address().port);
  await page.getByPlaceholder("Enter model name").fill("atlas-test");
  await button("Use model").click();
  fs.mkdirSync(path.join(root, "examples"));
  fs.writeFileSync(
    path.join(root, "examples/lab.json"),
    JSON.stringify({
      name: "Extract dates",
      cases: [{ id: "month", prompt: "Which month?", exact: "June" }],
    }),
  );
  await openTool("Intelligence");
  await button("Lab").click();
  await button("Run checks").click();
  await page.getByText("1 / 1", { exact: true }).waitFor();
  await shot("lab");
  await button("Back to session").click();
  await page.locator("textarea").fill("Write welcome file");
  await button("Send").click();
  await button("Allow once").waitFor();
  await shot("permit");
  await page.evaluate(() => {
    window.extraReplies = false;
    const observer = new MutationObserver(() => {
      if (document.querySelectorAll("article:not(.partial)").length > 1)
        window.extraReplies = true;
    });
    observer.observe(document.body, { subtree: true, childList: true });
    window.monitor = observer;
  });
  await button("Allow once").click();
  await page.locator("article").waitFor();
  await button("Toggle activity").click();
  await shot("result");
  assert.equal(
    await page.evaluate(() => {
      window.monitor.disconnect();
      return window.extraReplies;
    }),
    false,
  );
  assert.equal(await page.locator("article").count(), 1);
  assert.equal(
    fs.readFileSync(path.join(root, "hello.txt"), "utf8"),
    "Welcome to Atlas",
  );
  await button("Session options").click();
  await button("Create skill").click();
  await page.getByPlaceholder("review-migrations").fill("welcome-files");
  await button("Draft with model").click();
  await button("Save skill").waitFor();
  await page.waitForFunction(() =>
    document.querySelector(".skillText")?.value.includes("Review the wording"),
  );
  await shot("skill");
  assert.ok(
    !fs.existsSync(path.join(state, "skills", "welcome-files", "SKILL.md")),
  );
  await page
    .locator(".skillText")
    .fill("# Welcome files\nAsk before overwriting an existing welcome file.");
  await button("Save skill").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.match(
    fs.readFileSync(
      path.join(state, "skills", "welcome-files", "SKILL.md"),
      "utf8",
    ),
    /Ask before/,
  );
  await page.keyboard.press("Control+k");
  await page.getByText("Use skill · welcome-files").click();
  assert.equal(
    await page.getByLabel("Task", { exact: true }).inputValue(),
    "/skill welcome-files ",
  );
  await page.getByLabel("Task", { exact: true }).fill("");
  await button("Session options").click();
  await button("Timeline").click();
  await page.locator(".turnList button").first().click();
  await button("Restore & branch").waitFor();
  await shot("timeline");
  await button("Restore & branch").click();
  await page.getByText(/Branched before turn 1/).waitFor();
  assert.ok(!fs.existsSync(path.join(root, "hello.txt")));
  await button("Toggle activity").click();
  await button("Undo last edit").click();
  await page.getByText("Undid edit to hello.txt").waitFor();
  assert.ok(fs.existsSync(path.join(root, "hello.txt")));
  await page.keyboard.press("Control+k");
  await page
    .getByPlaceholder("Search commands and conversations…")
    .fill("saved **hello");
  await page.locator(".excerpt").first().click();
  await page.locator("article").waitFor();
  await button("Toggle activity").click();
  await button("Undo last edit").click();
  await page.getByText("Undid edit to hello.txt").waitFor();
  assert.ok(!fs.existsSync(path.join(root, "hello.txt")));
  await page.keyboard.press("Control+n");
  await page.locator("h1").waitFor();
  await page.keyboard.press("Control+,");
  await button("Workspace memory Add notes").click();
  await page.locator(".notes").fill("Run npm test after editing");
  await button("Save notes").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.keyboard.press("Control+,");
  await button("Workspace memory Edit notes").click();
  assert.equal(
    await page.locator(".notes").inputValue(),
    "Run npm test after editing",
  );
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+,");
  await button("dark").click();
  await page.locator(".app.dark").waitFor();
  await page.keyboard.press("Escape");
  await shot("dark");
  const web = page.getByLabel("Search or enter address");
  const visit = async (url) => {
    await web.fill(url);
    await web.press("Enter");
  };
  const liveView = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].contentView.children.some(
        (v) => v.getVisible() && v.webContents?.getURL().startsWith("http:"),
      ),
    );
  await page.keyboard.press("Control+l");
  await page.getByRole("tab", { name: "New tab" }).waitFor();
  await shot("dock");
  await visit("file:///secret");
  await page.locator(".dock .error").waitFor();
  await visit(
    "http://127.0.0.1:" + server.address().port + "/brief?day=monday",
  );
  const trip = page.getByRole("tab", { name: "Travel plan", selected: true });
  await trip.waitFor();
  await page.waitForFunction(
    () => !document.querySelector(".addPage")?.disabled,
  );
  assert.equal(await liveView(), true);
  const remote = async (code) =>
    app.evaluate(
      ({ webContents }, code) =>
        webContents
          .getAllWebContents()
          .find((w) => w.getURL().startsWith("http://127.0.0.1:"))
          .executeJavaScript(code, true),
      code,
    );
  assert.equal(
    await remote(
      "typeof window.atlas + ' ' + typeof require + ' ' + typeof process",
    ),
    "undefined undefined undefined",
  );
  assert.equal(
    await app.evaluate(
      ({ webContents, session }) =>
        webContents
          .getAllWebContents()
          .find((w) => w.getURL().startsWith("http://127.0.0.1:")).session ===
        session.defaultSession,
    ),
    false,
  );
  await button("Find on page").click();
  await page.getByLabel("Find text").fill("Lisbon");
  await page
    .locator(".pageFind small")
    .getByText(/1 \/ 1/)
    .waitFor();
  await button("Close find").click();
  await remote("document.querySelector('a').click()");
  await page.getByRole("tab", { name: "Directions" }).waitFor();
  await button("Back").click();
  await trip.waitFor();
  await button("Forward").click();
  await page.getByRole("tab", { name: "Directions" }).waitFor();
  await button("Back").click();
  await trip.waitFor();
  await button("New tab").click();
  await page.getByRole("tab", { name: "New tab" }).waitFor();
  await page.locator(".chosen button[title='Close tab']").click();
  await trip.waitFor();
  await button("Expand browser").click();
  await button("Show chat").click();
  await button("Hide browser").click();
  assert.equal(await liveView(), false);
  await button("Browser").click();
  await trip.waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  assert.equal(await liveView(), false);
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("Attach page screenshot").click();
  await page.locator(".screenChip").click();
  await remote("getSelection().selectAllChildren(document.querySelector('p'))");
  await button("Add to chat").click();
  const excerpt = page.getByLabel("Web text", { exact: true });
  await excerpt.waitFor();
  assert.match(await excerpt.inputValue(), /Meet at the station/);
  assert.doesNotMatch(await excerpt.inputValue(), /river/);
  assert.equal(await liveView(), false);
  await button("Add to message").click();
  await button("Remove web text").click();
  await remote("getSelection().removeAllRanges()");
  await button("Add to chat").click();
  await excerpt.waitFor();
  assert.match(await excerpt.inputValue(), /river/);
  await excerpt.fill("Meet at the station");
  await button("Add to message").click();
  await page.locator("input[type=file]").setInputFiles(firstFile);
  await button("Remove Trip budget.txt").waitFor();
  fs.writeFileSync(firstFile, "Replacement budget");
  await page.getByLabel("Task", { exact: true }).fill("Read my itinerary");
  await page.mouse.move(0, 0);
  await shot("web-chat");
  if (process.env.SHOTS && process.platform === "linux") {
    const { execFileSync } = await import("node:child_process");
    const { x, y, width, height } = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].getContentBounds(),
    );
    execFileSync("ffmpeg", [
      "-y",
      "-loglevel",
      "error",
      "-f",
      "x11grab",
      "-draw_mouse",
      "0",
      "-video_size",
      width + "x" + height,
      "-i",
      process.env.DISPLAY + "+" + x + "," + y,
      "-frames:v",
      "1",
      path.join(process.env.SHOTS, "native.png"),
    ]);
  }
  assert.equal(received, undefined);
  await button("Send").click();
  await page.locator("article .link").waitFor();
  assert.match(received, /Original budget/);
  assert.match(received, /Meet at the station/);
  assert.doesNotMatch(
    received,
    /Replacement budget|day=monday|Lunch by the river/,
  );
  await page.locator("article .link").click();
  await page.getByRole("tab", { name: "Directions" }).waitFor();
  await page.locator(".chosen button[title='Close tab']").click();
  await trip.waitFor();
  await page.locator(".chosen button[title='Close tab']").click();
  await page.locator(".dock").waitFor({ state: "hidden" });
  await page.keyboard.press("Control+n");
  await openTool("Arena");
  await page
    .getByLabel("Arena task")
    .fill("Write a welcome file in the project root.");
  await page.getByLabel("Verification command").fill("node verify.cjs");
  fs.writeFileSync(
    path.join(root, "verify.cjs"),
    "if(!require('node:fs').existsSync('hello.txt'))process.exit(1)",
  );
  await page.getByRole("checkbox", { name: /I trust/ }).check();
  await shot("arena");
  await button("Run Arena").click();
  await button("Apply patch").waitFor();
  await page.getByText("2 passed", { exact: true }).waitFor();
  assert.equal(fs.existsSync(path.join(root, "hello.txt")), false);
  await shot("patches");
  await button("Apply patch").click();
  await button("Confirm apply").click();
  await page.getByText(/Applied Minimal/).waitFor();
  assert.equal(
    fs.readFileSync(path.join(root, "hello.txt"), "utf8"),
    "Welcome to Atlas",
  );
  await button("Toggle activity").click();
  await button("Undo last edit").click();
  await page.getByText("Undid edit to hello.txt").waitFor();
  assert.equal(fs.existsSync(path.join(root, "hello.txt")), false);
  // Activity hides the sidebar on compact displays.
  await button("Close activity").click();
  await openTool("Arena");
  await page
    .getByLabel("Arena task")
    .fill("Write a welcome file for later verification.");
  await button("Run Arena").click();
  await page.getByText("Verify staged patch", { exact: true }).click();
  await page.getByLabel("Check staged patch").fill("node verify.cjs");
  await page.getByRole("checkbox", { name: /I trust/ }).check();
  await button("Run checks").click();
  await page.getByText("Candidate 2", { exact: true }).waitFor();
  await page.getByText("1 passed", { exact: true }).waitFor();
  await shot("verified");
  assert.equal(fs.existsSync(path.join(root, "hello.txt")), false);
  await button("New run").click();
  await button("Local repair").click();
  fs.writeFileSync(
    path.join(root, "batches.cjs"),
    "module.exports=n=>Math.floor(n/4);",
  );
  fs.writeFileSync(
    path.join(root, "check.cjs"),
    "if(require('./batches.cjs')(5)!==2)process.exit(1)",
  );
  await page.getByLabel("JavaScript source").fill("batches.cjs");
  await page.getByLabel("Verification command").fill("node check.cjs");
  await page.getByRole("checkbox", { name: /I trust/ }).check();
  await shot("local-setup");
  await button("Find repair").click();
  await button("Apply patch").waitFor();
  await page.getByText("3 checks after baseline").waitFor();
  await shot("local-result");
  await button("Apply patch").click();
  await button("Confirm apply").click();
  await page.getByText(/Applied Local repair/).waitFor();
  assert.match(
    fs.readFileSync(path.join(root, "batches.cjs"), "utf8"),
    /Math.ceil/,
  );
  fs.writeFileSync(
    path.join(root, "rates.ts"),
    "export function calculateRate(n: number) { return n * 42; }",
  );
  fs.writeFileSync(
    path.join(root, "billing.ts"),
    'import { calculateRate } from "./rates";\nexport const total = calculateRate(3);',
  );
  await openTool("Code intelligence");
  await button("calculateRate in rates.ts").click();
  await page.getByPlaceholder("New symbol name").fill("hourlyRate");
  await shot("code");
  await button("Preview rename").click();
  await button("Apply rename").waitFor();
  await shot("rename");
  await button("Apply rename").click();
  await page.getByText(/Updated 3 references/).waitFor();
  assert.match(
    fs.readFileSync(path.join(root, "billing.ts"), "utf8"),
    /hourlyRate/,
  );
  await button("Toggle activity").click();
  await button("Undo last edit").click();
  await page.getByText(/Undid edit to .*ts/).waitFor();
  assert.match(
    fs.readFileSync(path.join(root, "billing.ts"), "utf8"),
    /calculateRate/,
  );
  await button("Close activity").click();
  await openTool("Missions");
  await button("Local diagnostics").click();
  await page
    .getByLabel("Mission goal")
    .fill("Trace calculateRate and check workspace types");
  await shot("newmission");
  await button("Start mission").click();
  await button("Open report").waitFor({ timeout: 30000 });
  await page.locator(".missionStage summary").first().click();
  await shot("mission");
  await button("Open report").click();
  await page.getByText("Diagnostics", { exact: true }).first().waitFor();
  await openTool("Missions");
  await button("Local diagnostics").click();
  await page.getByLabel("Mission goal").fill("Later check");
  await button("Schedule").click();
  await page.getByLabel("Start in minutes").fill("60");
  await button("Schedule mission").click();
  await button("Stop").click();
  await button("Resume").waitFor();
  console.log(
    "Desktop motion, navigation, native files, live browsing, page sharing, model setup, approvals, edits and shortcuts passed.",
  );
} finally {
  await app.close();
  server.close();
  fs.rmSync(dir, { force: true, recursive: true });
}

await import("./live-desktop.mjs");
