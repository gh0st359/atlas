import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import lock from "proper-lockfile";
import { home, config, configure, load, save, workspace } from "./store.js";
import { control, workNext, listMissions } from "./missions.js";
const state = path.join(home, "worker.json"),
  stop = state + ".stop";
export function status() {
  const info = load(state, {});
  return {
    ...info,
    roots: config().watched || [],
    active: !!info.pid && Date.now() - info.time < 15000,
  };
}
export function watch(root, enable) {
  return configure((c) => {
    const set = new Set(c.watched || []);
    if (enable) set.add(root);
    else set.delete(root);
    c.watched = [...set];
  }).watched;
}
export async function daemon(signal) {
  fs.mkdirSync(home, { mode: 0o700, recursive: true });
  const unlock = await lock.lock(state, {
    realpath: false,
    stale: 15000,
    update: 4000,
  });
  const controller = new AbortController(),
    active = AbortSignal.any([controller.signal, signal]);
  const running = new Map();
  const recent = [],
    retry = new Map();
  let cursor = 0;
  function record(root, outcome, id) {
    recent.unshift({ root, outcome, id, time: Date.now() });
    recent.length = Math.min(25, recent.length);
  }
  function pulse() {
    if (fs.existsSync(stop)) {
      controller.abort();
      return;
    }
    save(state, {
      pid: process.pid,
      time: Date.now(),
      busy: [...running.keys()],
      recent,
    });
  }
  async function processQueue(root) {
    try {
      if (workspace(root) !== root) throw Error("Path changed");
      for (const job of listMissions(root)) {
        if (
          job.status !== "running" ||
          retry.has(job.id) ||
          Date.now() - job.started < 32000
        )
          continue;
        try {
          control(root, job.id, "resume");
          retry.set(job.id, true);
          record(root, "Recovered interrupted job", job.id);
        } catch {}
      }
      if (!active.aborted) {
        const job = await workNext(root, { signal: active });
        if (job) record(root, job.status, job.id);
      }
    } catch (e) {
      if (recent[0]?.outcome !== e.message) record(root, e.message);
    }
  }
  try {
    fs.rmSync(stop, { force: true });
    while (!active.aborted) {
      pulse();
      if (active.aborted) break;
      const roots = config().watched || [];
      if (roots.length)
        for (let i = 0; i < roots.length && running.size < 3; i++) {
          const root = roots[cursor++ % roots.length];
          if (!running.has(root))
            running.set(
              root,
              processQueue(root).finally(() => running.delete(root)),
            );
        }
      await sleep(900, null, { signal: active }).catch(() => {});
    }
  } finally {
    controller.abort();
    await Promise.allSettled([...running.values()]);
    try {
      save(state, { pid: null, time: Date.now(), recent, busy: [] });
    } finally {
      await unlock();
    }
  }
}
export async function workerCommand(root, op = "status") {
  if (op === "watch" || op === "unwatch") watch(root, op === "watch");
  else if (op === "start") {
    watch(root, true);
    if (!status().active) {
      const child = spawn(
        process.execPath,
        [
          fileURLToPath(new URL("../bin/atlas.js", import.meta.url)),
          "worker",
          "run",
        ],
        {
          detached: true,
          stdio: "ignore",
          cwd: home,
          env: { ...process.env, ATLAS_HOME: home },
          windowsHide: true,
        },
      );
      child.unref();
      for (let i = 0; i < 80 && !status().active; i++) await sleep(100);
      if (!status().active)
        throw Error(
          "Worker did not start. Run atlas worker run in the foreground.",
        );
    }
  } else if (op === "stop") {
    if (status().active) save(stop, { time: Date.now() });
    for (let i = 0; i < 60 && status().active; i++) await sleep(100);
  } else if (op === "run") {
    const c = new AbortController();
    const quit = () => c.abort();
    process.on("SIGINT", quit);
    process.on("SIGTERM", quit);
    try {
      await daemon(c.signal);
    } finally {
      process.off("SIGINT", quit);
      process.off("SIGTERM", quit);
    }
  } else if (op !== "status")
    throw Error("Use worker start, status, watch, unwatch, run or stop");
  return status();
}
