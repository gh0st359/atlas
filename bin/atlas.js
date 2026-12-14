#!/usr/bin/env node
import pkg from "../package.json" with { type: "json" };

// Keep the startup probe independent of provider, compiler and GUI imports.
if (
  process.argv.length === 3 &&
  ["--version", "-v"].includes(process.argv[2])
) {
  console.log("atlas " + pkg.version);
} else {
  await import("./cli.js");
}
