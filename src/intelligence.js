import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import lock from "proper-lockfile";
import { home, load, save, hash, config, configure } from "./store.js";
import { registry, lookup } from "./models.js";
import { complete } from "./protocols.js";

const dir = (root) => path.join(home, "knowledge", hash(root));
const file = (root) => path.join(dir(root), "facts.json");
export const knowledge = (root) =>
  load(file(root), { facts: [], embedding: "" });
const concepts = [
  "bug error failure defect regression broken crash",
  "payment invoice billing checkout pricing",
  "account auth authentication login session identity",
  "data persistence storage database schema migration",
  "test coverage verify checks assertions",
  "latency performance speed slow optimize",
  "layout style css interface design theme",
  "release deploy publish distribution build",
  "worker task job queue scheduler background",
  "refactor rename cleanup restructure",
];
const split = (text) =>
  [
    ...new Set(
      text
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .match(/[\p{L}\p{N}]{2,}/gu) || [],
    ),
  ].filter(
    (w) =>
      ![
        "and",
        "of",
        "is",
        "to",
        "the",
        "or",
        "at",
        "as",
        "be",
        "for",
        "in",
        "on",
        "an",
        "it",
        "this",
        "from",
        "how",
        "can",
        "with",
        "what",
        "that",
        "are",
        "our",
        "which",
        "we",
        "you",
      ].includes(w),
  );
const groups = concepts.map(split);
function dot(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  return a.reduce((s, x, i) => s + x * b[i], 0);
}
async function vectors(model, input, signal) {
  const res = await fetch("http://127.0.0.1:11434/api/embed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.any([
      AbortSignal.timeout(20000),
      ...(signal ? [signal] : []),
    ]),
    body: JSON.stringify({ model, input }),
  });
  if (!res.ok) throw Error("Local embedding server returned " + res.status);
  const { embeddings } = await res.json();
  if (!Array.isArray(embeddings) || embeddings.length !== input.length)
    throw Error("Missing embeddings");
  return embeddings.map((v) => {
    if (
      !Array.isArray(v) ||
      !v.length ||
      v.length > 4096 ||
      !v.every(Number.isFinite)
    )
      throw Error("Invalid embedding");
    const norm = Math.hypot(...v) || 1;
    return v.map((x) => +(x / norm).toFixed(6));
  });
}
export async function updateKnowledge(
  root,
  { action, id, text, tags = [], embedding },
  signal,
) {
  fs.mkdirSync(dir(root), { recursive: true, mode: 0o700 });
  const release = await lock.lock(file(root), {
    realpath: false,
    stale: 60000,
  });
  try {
    const data = knowledge(root);
    if (action === "embed") {
      if (typeof embedding !== "string" || embedding.length > 120)
        throw Error("Provide a local embedding model or off");
      data.embedding = embedding === "off" ? "" : embedding;
      for (let i = 0; i < data.facts.length; i += 16) {
        const block = data.facts.slice(i, i + 16);
        const out = data.embedding
          ? await vectors(
              data.embedding,
              block.map((f) => f.text),
              signal,
            )
          : [];
        block.forEach((f, j) => (f.vector = out[j]));
      }
    } else if (action === "add") {
      if (
        !text?.trim() ||
        text.length > 2400 ||
        !Array.isArray(tags) ||
        tags.length > 10 ||
        tags.some((t) => !/^[-\w.]{1,32}$/.test(t))
      )
        throw Error("Use 1–2400 characters and up to ten short tags.");
      if (data.facts.length >= 500)
        throw Error("Remove an older memory first.");
      const fact = {
        id: randomUUID(),
        text: text.trim(),
        tags: [...new Set(tags.map((t) => t.toLowerCase()))],
        time: Date.now(),
      };
      if (data.embedding)
        fact.vector = (await vectors(data.embedding, [text], signal))[0];
      data.facts.unshift(fact);
    } else {
      const list = data.facts.filter((f) => id && f.id.startsWith(id));
      if (list.length !== 1) throw Error("Select one memory ID");
      if (action === "forget")
        data.facts.splice(data.facts.indexOf(list[0]), 1);
      else if (action === "pin") list[0].pinned = !list[0].pinned;
      else throw Error("Unknown memory action");
    }
    signal?.throwIfAborted();
    save(file(root), data);
  } finally {
    await release();
  }
}
export async function retrieve(root, query, signal) {
  const { facts, embedding } = knowledge(root);
  const q = split(query.slice(0, 4000));
  const related = new Set(
    groups.filter((g) => g.some((w) => q.includes(w))).flat(),
  );
  let vector;
  if (query && embedding && facts.length) {
    try {
      vector = (await vectors(embedding, [query.slice(0, 4000)], signal))[0];
    } catch {
      signal?.throwIfAborted();
    }
  }
  const docs = facts.map(({ vector: v, ...fact }) => {
    const terms = split([fact.text, ...fact.tags].join(" "));
    const matches = terms.filter((w) => q.includes(w));
    const score =
      matches.length * 2 +
      terms.filter((w) => related.has(w)).length * 0.6 +
      Math.max(0, dot(vector, v) - 0.38) * 6;
    return { ...fact, matches, score };
  });
  const active = new Set(
    docs.filter((d) => d.score >= 0.6).flatMap((d) => d.tags),
  );
  return docs
    .map((d) => ({
      ...d,
      links: docs
        .filter((f) => f !== d && d.tags.some((t) => f.tags.includes(t)))
        .slice(0, 8)
        .map((f) => f.id),
      score: +(
        d.score +
        (d.pinned ? 10 : 0) +
        (d.tags.some((t) => active.has(t)) ? 0.45 : 0)
      ).toFixed(3),
    }))
    .filter((d) => !query || d.score > 0)
    .sort((a, b) => b.score - a.score);
}
export async function recallContext(root, prompt, signal) {
  const docs = await retrieve(root, prompt, signal);
  let remaining = 4500;
  return docs.slice(0, 6).filter((d) => {
    if (d.text.length > remaining) return false;
    remaining -= d.text.length;
    return true;
  });
}
function binding(model) {
  const p = registry().get(model.split("/")[0]);
  if (!p || !model.includes("/") || !model.split("/").slice(1).join("").trim())
    throw Error("Unknown provider/model: " + model);
  return hash(JSON.stringify([p.id, p.api, p.baseUrl]));
}
export function routes() {
  const { bindings, ...settings } = config().routing || {};
  return settings;
}
export function setRoutes(settings) {
  const bindings = {};
  const out = {};
  for (const key of ["quick", "deep", "code", "vision", "fallback"]) {
    const model = settings[key]?.trim();
    if (!model) continue;
    bindings[model] = binding(model);
    out[key] = model;
  }
  if (!out.quick) throw Error("Choose a default model for automatic routing.");
  configure((c) => (c.routing = { ...out, bindings }));
  return out;
}
export function route(model, prompt, files = []) {
  if (model !== "auto") return { model, role: "manual" };
  const cfg = config().routing || {};
  if (!cfg.quick)
    throw Error(
      "Configure automatic routing first with atlas route set quick provider/model",
    );
  const role = files.some((f) => /\.(png|jpe?g|webp)$/i.test(f))
    ? "vision"
    : prompt.length > 900 ||
        /\b(architect\w*|design|tradeoffs?|complex|analy[sz]\w+|investigate|plan|strategy|audit)\b/i.test(
          prompt,
        )
      ? "deep"
      : /\b(debug|refactor|fix|code|implement|test|build|edit|function|rename)\b/i.test(
            prompt,
          )
        ? "code"
        : "quick";
  const selected = cfg[role] || cfg.quick;
  const fallback = cfg.fallback !== selected ? cfg.fallback : undefined;
  for (const m of [selected, fallback].filter(Boolean))
    if (cfg.bindings?.[m] !== binding(m))
      throw Error("Provider changed. Confirm routing again.");
  return { role, model: selected, fallback };
}
function meter(root, model, ms, usage, failed) {
  const rates = config().prices;
  const price = Object.hasOwn(rates || {}, model) ? rates[model] : undefined;
  const { input = 0, output = 0 } = usage || {};
  const usd =
    price && input + output > 0
      ? (input * price.input + output * price.output) / 1e6
      : null;
  const entry = { model, ms, input, output, failed, usd, time: Date.now() };
  try {
    fs.mkdirSync(dir(root), { recursive: true, mode: 0o700 });
    fs.appendFileSync(
      path.join(dir(root), "usage.jsonl"),
      JSON.stringify(entry) + "\n",
      { mode: 0o600 },
    );
  } catch {}
  return entry;
}
export function usage(root) {
  const log = path.join(dir(root), "usage.jsonl");
  if (!fs.existsSync(log)) return [];
  const rows = new Map();
  const fd = fs.openSync(log, "r");
  try {
    const size = fs.fstatSync(fd).size,
      b = Buffer.alloc(Math.min(size, 2e6));
    fs.readSync(fd, b, 0, b.length, size - b.length);
    for (const line of b.toString().split("\n")) {
      if (!line) continue;
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      const r = rows.get(e.model) || {
        model: e.model,
        calls: 0,
        failures: 0,
        tokens: 0,
        ms: 0,
        usd: 0,
        priced: 0,
      };
      r.calls++;
      r.failures += Number(e.failed);
      r.ms += e.ms;
      r.tokens += e.input + e.output;
      if (e.usd != null) {
        r.usd += e.usd;
        r.priced++;
      }
      rows.set(e.model, r);
    }
    return [...rows.values()].map((r) => ({
      ...r,
      meanMs: Math.round(r.ms / r.calls),
    }));
  } finally {
    fs.closeSync(fd);
  }
}
export async function infer(ctx, request) {
  const { emit, signal } = ctx;
  for (;;) {
    const model = ctx.provider.id + "/" + ctx.provider.model;
    let started = false;
    const begin = Date.now();
    try {
      const answer = await complete(ctx.provider, request, signal, (e) => {
        if (e.type === "delta") started = true;
        emit(e);
      });
      const record = meter(
        ctx.metricsRoot || ctx.session.root,
        model,
        Date.now() - begin,
        answer.usage,
        false,
      );
      emit({ type: "usage", ...record });
      return answer;
    } catch (e) {
      meter(
        ctx.metricsRoot || ctx.session.root,
        model,
        Date.now() - begin,
        null,
        true,
      );
      if (started || signal.aborted || !ctx.fallback) throw e;
      const next = ctx.fallback;
      ctx.fallback = null;
      emit({
        type: "warning",
        text: "Model unavailable. Switching to approved fallback " + next,
      });
      ctx.provider = lookup(next);
    }
  }
}
