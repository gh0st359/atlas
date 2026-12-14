import path from "node:path";
import fs from "node:fs";
const paths = {
  linux: "linux-unpacked/atlas",
  win32: "win-unpacked/Atlas.exe",
  darwin:
    (process.arch === "arm64" ? "mac-arm64" : "mac") +
    "/Atlas.app/Contents/MacOS/Atlas",
};
const binary =
  process.env.ATLAS_EXEC || path.resolve("release", paths[process.platform]);
fs.accessSync(binary, fs.constants.X_OK);
process.env.ATLAS_EXEC = binary;
await import("../test/desktop.js");
