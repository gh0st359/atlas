// This function runs in a separate Chromium world. Only fixed operations and
// data cross that boundary. The site has no reference to the shell or IPC.
export function installPageDriver() {
  const interactive =
    "a[href],button,summary,input:not([type=hidden]),textarea,select,[contenteditable=true],[role=button],[role=link],[role=tab],[role=option],[role=checkbox],[role=menuitem],[role=textbox],[role=combobox],[role=switch]";
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const name = (e) =>
    clean(
      e.getAttribute("aria-label") ||
        e
          .getAttribute("aria-labelledby")
          ?.split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText)
          .join(" ") ||
        e.labels?.[0]?.innerText ||
        e.placeholder ||
        e.title ||
        (e.matches('input[type="submit"],input[type="button"]')
          ? e.value
          : "") ||
        (!e.matches("input,textarea,select") &&
          !e.isContentEditable &&
          e.innerText) ||
        e.querySelector("img")?.alt ||
        e.name ||
        "",
    ).slice(0, 180);
  function sensitive(e) {
    if (
      e.closest(
        'input[type="file"],input[type="password"],[autocomplete*="password" i],[autocomplete*="cc-" i],[autocomplete*="one-time-code" i],[autocomplete*="webauthn" i]',
      )
    )
      return true;
    if (!e.matches("input,textarea,select,[contenteditable],[role=textbox]"))
      return false;
    return /password|passcode|card.?number|card.?verification|credit.?card|\bcvv\b|\bcvc\b|one.?time.?code|\botp\b|api.?key|secret.?key/i.test(
      [e.id, e.name, e.placeholder, name(e), e.autocomplete].join(" "),
    );
  }
  const visible = (e) =>
    e.isConnected &&
    !e.closest("[inert],[aria-hidden=true]") &&
    e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !!e.getClientRects().length;
  const controls = () =>
    Array.from(document.querySelectorAll(interactive)).filter(visible);
  const page = crypto
    .getRandomValues(new Uint32Array(1))[0]
    .toString(36)
    .slice(0, 5);
  const ids = new WeakMap();
  let serial = 0,
    cursor,
    tip,
    label,
    ring,
    runId,
    focus,
    x = 0,
    y = 0;
  function ref(e) {
    if (!ids.has(e)) ids.set(e, "@" + page + "-" + ++serial);
    return ids.get(e);
  }
  function link(e) {
    if (!e.matches("a[href]")) return;
    try {
      const dest = new URL(e.href);
      if (
        ["https:", "http:"].includes(dest.protocol) &&
        !dest.username &&
        !dest.password &&
        dest.pathname.length < 400
      )
        return dest.origin + dest.pathname;
    } catch {}
  }
  function describe() {
    const result = {
      title: document.title.slice(0, 220),
      text: (document.body?.innerText || "").trim().slice(0, 9000),
      controls: controls()
        .filter((e) => !sensitive(e))
        .slice(0, 75)
        .map((e) => ({
          ref: ref(e),
          role:
            e.getAttribute("role")?.slice(0, 64) ||
            (e.localName === "input" ? e.type : e.localName),
          name: name(e),
          link: link(e),
          disabled: e.matches(":disabled,[aria-disabled=true]") || undefined,
          checked: e.matches("input[type=checkbox],input[type=radio]")
            ? e.checked
            : undefined,
          options:
            e.localName === "select"
              ? Array.from(e.options)
                  .slice(0, 25)
                  .map((o) => o.label.slice(0, 72))
              : undefined,
        })),
    };
    // Keep whole controls within the tool output budget. Long option lists
    // and escaped text can otherwise leave the model with broken JSON.
    let remaining = 20000 - JSON.stringify({ ...result, controls: [] }).length;
    if (remaining < 3000) {
      result.text = result.text.slice(0, 2000);
      remaining = 20000 - JSON.stringify({ ...result, controls: [] }).length;
      result.truncated = true;
    }
    result.controls = result.controls.filter((control) => {
      const cost = JSON.stringify(control).length + 1;
      if (cost > remaining) {
        result.truncated = true;
        return false;
      }
      remaining -= cost;
      return true;
    });
    return result;
  }
  function locate({ target, action }) {
    if (target.startsWith("css:"))
      return Array.from(document.querySelectorAll(target.slice(4))).filter(
        visible,
      );
    const items = controls();
    if (target.startsWith("@"))
      return items.filter((e) => ids.get(e) === target);
    const query = clean(target).toLowerCase();
    let matches = items.filter((e) => name(e).toLowerCase() === query);
    if (["fill", "type", "select"].includes(action))
      matches = matches.filter(
        (e) => e.matches("input,textarea,select") || e.isContentEditable,
      );
    if (matches.length) return matches;
    if (action === "fill" || action === "type" || action === "select")
      return [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const found = new Set();
    while (walker.nextNode()) {
      const node = walker.currentNode,
        el = node.parentElement;
      if (
        !el ||
        !clean(node.textContent).toLowerCase().includes(query) ||
        !visible(el)
      )
        continue;
      if (
        action === "expect" ||
        action === "scroll" ||
        clean(el.innerText).toLowerCase() === query
      )
        found.add(el.closest(interactive) || el);
      if (found.size > 1) break;
    }
    return [...found];
  }
  function check(e) {
    if (!e || !visible(e))
      throw Error("The target changed. Inspect the page again.");
    if (
      sensitive(e) ||
      (e.closest("label")?.control && sensitive(e.closest("label").control))
    )
      throw Error("Protected fields require manual input.");
    if (e.matches(":disabled,[aria-disabled=true]"))
      throw Error("The control is disabled.");
  }
  function show() {
    if (cursor?.isConnected) return;
    cursor = document.createElement("div");
    cursor.setAttribute("aria-hidden", "true");
    cursor.setAttribute("data-atlas-pointer", "");
    cursor.style.cssText =
      "all:initial!important;pointer-events:none!important;position:fixed!important;left:0!important;top:0!important;width:0!important;height:0!important;z-index:2147483647!important;contain:layout style!important";
    const shadow = cursor.attachShadow({ mode: "closed" });
    function part(css, parent = shadow) {
      const el = document.createElement("div");
      el.style.cssText =
        "position:absolute;pointer-events:none;box-sizing:border-box;" + css;
      parent.append(el);
      return el;
    }
    ring = part(
      "border:2px solid #6687ff;box-shadow:0 0 0 1px #fff9,0 0 0 5px #5275ff24;border-radius:8px;opacity:0",
    );
    tip = part(
      "width:24px;height:30px;will-change:transform;filter:drop-shadow(0 2px 3px #0005);transform-origin:top left",
    );
    const arrow = "clip-path:polygon(0 0,96% 55%,55% 63%,39% 100%);";
    part(arrow + "inset:0;background:white", tip);
    part(arrow + "inset:4px 5px 6px 3px;background:#365eff", tip);
    label = part(
      "padding:4px 9px 5px;border-radius:6px 10px 10px;background:#365eff;color:white;font:600 12px/15px system-ui,sans-serif;letter-spacing:-.3px",
      tip,
    );
    label.textContent = "Atlas";
    document.documentElement.appendChild(cursor);
    if (!x && !y) {
      x = innerWidth * 0.66;
      y = innerHeight * 0.46;
    }
  }
  function position(px, py) {
    x = px;
    y = py;
    tip.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    label.style.left = (x > innerWidth - 79 ? -55 : 19) + "px";
    label.style.top = (y > innerHeight - 52 ? -30 : 23) + "px";
  }
  function clear() {
    runId = null;
    focus = null;
    cursor?.remove();
  }
  function point(e) {
    check(e);
    const b = e.getBoundingClientRect();
    const x = Math.floor(
      (Math.max(0, b.left) + Math.min(innerWidth, b.right)) / 2,
    );
    const y = Math.floor(
      (Math.max(0, b.top) + Math.min(innerHeight, b.bottom)) / 2,
    );
    const hit = document.elementFromPoint(x, y);
    if (
      !hit ||
      !e.contains(hit) ||
      (hit.closest(interactive) && !hit.closest(interactive).contains(e))
    )
      throw Error("The target is covered. Inspect the page again.");
    return { x, y, b };
  }
  async function move(e, still, id) {
    show();
    ring.style.opacity = "0";
    const rect = e.getBoundingClientRect();
    if (
      rect.top < 0 ||
      rect.bottom > innerHeight ||
      rect.left < 0 ||
      rect.right > innerWidth
    ) {
      const animated =
        !still && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      e.scrollIntoView({
        behavior: animated ? "smooth" : "instant",
        block: "center",
        inline: "nearest",
      });
      // Wait only while the target is still moving, including nested scrollers.
      let prev = rect,
        stable = 0;
      const deadline = performance.now() + 1100;
      do {
        await new Promise(requestAnimationFrame);
        if (runId !== id) throw Error("Stopped");
        const next = e.getBoundingClientRect();
        stable = next.x === prev.x && next.y === prev.y ? stable + 1 : 0;
        prev = next;
      } while (animated && stable < 3 && performance.now() < deadline);
    }
    const p = point(e);
    const a = x,
      b = y,
      dx = p.x - x,
      dy = p.y - y,
      d = Math.hypot(dx, dy);
    const duration = still || d < 3 ? 0 : Math.min(310, 115 + d * 0.29);
    const start = performance.now();
    let u = 0;
    do {
      if (duration) await new Promise(requestAnimationFrame);
      if (runId !== id || !cursor?.isConnected)
        throw Error("Browser action interrupted.");
      u = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
      const v = u * u * (3 - 2 * u),
        bend = Math.sin(v * Math.PI) * 0.07;
      position(a + dx * v - dy * bend, b + dy * v + dx * bend);
    } while (u < 1);
    const end = point(e);
    if (Math.hypot(end.x - p.x, end.y - p.y) > 5)
      throw Error("The target moved. Inspect the page again.");
    const r = end.b;
    Object.assign(ring.style, {
      left: r.x - 3 + "px",
      top: r.y - 3 + "px",
      width: r.width + 6 + "px",
      height: r.height + 6 + "px",
      opacity: "1",
    });
    focus = e;
    return { x: end.x, y: end.y };
  }
  function edit(step) {
    const e = focus;
    check(e);
    if (
      e.readOnly ||
      !(
        e.isContentEditable ||
        e.matches(
          "textarea,input:is([type=text],[type=search],[type=email],[type=url],[type=tel],:not([type]))",
        )
      )
    )
      throw Error("Choose a writable text field.");
    e.focus({ preventScroll: true });
    if (document.activeElement !== e) throw Error("The field lost focus.");
    if (e.isContentEditable) {
      const range = document.createRange();
      range.selectNodeContents(e);
      if (step.action === "type") range.collapse(false);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    } else if (step.action === "fill") e.select();
    else if (e.selectionStart !== null)
      e.setSelectionRange(e.value.length, e.value.length);
  }
  return async ({ id, op, step, still, chunk }) => {
    if (op === "clear") {
      if (runId === id) clear();
      return;
    }
    if (op === "begin") {
      runId = id;
      return;
    }
    if (runId !== id) throw Error("The document changed. Inspect it again.");
    if (op === "read") return describe();
    if (op === "private")
      return Array.from(document.querySelectorAll(interactive)).some(
        (e) => e.checkVisibility() && sensitive(e),
      );
    if (op === "move") {
      if (step.action === "scroll" && ["up", "down"].includes(step.target)) {
        window.scrollBy({
          top: innerHeight * 0.74 * (step.target === "up" ? -1 : 1),
          behavior: still ? "instant" : "smooth",
        });
        return { scrolled: true };
      }
      const matches = locate(step);
      if (!matches.length) return null;
      if (matches.length > 1 && step.action !== "expect")
        throw Error("Multiple targets match. Use a unique @reference.");
      return move(
        matches[0],
        still || matchMedia("(prefers-reduced-motion: reduce)").matches,
        id,
      );
    }
    if (op === "prepare") {
      const p = point(focus);
      if (Math.hypot(p.x - x, p.y - y) > 5)
        throw Error("The control moved before input.");
      if (step.action === "fill" || step.action === "type") {
        const max = focus.maxLength;
        if (
          max >= 0 &&
          step.value.length +
            (step.action === "type" ? focus.value.length : 0) >
            max
        )
          throw Error("The text exceeds the field limit.");
        if (step.value.includes("\n") && focus.localName === "input")
          throw Error("Use a multiline field for this text.");
        edit(step);
      }
      if (step.action === "press") {
        focus.focus({ preventScroll: true });
        if (document.activeElement !== focus)
          throw Error("The target cannot receive keys.");
      }
      if (step.action === "select") {
        if (focus.localName !== "select")
          throw Error("Choose a select control.");
        const options = Array.from(focus.options).filter(
          (o) =>
            !o.matches(":disabled") &&
            (o.label === step.value || o.value === step.value),
        );
        if (options.length !== 1) throw Error("Choose one available option.");
        focus.selectedIndex = options[0].index;
        for (const type of ["input", "change"])
          focus.dispatchEvent(new Event(type, { bubbles: true }));
      }
      if (step.action === "click" && !still)
        ring.animate(
          [
            { opacity: 1, transform: "scale(.97)" },
            { opacity: 0.3, transform: "scale(1.04)" },
          ],
          { duration: 220 },
        );
      return { x: p.x, y: p.y };
    }
    if (op === "insert") {
      check(focus);
      if (
        document.activeElement !== focus ||
        (focus.isContentEditable && !focus.contains(getSelection()?.anchorNode))
      )
        throw Error("Typing stopped because focus changed.");
      if (!chunk && !(focus.value || focus.innerText)) return;
      if (!document.execCommand(chunk ? "insertText" : "delete", false, chunk))
        throw Error("The field did not accept text.");
    }
  };
}
