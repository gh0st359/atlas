// Incremental lexical index. No embedding service, cache files or background uploads.
import fs from "node:fs";
import { read, walk, resolveFile, clip } from "./files.js";
import { setImmediate as yieldThread } from "node:timers/promises";

const omit =
  /(\.(min\.(js|css)|map|png|jpe?g|gif|webp|pdf|zip|gz|woff2?|ttf|ico|lock|svg|mp[34]|bin)|package-lock\.json|pnpm-lock.yaml)$/i;
const stop = new Set(
  "the and for this from what how does return with import export class function const var let into use that when true false null your should file".split(
    " ",
  ),
);
function words(text) {
  const parts = text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u);
  return parts.filter((w) => w.length > 1 && w.length <= 60 && !stop.has(w));
}
const decl =
  /^\s*(?:(?:export|pub|public|private|protected|default|abstract|static|async|final|override|internal|sealed|unsafe)\s+)*(?:class|interface|type|enum|function\*?|def|fn|struct|trait|const|let|var|module|func(?:\s+\([^)]*\))?)\s+([$\p{L}_][\p{L}\p{N}_$]*)/u;
function document(root, name, stamp) {
  const text = read(root, name);
  const terms = new Map(),
    symbols = [];
  const add = (str, weight, line) => {
    for (const word of words(str)) {
      const rec = terms.get(word) || { freq: 0, line, weight: 0 };
      rec.freq++;
      if (weight > rec.weight) {
        rec.weight = weight;
        rec.line = line;
      }
      terms.set(word, rec);
    }
  };
  add(name, 5, 0);
  const rows = text.split("\n");
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i].slice(0, 600);
    const symbol = decl.exec(row)?.[1];
    if (symbol) {
      if (symbols.length < 100) symbols.push([symbol, i + 1]);
      add(symbol, 7, i + 1);
    }
    add(row, 1, i + 1);
    if (terms.size > 5000) break;
  }
  return { name, terms, symbols, stamp, length: Math.max(1, terms.size) };
}
export function projectIndex(root, signal) {
  let docs = new Map(),
    refreshed = 0;
  async function refresh() {
    if (Date.now() - refreshed < 2500) return;
    let count = 0,
      bytes = 0;
    const next = new Map();
    for (const name of walk(root)) {
      if (++count % 64 === 0) {
        await yieldThread();
        signal?.throwIfAborted();
      }
      if (omit.test(name)) continue;
      try {
        const stat = fs.statSync(resolveFile(root, name));
        if (stat.size > 384000 || stat.size + bytes > 12000000) continue;
        bytes += stat.size;
        const stamp = stat.size + ":" + stat.mtimeMs + ":" + stat.ctimeMs;
        const old = docs.get(name);
        next.set(
          name,
          old?.stamp === stamp ? old : document(root, name, stamp),
        );
      } catch {}
    }
    docs = next;
    refreshed = Date.now();
  }
  async function rank(query, limit = 10) {
    await refresh();
    const tokens = [...new Set(words(query))].slice(0, 36);
    const files = [...docs.values()];
    const avg = files.reduce((n, d) => n + d.length, 0) / files.length || 1;
    const idf = tokens.map((w) =>
      Math.log(
        1 +
          (files.length + 1) /
            (files.filter((d) => d.terms.has(w)).length + 0.5),
      ),
    );
    const hits = [];
    for (const d of files) {
      let score = 0,
        weight = 0,
        line = 0;
      tokens.forEach((t, i) => {
        const term = d.terms.get(t);
        if (!term) return;
        const boost = idf[i] * term.weight;
        score +=
          (boost * term.freq * 2.2) /
          (term.freq + 1.2 * (0.25 + (0.75 * d.length) / avg));
        if (boost > weight && term.line) {
          line = term.line;
          weight = boost;
        }
      });
      const exact = d.symbols.find(
        ([symbol]) => symbol.toLowerCase() === query.trim().toLowerCase(),
      );
      if (exact) {
        score += 1000;
        line = exact[1];
      }
      if (score) hits.push({ name: d.name, line, score, symbols: d.symbols });
    }
    return hits
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, limit);
  }
  async function map(query, compact = false) {
    const hits = await rank(query, compact ? 6 : 14);
    return clip(
      hits
        .map(({ name, line, symbols }) => {
          const parts = [
            name + (line ? ":" + line : ""),
            [...symbols]
              .sort((a, b) => Number(b[1] === line) - Number(a[1] === line))
              .slice(0, compact ? 5 : 14)
              .map(([id, n]) => id + ":" + n)
              .join("  "),
          ];
          if (!compact && line) {
            try {
              parts.push(
                read(root, name)
                  .split("\n")
                  .slice(Math.max(0, line - 2), line + 1)
                  .map((s) => s.slice(0, 180))
                  .join("\n"),
              );
            } catch {}
          }
          return parts.filter(Boolean).join("\n  ");
        })
        .join("\n\n"),
      compact ? 1600 : 12000,
    );
  }
  return {
    rank,
    map,
    invalidate() {
      refreshed = 0;
    },
  };
}
