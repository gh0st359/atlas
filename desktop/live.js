import { setTimeout as wait } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { webSpec } from "../src/browser.js";
import { installPageDriver } from "./live-page.js";

const labels = {
  click: "Click",
  hover: "Hover over",
  fill: "Fill",
  type: "Type in",
  press: "Press",
  scroll: "Scroll",
  expect: "Check",
  select: "Select in",
};
export function planVisit(
  { url, search, steps = [], vision = false },
  currentURL,
) {
  if (url !== undefined && search !== undefined)
    throw Error("Choose a URL or a search, not both.");
  if (search !== undefined) {
    if (typeof search !== "string" || !search.trim() || search.length > 500)
      throw Error("Enter a short search term.");
    url = "https://duckduckgo.com/?q=" + encodeURIComponent(search.trim());
  }
  if (url === undefined && !currentURL)
    throw Error("No visible tab. Open an HTTP(S) URL or supply search.");
  const site = webSpec({ url: url === undefined ? currentURL : url }).url;
  if (!Array.isArray(steps) || steps.length > 20)
    throw Error("Use at most 20 browser actions.");
  const actions = steps.map(({ action, target, value }) => {
    if (
      !Object.hasOwn(labels, action) ||
      typeof target !== "string" ||
      !target.trim() ||
      target.length > 500
    )
      throw Error("Choose a supported action and a short target.");
    if (["fill", "type", "select", "press"].includes(action)) {
      if (typeof value !== "string" || value.length > 2000)
        throw Error("Supply a value of at most 2,000 characters.");
      if (
        action === "press" &&
        !["Enter", "Tab", "Space", "ArrowUp", "ArrowDown"].includes(value)
      )
        throw Error("Unsupported key.");
    } else if (value !== undefined)
      throw Error("This action takes only a target.");
    return { action, target: target.trim(), value };
  });
  return {
    url: site,
    origin: new URL(site).origin,
    open: url !== undefined,
    steps: actions,
    vision: vision === true,
  };
}
export function approval(plan) {
  const { steps, open, url, vision } = plan;
  const items = steps.map(({ action, target, value }) => ({
    label: action === "press" ? "Press " + value + " on" : labels[action],
    target,
    value: action === "press" ? undefined : value,
  }));
  return {
    kind: "live-browser",
    title: open
      ? "Open a tab with Atlas?"
      : steps.length
        ? "Let Atlas use this tab?"
        : "Let Atlas read this tab?",
    site: url,
    items,
    vision,
    detail:
      "Your model receives page text and control labels" +
      (vision ? " plus a screenshot" : "") +
      ". " +
      (steps.length
        ? "These actions can send data or change your account. "
        : "") +
      "Only this request is allowed.",
  };
}
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function chunks(value, still) {
  if (!value) return [""];
  const chars = [...segmenter.segment(value)].map((s) => s.segment);
  const count = still ? chars.length : Math.ceil(chars.length / 76);
  const parts = [];
  for (let i = 0; i < chars.length; i += count)
    parts.push(chars.slice(i, i + count).join(""));
  return parts;
}

const driverInit =
  "globalThis.atlasDriver ??= (" + installPageDriver.toString() + ")();";
export async function drive(tab, plan, { signal, check, status, still }) {
  const wc = tab.wc,
    id = randomUUID();
  const pause = (ms) => wait(ms, undefined, { signal });
  // A navigation replaces the isolated world. Reinstall only at an action
  // boundary, never in the middle of typing or between aiming and pressing.
  async function call(op, step, chunk) {
    const arg = JSON.stringify({ id, op, step, chunk, still });
    const code = "globalThis.atlasDriver?.(" + arg + ")";
    if (op === "clear")
      return wc.executeJavaScriptInIsolatedWorld(109, [{ code }]);
    // Isolated world exceptions are otherwise collapsed by some Electron
    // versions to a generic "Script failed to execute" error.
    const res = await wc.executeJavaScriptInIsolatedWorld(109, [
      {
        code: `(async()=>{try{
      ${op === "begin" ? driverInit : ""}
      if(!globalThis.atlasDriver)return {error:"The document changed during the action."};
      return {data:await globalThis.atlasDriver(${arg})};
    }catch(e){return {error:String(e.message).slice(0,300)}}})()`,
      },
    ]);
    if (!res || res.error)
      throw Error(res?.error || "The browser didn't return a result.");
    return res.data;
  }
  async function ready() {
    while (true) {
      check();
      if (
        wc.getURL() &&
        wc.getURL() !== "about:blank" &&
        !wc.isLoadingMainFrame()
      )
        break;
      await pause(35);
    }
    if (new URL(wc.getURL()).origin !== plan.origin)
      throw Error("The site changed. Approve the new origin separately.");
    await call("begin");
    check();
  }
  async function perform() {
    await ready();
    let completed = 0;
    for (const step of plan.steps) {
      const { action, target, value } = step;
      status(
        labels[action] + " " + (tab.names?.get(target) || target),
        completed + 1,
      );
      const deadline = Date.now() + 6000;
      let p;
      do {
        check();
        p = await call("move", step);
        if (p) break;
        if (Date.now() > deadline)
          throw Error(
            "Target not found. Inspect the current page and use a visible control.",
          );
        await pause(80);
      } while (true);
      check();
      if (p.scrolled) {
        await pause(still ? 25 : 480);
      } else if (action !== "expect" && action !== "scroll") {
        wc.sendInputEvent({ type: "mouseMove", x: p.x, y: p.y });
        await pause(still ? 16 : 46);
        check();
        const coords = await call("prepare", step);
        check();
        if (!coords) throw Error("The document changed before input.");
        if (action === "click") {
          const event = { ...coords, button: "left", clickCount: 1 };
          wc.sendInputEvent({ ...event, type: "mouseDown" });
          wc.sendInputEvent({ ...event, type: "mouseUp" });
        } else if (action === "press") {
          const keyCode = value;
          wc.sendInputEvent({ type: "keyDown", keyCode });
          if (value === "Enter" || value === "Space")
            wc.sendInputEvent({
              type: "char",
              keyCode: value === "Enter" ? "\r" : " ",
            });
          wc.sendInputEvent({ type: "keyUp", keyCode });
        } else if (action === "fill" || action === "type") {
          const parts = chunks(value, still);
          for (const [i, part] of parts.entries()) {
            if (i) await pause(21);
            check();
            await call("insert", undefined, part);
          }
        }
      }
      completed++;
      await pause(still ? 25 : action === "hover" ? 160 : 85);
      await ready();
    }
    status(plan.vision ? "Capturing page" : "Reading page", completed);
    if (plan.steps.length && !still) await pause(145);
    check();
    const before = wc.getURL(),
      revision = tab.revision;
    const result = await call("read");
    if (!result) throw Error("The page changed while reading.");
    let screen;
    if (plan.vision) {
      if ((await call("private")) !== false)
        throw Error("Screenshots of pages with protected fields are excluded.");
      await call("clear");
      check();
      let shot = await wc.capturePage();
      if (shot.getSize().width > 1440) shot = shot.resize({ width: 1440 });
      const bytes = shot.toPNG();
      if (shot.isEmpty() || bytes.length > 3750000)
        throw Error("Try a smaller browser pane.");
      screen = { mime: "image/png", data: bytes.toString("base64") };
    }
    check();
    if (
      tab.revision !== revision ||
      wc.getURL() !== before ||
      wc.isLoadingMainFrame()
    )
      throw Error("Page changed during browser observation.");
    tab.names = new Map(
      result.controls.map(({ ref, name, role }) => [ref, name || role]),
    );
    return {
      summary: { url: before.split(/[?#]/)[0], completed, ...result },
      screen,
    };
  }
  let stop;
  const interrupted = new Promise((_, reject) => {
    stop = () => reject(signal.reason);
    signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([perform(), interrupted]);
  } finally {
    signal.removeEventListener("abort", stop);
    if (!wc.isDestroyed()) call("clear").catch(() => {});
  }
}
