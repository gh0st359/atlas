import { WebContentsView, session } from "electron";
import { randomUUID } from "node:crypto";
import { address } from "./address.js";
import { webSpec } from "../src/browser.js";

// Remote content never shares storage, privileges, preload code or a renderer
// with the shell. The shell owns the address bar and the view's visible bounds.
export function browser(win, emit) {
  const partition = "atlas-web-" + randomUUID();
  let storage,
    current,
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
    tabs.splice(index, 1);
    if (tab === current) current = tabs[index] || tabs.at(-1);
    win.contentView.removeChildView(tab.view);
    if (!tab.wc.isDestroyed()) tab.wc.close();
    notify();
    if (!tabs.length) storage?.clearData().catch(() => {});
  }
  function create(url) {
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
    const tab = { id: randomUUID(), url: "", title: "", error: "", view, wc };
    tabs.push(tab);
    current = tab;
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (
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
        webSpec({ url: e.url });
      } catch {
        e.preventDefault();
      }
    }
    wc.on("will-frame-navigate", guard);
    wc.on("will-redirect", guard);
    wc.on("before-input-event", (e, key) => {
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
  win.webContents.on("did-start-loading", hide);
  win.webContents.on("render-process-gone", hide);
  win.once("closed", () => {
    disposed = true;
    rect = null;
    for (const { wc } of tabs) if (!wc.isDestroyed()) wc.close();
    tabs.length = 0;
    storage?.clearData().catch(() => {});
  });
  return (op, data) => {
    if (op === "web-bounds") {
      if (!data) return hide();
      const { width, height } = win.getContentBounds();
      const z = win.webContents.getZoomFactor();
      const x = Math.round(data.x * z),
        y = Math.round(data.y * z);
      const w = Math.min(width - x, Math.round(data.width * z)),
        h = Math.min(height - y, Math.round(data.height * z));
      if (!(x >= 0 && y >= 44 && w > 0 && h > 0)) return hide();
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
  };
}
