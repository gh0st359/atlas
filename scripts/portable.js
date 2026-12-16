// Build a relocatable CLI for the host platform using the active Node runtime.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";

const win = process.platform === "win32";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-portable-"));
const pkg = JSON.parse(fs.readFileSync("package.json"));
const name =
  "Atlas-CLI-" + pkg.version + "-" + process.platform + "-" + process.arch;
const out = path.resolve("release", name + (win ? ".zip" : ".tar.gz"));
const stage = path.join(root, "Atlas");
const bin = win ? "node.exe" : "node";
const run = (exe, args, cwd) =>
  execFileSync(exe, args, { cwd, stdio: "inherit" });
fs.mkdirSync("release", { recursive: true });
fs.mkdirSync(stage);
try {
  for (const item of [
    "bin",
    "src",
    "package.json",
    "package-lock.json",
    "README.md",
    "PRIVACY.md",
    "SECURITY.md",
    "LICENSE",
    "docs",
    "examples",
    "THIRD-PARTY-NOTICES.txt",
  ]) {
    fs.cpSync(item, path.join(stage, item), { recursive: true });
  }
  const app = path.join(stage, "runtime");
  fs.mkdirSync(app);
  fs.copyFileSync(process.execPath, path.join(app, bin));
  const license = path.join(app, "LICENSE");
  const installed = path.resolve(
    path.dirname(process.execPath),
    win ? "." : "..",
    "LICENSE",
  );
  if (fs.existsSync(installed)) fs.copyFileSync(installed, license);
  else
    run(
      win ? "curl.exe" : "curl",
      [
        "-fsSL",
        "--retry",
        "3",
        "https://raw.githubusercontent.com/nodejs/node/" +
          process.version +
          "/LICENSE",
        "-o",
        license,
      ],
      stage,
    );
  if (fs.statSync(license).size < 1000) throw Error("Missing Node license");
  if (!process.env.npm_execpath) throw Error("Run with npm run package:cli");
  run(
    process.execPath,
    [
      process.env.npm_execpath,
      "ci",
      "--omit=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    stage,
  );
  if (win) {
    fs.writeFileSync(
      path.join(stage, "atlas.cmd"),
      '@echo off\r\n"%~dp0runtime\\node.exe" "%~dp0bin\\atlas.js" %*\r\n',
    );
    run("cmd.exe", ["/d", "/c", "atlas.cmd --version"], stage);
    run("tar.exe", ["-a", "-cf", out, "Atlas"], root);
  } else {
    fs.writeFileSync(
      path.join(stage, "atlas"),
      '#!/bin/sh\nset -eu\nself="$0"\nwhile [ -L "$self" ]; do\n  dest=$(readlink "$self")\n  case "$dest" in /*) self="$dest";; *) self="$(dirname "$self")/$dest";; esac\ndone\nbase=$(cd -P "$(dirname "$self")" && pwd)\nexec "$base/runtime/node" "$base/bin/atlas.js" "$@"\n',
      { mode: 0o755 },
    );
    run("./atlas", ["--version"], stage);
    run("tar", ["-czf", out, "Atlas"], root);
  }
  console.log(out);
} finally {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
}
