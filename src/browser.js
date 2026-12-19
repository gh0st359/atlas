import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { home, load, save, hash } from "./store.js";
const viewports = {
  desktop: [1366, 900],
  tablet: [820, 1024],
  phone: [390, 844],
};
const folder = (root) => path.join(home, "captures", hash(root));
function file(root, id) {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw Error("Select a capture from this folder");
  return path.join(folder(root), id);
}
export function captures(root) {
  const dir = folder(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((n) => n.endsWith(".json"))
    .map((n) => load(path.join(dir, n)))
    .sort((a, b) => b.time - a.time);
}
export function capture(root, id, remove = false) {
  const name = file(root, id);
  const data = load(name + ".json");
  if (remove) {
    for (const ext of [".json", ".png", ".diff.png"])
      fs.rmSync(name + ext, { force: true });
    return;
  }
  const png = (ext) =>
    "data:image/png;base64," + fs.readFileSync(name + ext, "base64");
  return {
    ...data,
    image: png(".png"),
    diff: data.compare ? png(".diff.png") : null,
  };
}
export function webSpec({
  url,
  device = "desktop",
  steps = [],
  compare,
  vision = false,
}) {
  const site = new URL(url);
  if (
    !["https:", "http:"].includes(site.protocol) ||
    site.username ||
    site.password ||
    site.href.length > 3000
  )
    throw Error("Use an HTTP or HTTPS page without embedded credentials.");
  if (!Object.hasOwn(viewports, device))
    throw Error("Choose desktop, tablet or phone.");
  if (!Array.isArray(steps)) throw Error("Expected a list of browser actions.");
  const plan = steps.map(({ action, target, value }) => {
    if (
      !["click", "fill", "expect", "press", "scroll"].includes(action) ||
      typeof target !== "string" ||
      !target.trim() ||
      target.length > 500 ||
      target.includes(">>") ||
      (typeof value !== "undefined" &&
        (typeof value !== "string" || value.length > 2000))
    )
      throw Error(
        "Use click, fill, expect, scroll or press with a short target.",
      );
    if (
      action === "press" &&
      !["Enter", "Space", "Escape", "ArrowUp", "ArrowDown", "Tab"].includes(
        value,
      )
    )
      throw Error("Unsupported key.");
    if (action === "fill" && typeof value !== "string")
      throw Error("Enter a value to fill.");
    return { action, target, value };
  });
  return {
    url: site.href,
    device,
    steps: plan,
    compare,
    vision: vision === true,
  };
}
export function browserPath() {
  const paths =
    process.platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ]
      : process.platform === "win32"
        ? [
            process.env.PROGRAMFILES,
            process.env["PROGRAMFILES(X86)"],
            process.env.LOCALAPPDATA,
          ]
            .filter(Boolean)
            .flatMap((p) =>
              [
                "Google/Chrome/Application/chrome.exe",
                "Microsoft/Edge/Application/msedge.exe",
              ].map((s) => path.join(p, s)),
            )
        : [
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
          ];
  return [process.env.ATLAS_BROWSER, ...paths].find(
    (p) => p && path.isAbsolute(p) && fs.existsSync(p),
  );
}
async function difference(previous, bytes) {
  const { PNG } = await import("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");
  const a = PNG.sync.read(previous),
    b = PNG.sync.read(bytes);
  const { width, height } = a;
  if (width !== b.width || height !== b.height)
    throw Error("Choose a baseline with the same viewport.");
  const diff = new PNG({ width, height });
  const pixels = pixelmatch(a.data, b.data, diff.data, width, height, {
    threshold: 0.1,
  });
  return {
    png: PNG.sync.write(diff),
    pixels,
    percentage: +((100 * pixels) / (width * height)).toFixed(3),
  };
}
export async function browse(
  root,
  options,
  signal = new AbortController().signal,
) {
  const { url, device, steps, compare } = webSpec(options);
  const previous = compare
    ? fs.readFileSync(file(root, compare) + ".png")
    : null;
  const [width, height] = viewports[device];
  const { origin } = new URL(url);
  const { chromium } = await import("playwright-core");
  signal.throwIfAborted();
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      chromiumSandbox: true,
      executablePath: browserPath(),
      timeout: 20000,
    });
  } catch (e) {
    throw Error(
      "Cannot start a sandboxed browser. Install Chrome or Edge, or set ATLAS_BROWSER to Chromium. " +
        e.message.split("\n")[0],
    );
  }
  const stalled = new AbortController();
  const timer = setTimeout(
    () => stalled.abort(Error("Browser action timed out.")),
    90000,
  );
  const deadline = AbortSignal.any([signal, stalled.signal]);
  const stop = () => browser.close().catch(() => {});
  deadline.addEventListener("abort", stop, { once: true });
  try {
    deadline.throwIfAborted();
    const ctx = await browser.newContext({
      viewport: { width, height },
      acceptDownloads: false,
      serviceWorkers: "block",
      reducedMotion: "reduce",
      permissions: [],
    });
    ctx.setDefaultTimeout(7000);
    const blocked = new Set(),
      errors = [];
    await ctx.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.origin === origin && /^https?:$/.test(u.protocol)) {
        try {
          const response = await route.fetch({
            maxRedirects: 0,
            timeout: 18000,
          });
          const location = response.headers().location;
          if (!location || new URL(location, u).origin === origin)
            return await route.fulfill({ response });
        } catch {}
      }
      if (blocked.size < 20) blocked.add(u.origin);
      return route.abort("blockedbyclient");
    });
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const page = await ctx.newPage();
    ctx.on("page", (p) => {
      if (p !== page) p.close().catch(() => {});
    });
    page.on("pageerror", (e) => {
      if (errors.length < 8) errors.push(e.message.slice(0, 300));
    });
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 22000,
    });
    if (new URL(page.url()).origin !== origin)
      throw Error("Navigation left the approved origin.");
    if (!response?.ok())
      throw Error(
        "Page failed to load · " + (response?.status() || "no response"),
      );
    const log = [];
    for (const { action, target, value } of steps) {
      deadline.throwIfAborted();
      timer.refresh();
      const element = target.startsWith("css:")
        ? page.locator("css=" + target.slice(4))
        : page.getByText(target, { exact: action !== "expect" });
      const locator =
        action === "fill" && !target.startsWith("css:")
          ? page.getByLabel(target, { exact: true })
          : element;
      if (action === "expect")
        await locator.first().waitFor({ state: "visible" });
      if (action === "click") await locator.click();
      if (action === "scroll") await locator.scrollIntoViewIfNeeded();
      if (action === "press") await locator.press(value);
      if (action === "fill") {
        if (
          await locator.evaluate((e) =>
            e.matches(
              'input[type=password],input[type=file],input[autocomplete*=password],input[autocomplete^="cc-"]',
            ),
          )
        )
          throw Error("Protected fields are excluded.");
        await locator.fill(value);
      }
      if (new URL(page.url()).origin !== origin)
        throw Error("Navigation left the approved origin.");
      log.push({ action, target });
    }
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const result = await page.evaluate(() => ({
      title: document.title.slice(0, 300),
      text: document.body.innerText.slice(0, 10000),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      missingAlt: document.querySelectorAll("img:not([alt])").length,
      controls: [
        ...document.querySelectorAll("button,input,select,textarea,a[href]"),
      ]
        .slice(0, 80)
        .map((e) => ({
          type: e.getAttribute("type") || e.localName,
          label: (
            e.getAttribute("aria-label") ||
            e.labels?.[0]?.innerText ||
            e.innerText ||
            e.getAttribute("placeholder") ||
            ""
          ).slice(0, 130),
        })),
    }));
    const png = await page.screenshot({
      type: "png",
      animations: "disabled",
      mask: [page.locator("input[type=password],input[autocomplete^='cc-']")],
    });
    const id = randomUUID(),
      base = file(root, id);
    const rec = {
      id,
      url: page.url(),
      time: Date.now(),
      device,
      width,
      height,
      steps: log,
      errors,
      blocked: [...blocked],
      ...result,
    };
    let delta;
    if (previous) {
      delta = await difference(previous, png);
      Object.assign(rec, {
        compare,
        changed: delta.pixels,
        percentage: delta.percentage,
      });
    }
    deadline.throwIfAborted();
    fs.mkdirSync(folder(root), { recursive: true, mode: 0o700 });
    fs.writeFileSync(base + ".png", png, { flag: "wx", mode: 0o600 });
    if (delta)
      fs.writeFileSync(base + ".diff.png", delta.png, {
        flag: "wx",
        mode: 0o600,
      });
    save(base + ".json", rec);
    return { ...rec, path: base + ".png" };
  } finally {
    clearTimeout(timer);
    deadline.removeEventListener("abort", stop);
    await browser.close().catch(() => {});
  }
}
