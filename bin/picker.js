import { stdin, stdout } from "node:process";
import { emitKeypressEvents } from "node:readline";
import { stripVTControlCharacters } from "node:util";

const safe = (s) =>
  stripVTControlCharacters(String(s ?? "")).replace(
    /[\x00-\x1f\x7f-\x9f\u202a-\u202e]/g,
    " ",
  );
export function rank(items, query) {
  const q = query.trim().toLowerCase();
  return items
    .map((v, i) => {
      const s = (v.title + " " + (v.detail || "")).toLowerCase();
      let at = 0,
        score = 0;
      for (const c of q) {
        const p = s.indexOf(c, at);
        if (p < 0) return null;
        score += p - at + (p === 0 ? -10 : p === at ? -2 : 0);
        at = p + 1;
      }
      return {
        v,
        i,
        score: score + (s.startsWith(q) ? -100 : s.includes(q) ? -30 : 0),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.score - b.score || a.i - b.i)
    .map((r) => r.v);
}
export function picker(groups, custom = false) {
  return new Promise((resolve) => {
    const tabs = Object.keys(groups);
    const paint = (n, s) =>
      process.env.NO_COLOR ? s : "\x1b[" + n + "m" + s + "\x1b[0m";
    let query = "",
      index = 0,
      tab = 0,
      shown = [];
    const original = stdin.isRaw;
    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdout.write("\x1b[?1049h\x1b[?25l");
    const resize = () => draw();
    function draw() {
      const width = Math.max(18, (stdout.columns || 80) - 5);
      const height = Math.max(1, Math.min(22, (stdout.rows || 24) - 9));
      shown = rank(groups[tabs[tab]], query);
      if (custom && query.trim())
        shown.push({
          title: query,
          detail: "Use this value",
          value: query.trim(),
        });
      index = Math.max(0, Math.min(index, shown.length - 1));
      const offset = Math.max(
        0,
        Math.min(index - Math.floor(height / 2), shown.length - height),
      );
      const lines = [
        "",
        paint("1;94", "  ◢◤  Atlas") +
          "    " +
          tabs.map((s, i) => paint(i === tab ? "1;94" : "2", s)).join("   "),
        "",
        "  " + paint("94", "› ") + safe(query).slice(-width) + paint("94", "▏"),
        "  " + paint("2", "─".repeat(width)),
      ];
      for (const [i, item] of shown.slice(offset, offset + height).entries()) {
        const left = safe(item.title).slice(0, Math.floor(width * 0.75));
        const right = safe(item.detail).slice(
          0,
          Math.max(0, width - left.length - 3),
        );
        const row =
          left +
          " ".repeat(Math.max(1, width - left.length - right.length)) +
          right;
        lines.push(
          i + offset === index ? paint("7", "  " + row + " ") : "  " + row,
        );
      }
      if (!shown.length) lines.push("  No matches");
      lines.push(
        "",
        "  " +
          paint(
            "2",
            (
              "↑↓ Select   " +
              (tabs.length > 1 ? "Tab Switch   " : "") +
              "Enter Choose   Esc Back   " +
              shown.length +
              " results"
            ).slice(0, width),
          ),
      );
      stdout.write("\x1b[2J\x1b[H" + lines.join("\r\n"));
    }
    function finish(value) {
      stdin.off("keypress", key);
      stdout.off("resize", resize);
      stdin.setRawMode(!!original);
      stdin.pause();
      stdout.write("\x1b[?25h\x1b[?1049l");
      resolve(value);
    }
    function key(s, k = {}) {
      if (k.name === "escape" || (k.ctrl && ["c", "d"].includes(k.name)))
        return finish();
      if (k.name === "return") return finish(shown[index]?.value);
      if (k.name === "down") index++;
      else if (k.name === "up") index--;
      else if (k.name === "pagedown") index += 10;
      else if (k.name === "pageup") index -= 10;
      else if (k.name === "tab" || k.name === "right" || k.name === "left") {
        tab =
          (tab + (k.name === "left" || k.shift ? -1 : 1) + tabs.length) %
          tabs.length;
        query = "";
        index = 0;
      } else if (k.name === "backspace") {
        query = Array.from(query).slice(0, -1).join("");
        index = 0;
      } else if (
        s &&
        !k.ctrl &&
        !k.meta &&
        s.length <= 4 &&
        !/[\x00-\x1f]/.test(s) &&
        query.length < 200
      ) {
        query += s;
        index = 0;
      }
      draw();
    }
    stdin.on("keypress", key);
    stdout.on("resize", resize);
    draw();
  });
}
