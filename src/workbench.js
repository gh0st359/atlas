import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { extract, saveText, office, exportWord } from "./documents.js";
import { shell } from "./tools.js";
import { walk } from "./files.js";
export async function git(root, action) {
  const opts = {
    changes: ["status", "--short", "--branch"],
    diff: ["diff", "--no-ext-diff", "--no-textconv", "HEAD", "--"],
    history: ["log", "--oneline", "-25"],
    branches: ["branch", "--list", "-v"],
    worktrees: ["worktree", "list"],
  };
  if (!Object.hasOwn(opts, action)) throw Error("Select a Git view");
  const { stdout } = await promisify(execFile)(
    "git",
    ["--no-pager", "-c", "core.fsmonitor=false", ...opts[action]],
    { cwd: root, windowsHide: true, timeout: 12000, maxBuffer: 3000000 },
  );
  return stdout || "No changes.";
}
export async function workbench(root, data, signal, emit = () => {}) {
  const { op, name } = data;
  if (op === "list") return [...walk(root)];
  if (op === "open") {
    const text = await extract(root, name, signal);
    return { name, text, before: text, readonly: office(name) };
  }
  if (op === "save") return saveText(root, name, data.before, data.text);
  if (op === "word") return exportWord(root, name, data.text);
  if (op === "git") return git(root, data.view);
  if (op === "command") {
    if (!data.command.trim() || data.command.length > 16000)
      throw Error("Enter a command.");
    return shell(root, data.command, signal, (e) =>
      emit({ ...e, type: "terminal" }),
    );
  }
  throw Error("Unknown workbench action");
}
