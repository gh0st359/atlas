// Record actual desktop actions on an empty, dedicated X11 test display.
// Requires a UI build, FFmpeg and a display at least 1280×864.
import { _electron } from "playwright-core";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
const screen = process.env.ATLAS_DEMO_DISPLAY;
if (!/^:\d+$/.test(screen ?? "") || screen !== process.env.DISPLAY)
  throw Error(
    "Set ATLAS_DEMO_DISPLAY and DISPLAY to the same dedicated X11 test display.",
  );
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-record-"));
const project = path.join(dir, "fulfillment");
const state = path.join(dir, "profile");
fs.mkdirSync(path.join(project, "src"), { recursive: true });
fs.mkdirSync(state);
fs.writeFileSync(
  path.join(state, "config.json"),
  JSON.stringify({ recent: [project], theme: "dark" }),
);
const intelligence = process.argv[3] === "code";
const file = path.join(project, "src", "packing.cjs");
const original =
  "function cartons(items, capacity = 12) {\n  return Math.floor(items / capacity);\n}\n\nmodule.exports = { cartons };\n";
if (intelligence) {
  fs.writeFileSync(
    path.join(project, "src", "rates.ts"),
    "export function calculateRate(hours: number) {\n  return hours * 42;\n}\n",
  );
  fs.writeFileSync(
    path.join(project, "src", "billing.ts"),
    'import { calculateRate } from "./rates";\n\nexport const subtotal = calculateRate(3);\n',
  );
  fs.writeFileSync(
    path.join(project, "src", "forecast.ts"),
    'import { calculateRate } from "./rates";\n\nexport const estimate = calculateRate(8);\n',
  );
} else {
  fs.writeFileSync(file, original);
  fs.writeFileSync(
    path.join(project, "verify.cjs"),
    [
      'const { cartons }=require("./src/packing.cjs");',
      "for(const [items,expected] of [[0,0],[1,1],[12,1],[13,2],[24,2],[25,3]]){",
      " const actual=cartons(items);",
      " if(actual!==expected){",
      '   console.error("Expected "+expected+" carton for "+items+" item. Got "+actual+".");',
      "   process.exit(1);",
      " }",
      "}",
      'console.log("6 packing checks passed. Partial cartons round up.");',
    ].join("\n"),
  );
}
const app = await _electron.launch({
  executablePath: createRequire(import.meta.url)("electron"),
  args: ["desktop/main.js", "--no-sandbox", "--disable-gpu"],
  env: { ...process.env, ATLAS_HOME: state },
});
let recorder;
try {
  const page = await app.firstWindow();
  page.setDefaultTimeout(25000);
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setBounds({
      x: 0,
      y: 0,
      width: 1280,
      height: 864,
    }),
  );
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Arena").waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Playwright's synthetic pointer is invisible to screen capture.
    const dot = document.createElement("div");
    dot.id = "recording-pointer";
    dot.style.cssText =
      "position:fixed;z-index:999;pointer-events:none;width:17px;height:17px;transform:translate(-50%,-50%);border:2px solid white;border-radius:100%;background:#486fffac;box-shadow:0 1px 6px #0008;left:824px;top:605px;transition:left .48s ease-in-out,top .48s ease-in-out";
    document.body.append(dot);
  });
  const click = async (target) => {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.evaluate(
      ({ x, y }) => {
        const dot = document.querySelector("#recording-pointer");
        dot.style.left = x + "px";
        dot.style.top = y + "px";
      },
      { x, y },
    );
    await delay(510);
    await page.mouse.move(x, y);
    await page.evaluate(() =>
      document
        .querySelector("#recording-pointer")
        .animate(
          [
            { boxShadow: "0 0 0 1px #8baaff" },
            { boxShadow: "0 0 0 17px #8baaff00" },
          ],
          { duration: 400 },
        ),
    );
    await target.click();
    await delay(450);
  };
  recorder = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-n",
      "-f",
      "x11grab",
      "-draw_mouse",
      "0",
      "-video_size",
      "1280x864",
      "-framerate",
      "20",
      "-i",
      screen + "+0,0",
      "-c:v",
      "libx264",
      "-threads",
      "2",
      "-crf",
      "16",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      process.argv[2] || "release/Atlas-demo.mp4",
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const exit = once(recorder, "exit");
  await delay(1700);
  if (intelligence) {
    await click(button("Missions"));
    await delay(700);
    await click(button("Local diagnostics"));
    const goal = page.getByLabel("Mission goal");
    await click(goal);
    await goal.pressSequentially(
      "Trace calculateRate and check the project types",
      { delay: 48 },
    );
    await delay(750);
    await click(button("Start mission"));
    await button("Open report").waitFor();
    await delay(850);
    await click(button("Open report"));
    await page.getByText("Diagnostics", { exact: true }).first().waitFor();
    await delay(2500);
    await click(button("Code intelligence"));
    await click(
      page
        .getByRole("button", { name: /^calculateRate in .*rates.ts$/ })
        .first(),
    );
    const name = page.getByPlaceholder("New symbol name");
    await name.waitFor();
    await delay(1250);
    await click(name);
    await name.pressSequentially("hourlyRate", { delay: 108 });
    await click(button("Preview rename"));
    await button("Apply rename").waitFor();
    await delay(3150);
    await click(button("Apply rename"));
    await page.getByText(/Updated 5 references/).waitFor();
    const contents = () =>
      fs.readFileSync(path.join(project, "src", "forecast.ts"), "utf8");
    assert.match(contents(), /hourlyRate/);
    await click(button("Toggle activity"));
    await delay(1800);
    await click(button("Undo last edit"));
    await page.getByText(/Undid edit to .*ts/).waitFor();
    assert.match(contents(), /calculateRate/);
  } else {
    await click(button("Arena"));
    await delay(500);
    await click(button("Local repair"));
    await delay(800);
    const source = page.getByLabel("JavaScript source");
    await click(source);
    await source.pressSequentially("src/packing.cjs", { delay: 74 });
    const verify = page.getByLabel("Verification command");
    await click(verify);
    await verify.pressSequentially("node verify.cjs", { delay: 67 });
    await click(page.getByRole("checkbox", { name: /I trust/ }));
    await delay(800);
    await click(button("Find repair"));
    await button("Apply patch").waitFor();
    await delay(2200);
    await click(page.getByRole("button", { name: /^Checks/ }));
    await delay(2000);
    await click(page.getByRole("button", { name: /^Changes/ }));
    await delay(750);
    await click(button("Apply patch"));
    await delay(1000);
    await click(button("Confirm apply"));
    await page.getByText(/Applied Local repair/).waitFor();
    assert.equal(
      fs.readFileSync(file, "utf8"),
      original.replace("floor", "ceil"),
    );
    await click(button("Toggle activity"));
    await delay(2000);
    await click(button("Undo last edit"));
    await page.getByText("Undid edit to src/packing.cjs").waitFor();
    assert.equal(fs.readFileSync(file, "utf8"), original);
  }
  await delay(2100);
  recorder.stdin.end("q\n");
  const [code] = await exit;
  assert.equal(code, 0);
} finally {
  if (recorder && recorder.exitCode === null) recorder.kill("SIGINT");
  await app.close();
  fs.rmSync(dir, { force: true, recursive: true });
}
