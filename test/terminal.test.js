import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Terminal } from "../bin/tui.js";
import { safe, wrap, frame } from "../bin/screen.js";

function screen(t) {
  const output = new EventEmitter();
  let bytes = "";
  Object.assign(output, { rows: 32, columns: 130, write: (s) => (bytes += s) });
  const input = Object.assign(new EventEmitter(), {
    setRawMode() {},
    resume() {},
    pause() {},
  });
  const ui = new Terminal(
    {
      session: { messages: [], changes: [], id: "hello" },
      root: "/work",
      version: "1",
      model: "local",
      files: [],
      commands: {},
    },
    input,
    output,
  );
  ui.open();
  t.after(() => ui.close());
  return {
    ui,
    show: () => bytes,
    key: (name, str = "", more = {}) => ui.key(str, { name, ...more }),
  };
}
test("screen handles Unicode, terminal controls, panel resize and review scrolling", (t) => {
  const { ui, key } = screen(t);
  assert.deepEqual(wrap("a short answer", 8, true), ["a short", "answer"]);
  assert.deepEqual(wrap("A😊中", 3), ["A😊", "中"]);
  assert.equal(safe("\x1b[2Jplain\u202e"), "plain");
  assert.match(frame(ui, 110, 24).lines.join("\n"), /WORKSPACE/);
  assert.doesNotMatch(frame(ui, 80, 24).lines.join("\n"), /WORKSPACE/);
  ui.insert("a👩‍💻");
  key("backspace");
  assert.equal(ui.input, "a");
  ui.print("one\n".repeat(50));
  key("pageup");
  assert.ok(ui.offset > 0);
  key("end");
  assert.equal(ui.offset, 0);
});
test("pasting never approves a request or exposes a key and abort denies pending actions", async (t) => {
  const { ui, key, show } = screen(t);
  const value = ui.ask("Key", true);
  ui.insert("private-abc123");
  ui.draw();
  key("return");
  assert.equal(await value, "private-abc123");
  assert.ok(!show().includes("private-abc123"));
  assert.equal(ui.history.length, 0);
  const ctl = new AbortController();
  ui.begin(() => {}, ctl);
  const result = ui.approve({ title: "Change", detail: "line\n".repeat(80) });
  key("paste-start");
  key("y", "y", { sequence: "y" });
  key("paste-end");
  key("pagedown");
  assert.ok(ui.approval.start > 0);
  ctl.abort();
  assert.equal(await result, false);
  ui.finish();
  ui.close();
  assert.ok(show().includes("\x1b[?1049l"));
});
test("busy prompt steers, and cancellation stops generation", (t) => {
  const { ui, key } = screen(t),
    ctl = new AbortController();
  let followup;
  ui.begin((s) => (followup = s), ctl);
  ui.insert("prioritize dates");
  key("return");
  assert.equal(followup, "prioritize dates");
  key("escape");
  assert.equal(ctl.signal.aborted, true);
  ui.finish();
});
