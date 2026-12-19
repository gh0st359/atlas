// This function runs in a separate Chromium world. Only fixed operations and
// data cross that boundary. The site has no reference to the shell or IPC.
export function installPageDriver() {
  const interactive =
    "a[href],button,summary,input:not([type=hidden]),textarea,select,[contenteditable=true],[role=button],[role=link],[role=tab],[role=option],[role=checkbox],[role=menuitem],[role=textbox],[role=combobox],[role=switch],[role=radio],[role=menuitemcheckbox],[role=menuitemradio],[role=slider],[role=spinbutton]";
  const clean = (s) => (s || "").replace(/\s+/g, " ").trim();
  const name = (e) =>
    clean(
      e.getAttribute("aria-label") ||
        e
          .getAttribute("aria-labelledby")
          ?.split(/\s+/)
          .map((id) => e.getRootNode().getElementById(id)?.innerText)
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
  // Open shadow roots use their own labels, focus and hit testing. Closed
  // components and child frames remain outside the driver's reach.
  function roots() {
    const all = [document];
    for (const root of all)
      for (const el of root.querySelectorAll("*"))
        if (el.shadowRoot) all.push(el.shadowRoot);
    return all;
  }
  function protectedTarget(e) {
    for (let node = e; node; node = node.getRootNode().host) {
      const control = node.closest("label")?.control;
      if (sensitive(node) || (control && sensitive(control))) return true;
    }
    return false;
  }
  const focused = (e) =>
    e.getRootNode().activeElement === e && document.activeElement !== null;
  const visible = (e) =>
    e.isConnected &&
    !e.closest("[inert],[aria-hidden=true]") &&
    e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    !!e.getClientRects().length;
  const controls = (all) =>
    all
      .flatMap((root) => Array.from(root.querySelectorAll(interactive)))
      .filter(visible);
  function checked(e) {
    if (e.matches('input[type="checkbox"],input[type="radio"]'))
      return e.indeterminate ? "mixed" : e.checked;
    if (
      !e.matches(
        "[role=checkbox],[role=switch],[role=radio],[role=menuitemcheckbox],[role=menuitemradio]",
      )
    )
      return;
    const state = e.getAttribute("aria-checked");
    if (state === "mixed") return state;
    if (state === "true" || state === "false") return state === "true";
  }
  function inView(rect) {
    return (
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < innerHeight &&
      rect.left < innerWidth
    );
  }
  function pageText() {
    const full = (document.body?.innerText || "").trim();
    if (full.length <= 9000 || !scrollY) return full.slice(0, 9000);
    // The top of a long document isn't useful after scrolling down.
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    let text = "";
    while (text.length < 9000 && walker.nextNode()) {
      const node = walker.currentNode,
        el = node.parentElement;
      if (
        !el ||
        !node.textContent.trim() ||
        el.closest("script,style,textarea,[contenteditable]") ||
        !inView(el.getBoundingClientRect()) ||
        !visible(el) ||
        protectedTarget(el)
      )
        continue;
      text += clean(node.textContent) + "\n";
    }
    return (text || full).slice(0, 9000).trim();
  }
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
    const onscreen = [],
      rest = [];
    for (const e of controls(roots())) {
      if (protectedTarget(e)) continue;
      (inView(e.getBoundingClientRect()) ? onscreen : rest).push(e);
    }
    const result = {
      title: document.title.slice(0, 220),
      text: pageText(),
      scroll: {
        above: scrollY > 1,
        below:
          scrollY + innerHeight + 1 < document.documentElement.scrollHeight,
      },
      truncated: onscreen.length + rest.length > 75 || undefined,
      controls: onscreen
        .concat(rest)
        .slice(0, 75)
        .map((e) => ({
          ref: ref(e),
          role:
            e.getAttribute("role")?.slice(0, 64) ||
            (e.localName === "input" ? e.type : e.localName),
          name: name(e),
          link: link(e),
          disabled: e.matches(":disabled,[aria-disabled=true]") || undefined,
          checked: checked(e),
          expanded: e.hasAttribute("aria-expanded")
            ? e.getAttribute("aria-expanded") === "true"
            : undefined,
          selected:
            e.localName === "select"
              ? e.selectedOptions[0]?.label.slice(0, 72)
              : e.hasAttribute("aria-selected")
                ? e.getAttribute("aria-selected") === "true"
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
    const all = roots();
    if (target.startsWith("css:"))
      return all
        .flatMap((root) => Array.from(root.querySelectorAll(target.slice(4))))
        .filter(visible);
    const items = controls(all);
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
    const found = new Set();
    for (const root of all) {
      const walker = document.createTreeWalker(
        root === document ? document.body : root,
        NodeFilter.SHOW_TEXT,
      );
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
        if (found.size > 1) return [...found];
      }
    }
    return [...found];
  }
  function check(e) {
    if (!e || !visible(e))
      throw Error("The target changed. Inspect the page again.");
    if (protectedTarget(e))
      throw Error("Protected fields require manual input.");
    if (e.matches(":disabled,[aria-disabled=true]"))
      throw Error("The control is disabled.");
  }
  function show(still) {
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
    if (!still) {
      ring.style.transition = "opacity 90ms ease-out";
      label.style.transition = "transform 120ms ease-out";
    }
    if (!x && !y) {
      x = innerWidth * 0.66;
      y = innerHeight * 0.46;
    }
    position(x, y);
    document.documentElement.appendChild(cursor);
  }
  function position(px, py) {
    x = Math.max(0, Math.min(innerWidth - 1, px));
    y = Math.max(0, Math.min(innerHeight - 1, py));
    tip.style.transform = "translate3d(" + x + "px," + y + "px,0)";
    const offsetX = x > innerWidth - 79 ? -57 : 19;
    const offsetY = y > innerHeight - 52 ? -30 : 23;
    label.style.transform =
      "translate3d(" + offsetX + "px," + offsetY + "px,0)";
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
    let hit = document.elementFromPoint(x, y);
    while (hit?.shadowRoot && hit !== e) {
      const child = hit.shadowRoot.elementFromPoint(x, y);
      if (!child || child === hit) break;
      hit = child;
    }
    if (
      !hit ||
      !e.contains(hit) ||
      (hit.closest(interactive) && !hit.closest(interactive).contains(e))
    )
      throw Error("The target is covered. Inspect the page again.");
    return { x, y, b };
  }
  function clipped(e, rect) {
    if (
      rect.top < 0 ||
      rect.bottom > innerHeight ||
      rect.left < 0 ||
      rect.right > innerWidth
    )
      return true;
    for (
      let parent = e.parentElement || e.getRootNode().host;
      parent;
      parent = parent.parentElement || parent.getRootNode().host
    ) {
      const style = getComputedStyle(parent);
      if (style.overflowX === "visible" && style.overflowY === "visible")
        continue;
      const bounds = parent.getBoundingClientRect();
      if (
        (style.overflowY !== "visible" &&
          (rect.top < bounds.top || rect.bottom > bounds.bottom)) ||
        (style.overflowX !== "visible" &&
          (rect.left < bounds.left || rect.right > bounds.right))
      )
        return true;
    }
    return false;
  }
  async function settle(id, still, measure) {
    // Wait for actual paint frames, including inner scroll containers.
    const until = performance.now() + 2000;
    let prev = measure(),
      stable = 0;
    do {
      await new Promise(requestAnimationFrame);
      if (runId !== id) throw Error("Stopped");
      const next = measure();
      stable = next.x === prev.x && next.y === prev.y ? stable + 1 : 0;
      prev = next;
    } while (!still && stable < 3 && performance.now() < until);
  }
  async function move(e, still, id) {
    show(still);
    if (focus !== e) ring.style.opacity = "0";
    const rect = e.getBoundingClientRect();
    if (clipped(e, rect)) {
      ring.style.opacity = "0";
      e.scrollIntoView({
        behavior: still ? "instant" : "smooth",
        block: "center",
        inline: "nearest",
      });
      await settle(id, still, () => e.getBoundingClientRect());
    }
    const p = point(e);
    const a = x,
      b = y,
      dx = p.x - x,
      dy = p.y - y,
      d = Math.hypot(dx, dy);
    const duration = still || d < 3 ? 0 : Math.min(325, 94 + 9 * Math.sqrt(d));
    const start = performance.now();
    let u = 0;
    do {
      if (duration) await new Promise(requestAnimationFrame);
      if (runId !== id || !cursor?.isConnected)
        throw Error("Browser action interrupted.");
      u = duration ? Math.min(1, (performance.now() - start) / duration) : 1;
      // Zero velocity and acceleration at both ends of the trajectory.
      const v = u * u * u * (10 + u * (6 * u - 15)),
        bend = Math.sin(v * Math.PI) * Math.min(0.065, 28 / (d || 1));
      position(a + dx * v - dy * bend, b + dy * v + dx * bend);
    } while (u < 1);
    const end = point(e);
    if (Math.hypot(end.x - p.x, end.y - p.y) > 5)
      throw Error("The target moved. Inspect the page again.");
    position(end.x, end.y);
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
    if (!focused(e)) throw Error("The field lost focus.");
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
      return roots().some((root) =>
        Array.from(root.querySelectorAll(interactive)).some(
          (e) => e.checkVisibility() && protectedTarget(e),
        ),
      );
    if (op === "verify") {
      check(focus);
      return checked(focus) === (step.action === "check");
    }
    still = still || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (op === "move") {
      if (step.action === "scroll" && ["up", "down"].includes(step.target)) {
        show(still);
        ring.style.opacity = "0";
        window.scrollBy({
          top: innerHeight * 0.74 * (step.target === "up" ? -1 : 1),
          behavior: still ? "instant" : "smooth",
        });
        await settle(id, still, () => ({ x: scrollX, y: scrollY }));
        return { scrolled: true };
      }
      const matches = locate(step);
      if (!matches.length) return null;
      if (matches.length > 1 && step.action !== "expect")
        throw Error("Multiple targets match. Use a unique @reference.");
      return move(matches[0], still, id);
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
        if (!focused(focus)) throw Error("The target cannot receive keys.");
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
      if (step.action === "check" || step.action === "uncheck") {
        const state = checked(focus);
        if (state === undefined)
          throw Error("Choose a checkbox, switch or radio control.");
        if (
          step.action === "uncheck" &&
          focus.matches("input[type=radio],[role=radio],[role=menuitemradio]")
        )
          throw Error("Choose another radio option instead.");
        if (state === (step.action === "check")) return { satisfied: true };
      }
      if (
        ["click", "doubleClick", "check", "uncheck"].includes(step.action) &&
        !still
      )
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
        !focused(focus) ||
        (focus.isContentEditable && !focus.contains(getSelection()?.anchorNode))
      )
        throw Error("Typing stopped because focus changed.");
      if (!chunk && !(focus.value || focus.innerText)) return;
      if (!document.execCommand(chunk ? "insertText" : "delete", false, chunk))
        throw Error("The field did not accept text.");
    }
  };
}
