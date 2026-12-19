import { WebContentsView, session } from "electron";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { approval, planVisit, drive } from "./live.js";
import { address } from "./address.js";
import { webSpec } from "../src/browser.js";

// Remote content never shares storage, privileges, preload code or a renderer
// with the shell. The shell owns the address bar and the view's visible bounds.
export function browser(win, emit, cancel) {
  const partition = "atlas-web-" + randomUUID();
  let storage,
    current,
    job,
    rect,
    disposed = false;
  const tabs = [];
  function profile() {
    if (storage) return storage;
    storage = session.fromPartition(partition, { cache: false });
    storage.setPermissionRequestHandler((_w, _p, cb) => cb(false));
    storage.setPermissionCheckHandler(() => false);
    storage.setDevicePermissionHandler(() => false);
    storage.on("will-download", (e) => e.preventDefault());
    return storage;
  }
  function place() {
    for (const tab of tabs) {
      const shown = !!rect && tab === current && !!tab.url && !tab.error;
      if (shown) tab.view.setBounds(rect);
      if (tab.view.getVisible() !== shown) tab.view.setVisible(shown);
      tab.wc.setAudioMuted(!shown);
    }
  }
  function notify() {
    if (disposed) return;
    place();
    emit({
      type: "web-state",
      current: current?.id,
      progress: job?.progress,
      tabs: tabs.map(({ id, url, title, error, wc, found }) => ({
        id,
        url,
        title,
        error,
        found,
        busy: wc.isLoadingMainFrame(),
        back: wc.navigationHistory.canGoBack(),
        forward: wc.navigationHistory.canGoForward(),
      })),
    });
  }
  function load(tab, url) {
    tab.url = url;
    tab.error = "";
    tab.title = "";
    tab.found = null;
    tab.wc.loadURL(url).catch((e) => {
      if (
        !disposed &&
        tabs.includes(tab) &&
        tab.url === url &&
        e.code !== "ERR_ABORTED"
      ) {
        tab.error = e.code || "Could not connect";
        notify();
      }
    });
    notify();
  }
  function close(tab) {
    const index = tabs.indexOf(tab);
    if (index < 0) return;
    if (tab === job?.tab) cancel();
    tabs.splice(index, 1);
    if (tab === current) current = tabs[index] || tabs.at(-1);
    win.contentView.removeChildView(tab.view);
    if (!tab.wc.isDestroyed()) tab.wc.close();
    notify();
    if (!tabs.length) storage?.clearData().catch(() => {});
  }
  function create(url) {
    if (job) cancel();
    if (tabs.length >= 10) throw Error("Close a tab before opening another.");
    const view = new WebContentsView({
      webPreferences: {
        session: profile(),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        webviewTag: false,
        allowRunningInsecureContent: false,
        navigateOnDragDrop: false,
        disableDialogs: true,
        spellcheck: false,
        disableHtmlFullscreenWindowResize: true,
      },
    });
    const wc = view.webContents;
    view.setVisible(false);
    win.contentView.addChildView(view);
    const tab = {
      revision: 0,
      id: randomUUID(),
      url: "",
      title: "",
      error: "",
      view,
      wc,
    };
    tabs.push(tab);
    current = tab;
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (
        !job &&
        rect &&
        tab === current &&
        tabs.length < 10 &&
        ["foreground-tab", "background-tab", "new-window"].includes(disposition)
      ) {
        try {
          const next = webSpec({ url }).url;
          setImmediate(() => {
            if (!disposed && rect && tab === current && tabs.length < 10)
              create(next);
          });
        } catch {}
      }
      return { action: "deny" };
    });
    function guard(e) {
      if (
        !e.isMainFrame &&
        /^(about:blank|about:srcdoc|blob:|data:)/.test(e.url)
      )
        return;
      try {
        const { url } = webSpec({ url: e.url });
        if (
          job?.tab === tab &&
          e.isMainFrame &&
          new URL(url).origin !== job.origin
        ) {
          e.preventDefault();
          job.stop.abort(
            Error(
              "The link opens another site. Request approval for that URL separately.",
            ),
          );
        }
      } catch {
        e.preventDefault();
      }
    }
    wc.on("will-frame-navigate", guard);
    wc.on("will-redirect", guard);
    wc.on("before-input-event", (e, key) => {
      if (job?.tab === tab && key.type === "keyDown" && key.key === "Escape") {
        e.preventDefault();
        cancel();
        return;
      }
      if (
        tab !== current ||
        !rect ||
        key.type !== "keyDown" ||
        !(key.control || key.meta) ||
        key.alt
      )
        return;
      const k = key.key.toLowerCase();
      if (["l", "k", "t", "w", "r", "f"].includes(k)) {
        e.preventDefault();
        win.webContents.focus();
        emit({ type: "web-key", key: k });
      }
    });
    const listen = (name, fn) =>
      wc.on(name, (...args) => {
        if (disposed || !tabs.includes(tab)) return;
        fn?.(...args);
        notify();
      });
    wc.on("did-start-navigation", (e) => {
      if (e.isMainFrame) {
        tab.revision++;
        tab.names = null;
      }
    });
    listen("did-start-loading");
    listen("did-stop-loading");
    listen("did-navigate", (_e, url) => {
      tab.url = url;
      tab.error = "";
      tab.title = wc.getTitle().slice(0, 140);
      tab.found = null;
    });
    listen("did-navigate-in-page", (_e, url, main) => {
      if (main) tab.url = url;
    });
    listen("page-title-updated", (_e, title) => {
      tab.title = title.slice(0, 140);
    });
    listen("did-fail-load", (_e, code, reason, url, main) => {
      if (main && code !== -3) {
        tab.url = url;
        tab.error = reason || "Connection failed";
      }
    });
    listen("render-process-gone", () => {
      tab.error = "The page stopped responding.";
    });
    listen("found-in-page", (_e, result) => {
      if (result.requestId === tab.find) tab.found = result;
    });
    wc.once("destroyed", () => {
      if (!disposed) close(tab);
    });
    if (url) load(tab, url);
    else notify();
    return tab;
  }
  async function share(tab, image) {
    if (!rect || tab.error || !tab.url || tab.wc.isLoadingMainFrame())
      throw Error("Wait for the page to finish loading.");
    const url = webSpec({ url: tab.wc.getURL() }).url;
    let result;
    if (image) {
      let shot = await tab.wc.capturePage();
      if (shot.getSize().width > 1440) shot = shot.resize({ width: 1440 });
      if (shot.isEmpty() || shot.toPNG().length > 4194304)
        throw Error("Try capturing a smaller window.");
      result = shot.toDataURL();
    } else {
      const data = await tab.wc.executeJavaScriptInIsolatedWorld(42, [
        {
          code: `(()=>{
        const selection=window.getSelection()?.toString().trim();
        const text=selection||document.body?.innerText.trim()||"";
        return {text:text.slice(0,18000),selection:!!selection,truncated:text.length>18000}
      })()`,
        },
      ]);
      if (!data?.text)
        throw Error("Select some page text or use a screenshot.");
      result = { ...data, url: url.split(/[?#]/)[0] };
    }
    if (
      tab !== current ||
      !rect ||
      tab.wc.getURL() !== url ||
      tab.wc.isLoadingMainFrame()
    )
      throw Error("The page changed. Try again.");
    return result;
  }
  function hide() {
    rect = null;
    place();
  }
  win.on("minimize", () => {
    if (job) cancel();
  });
  win.webContents.on("did-start-loading", hide);
  win.webContents.on("render-process-gone", hide);
  win.once("closed", () => {
    disposed = true;
    rect = null;
    for (const { wc } of tabs) if (!wc.isDestroyed()) wc.close();
    tabs.length = 0;
    storage?.clearData().catch(() => {});
  });
  function dispatch(op, data) {
    if (
      job &&
      [
        "web-go",
        "web-stop",
        "web-back",
        "web-forward",
        "web-switch",
        "web-reload",
        "web-takeover",
      ].includes(op)
    )
      cancel();
    if (op === "web-takeover") return;
    if (op === "web-detach") {
      if (job) cancel();
      return hide();
    }

    if (op === "web-bounds") {
      if (!data) return hide();
      const { width, height } = win.getContentBounds();
      const z = win.webContents.getZoomFactor();
      const x = Math.round(data.x * z),
        y = Math.round(data.y * z);
      const w = Math.min(width - x, Math.round(data.width * z)),
        h = Math.min(height - y, Math.round(data.height * z));
      if (!(x >= 0 && y >= 44 && w > 0 && h > 0)) return hide();
      if (data.id !== current?.id) return;
      rect = { x, y, width: w, height: h };
      place();
      return;
    }
    if (op === "web-start") return current ? notify() : create();
    if (op === "web-new") return create(data ? webSpec({ url: data }).url : "");
    const tab = tabs.find((t) => t.id === data?.id);
    if (!tab) throw Error("This tab was closed.");
    if (op === "web-close") return close(tab);
    if (op === "web-switch") {
      current = tab;
      notify();
      return;
    }
    if (current !== tab) throw Error("Choose the active tab.");
    switch (op) {
      case "web-go":
        return load(tab, address(data.value));
      case "web-back":
        return tab.wc.navigationHistory.goBack();
      case "web-forward":
        return tab.wc.navigationHistory.goForward();
      case "web-reload":
        if (tab.url) return load(tab, webSpec({ url: tab.url }).url);
        return;
      case "web-stop":
        return tab.wc.stop();
      case "web-share":
        return share(tab, false);
      case "web-shot":
        return share(tab, true);
      case "web-find":
        if (!data.value) {
          tab.wc.stopFindInPage("clearSelection");
          tab.found = null;
          tab.find = null;
          notify();
          return;
        }
        tab.find = tab.wc.findInPage(data.value.slice(0, 300), {
          forward: !data.prev,
          findNext: !data.next,
        });
        return;
      default:
        throw Error("Unknown browser action.");
    }
  }

  // A task can continue on the tab it started with, never on a different
  // tab the user happened to switch to while a model was thinking.
  dispatch.forTurn = (signal, still) => {
    let bound = rect && current?.url && !current.error ? current : null;
    return async (args, permit) => {
      signal.throwIfAborted();
      const existing =
        bound &&
        current === bound &&
        rect &&
        !bound.error &&
        !bound.wc.isDestroyed();
      const plan = planVisit(args, existing ? bound.wc.getURL() : null);
      const revision = bound?.revision;
      const review = approval(plan);
      if (!plan.open)
        for (const item of review.items) {
          const label = bound.names?.get(item.target);
          if (label) item.target = label + " (" + item.target + ")";
        }
      await permit(review);
      signal.throwIfAborted();
      if (disposed || job) throw Error("Browser unavailable.");
      if (
        !plan.open &&
        (current !== bound ||
          !rect ||
          bound.revision !== revision ||
          bound.wc.getURL() !== plan.url ||
          bound.wc.isLoadingMainFrame())
      )
        throw Error("The approved tab changed. Review the page again.");
      const tab = plan.open ? create() : bound;
      bound = tab;
      const stop = new AbortController();
      // Bound stalled actions, not the total length of a progressing visit.
      const timer = setTimeout(
        () => stop.abort(Error("Browser action timed out.")),
        60000,
      );
      const deadline = AbortSignal.any([signal, stop.signal]);
      const task = { tab, origin: plan.origin, stop };
      job = task;
      function status(label, index = 0) {
        if (job !== task) return;
        timer.refresh();
        task.progress = { label, index, total: plan.steps.length };
        notify();
      }
      function check() {
        deadline.throwIfAborted();
        if (
          disposed ||
          job !== task ||
          current !== tab ||
          !rect ||
          !tab.view.getVisible() ||
          tab.wc.isDestroyed() ||
          win.isMinimized() ||
          !win.isVisible() ||
          tab.error
        )
          throw Error(
            "Browser control stopped. Keep the approved tab visible.",
          );
        const url = tab.wc.getURL();
        if (url && url !== "about:blank" && new URL(url).origin !== plan.origin)
          throw Error("Browser control stopped at a different site.");
      }
      try {
        if (plan.open) {
          rect = null;
          emit({ type: "web-reveal" });
          load(tab, plan.url);
          status("Opening " + new URL(plan.url).hostname);
          const until = Date.now() + 6000;
          while (!rect && !tab.error && Date.now() < until)
            await sleep(20, undefined, { signal: deadline });
        } else status("Reading page");
        check();
        return await drive(tab, plan, {
          signal: deadline,
          check,
          status,
          still,
        });
      } finally {
        clearTimeout(timer);
        if (
          deadline.aborted &&
          !tab.wc.isDestroyed() &&
          tab.wc.isLoadingMainFrame()
        )
          tab.wc.stop();
        if (job === task) job = null;
        notify();
      }
    };
  };
  return dispatch;
}
