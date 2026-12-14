import test, { after } from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import assert from "node:assert/strict";
const root = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-pages-")),
);
process.env.ATLAS_HOME = path.join(root, ".atlas");
const { browse, captures, capture, webSpec } =
  await import("../src/browser.js");
let external = 0;
const outside = http.createServer((q, r) => {
  external++;
  r.end("blocked");
});
await new Promise((r) => outside.listen(0, "127.0.0.1", r));
const page = http.createServer((q, r) => {
  r.setHeader("content-type", "text/html");
  r.end(
    `<title>Project brief</title><body style="background:` +
      (q.url === "/blue" ? "#5588ff" : "#fff") +
      `"><label>Name<input></label><button onclick="document.querySelector('h1').textContent='Welcome '+document.querySelector('input').value">Preview</button><h1>Hello</h1><img src="http://127.0.0.1:` +
      outside.address().port +
      `/another"></body>`,
  );
});
await new Promise((r) => page.listen(0, "127.0.0.1", r));
after(() => {
  page.close();
  outside.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
});
test("browser rejects arbitrary script and credentials", () => {
  for (const url of [
    "file:///etc",
    "https://user:pass@example.org",
    "javascript:void(0)",
  ])
    assert.throws(() => webSpec({ url }));
  assert.throws(() =>
    webSpec({
      url: "https://example.com",
      steps: [{ action: "eval", target: "foo" }],
    }),
  );
});
test("sandboxed browser fills, clicks, checks text, blocks another origin and compares pixels", async () => {
  const url = "http://127.0.0.1:" + page.address().port;
  const flow = {
    url,
    device: "phone",
    steps: [
      { action: "fill", target: "Name", value: "Atlas" },
      { action: "click", target: "Preview" },
      { action: "expect", target: "Welcome Atlas" },
    ],
  };
  const first = await browse(root, flow);
  assert.equal(first.width, 390);
  assert.match(first.text, /Welcome Atlas/);
  assert.equal(first.missingAlt, 1);
  assert.equal(external, 0);
  assert.equal(first.blocked.length, 1);
  const other = await browse(root, {
    ...flow,
    url: url + "/blue",
    compare: first.id,
  });
  assert.ok(other.percentage > 50);
  assert.match(capture(root, other.id).diff, /^data:image\/png/);
  capture(root, first.id, true);
  assert.equal(captures(root).length, 1);
});
