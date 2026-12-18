// Read-only release checks. No mutation, publishing or credential output.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const repo = "gh0st359/atlas";
const json = (path) =>
  JSON.parse(
    execFileSync("gh", ["api", "repos/" + repo + "/" + path], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    }),
  );
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

export function expected(v) {
  assert.match(v, /^\d+\.\d+\.\d+$/);
  return [
    ...[
      "linux-x64.tar.gz",
      "linux-x86_64.AppImage",
      "mac-arm64.dmg",
      "mac-arm64.zip",
      "mac-x64.dmg",
      "mac-x64.zip",
      "win-x64.exe",
      "win-x64.zip",
    ].map((name) => "Atlas-" + v + "-" + name),
    ...[
      "darwin-arm64.tar.gz",
      "darwin-x64.tar.gz",
      "linux-x64.tar.gz",
      "win32-x64.zip",
    ].map((name) => "Atlas-CLI-" + v + "-" + name),
  ].sort();
}

export function manifest(v, release) {
  assert.equal(release.tag_name, "v" + v, "Unexpected version");
  const list = release.assets.find((a) => a.name === "SHA256SUMS");
  assert.deepEqual(
    release.assets.map((a) => a.name).sort(),
    list ? [...expected(v), "SHA256SUMS"] : expected(v),
    "Missing, duplicate or unexpected files",
  );
  const assets = new Map(release.assets.map((a) => [a.name, a]));
  for (const a of assets.values()) {
    assert.equal(a.state, "uploaded");
    assert.ok(a.size > 0, a.name + " is empty");
    assert.match(a.digest, /^sha256:[a-f0-9]{64}$/);
  }
  const text = expected(v)
    .map((name) => assets.get(name).digest.slice(7) + "  " + name + "\n")
    .join("");
  if (list) {
    assert.equal(
      list.digest,
      "sha256:" + digest(text),
      "Checksum list does not match uploaded assets",
    );
  } else {
    // If release asset uploads are unavailable, require the complete,
    // byte-for-byte checksum list at the end of the release notes.
    const body = (release.body || "").replaceAll("\r\n", "\n").trimEnd();
    const parts = body.split("\n## SHA256SUMS\n\n");
    assert.equal(parts.length, 2, "Missing or duplicate inline checksum list");
    assert.equal(
      parts[1],
      "~~~text\n" + text + "~~~",
      "Inline checksums do not match uploaded assets",
    );
  }
  return text;
}

export async function checkFile(file, sums) {
  const target = basename(file);
  const rows = sums
    .replaceAll("\r\n", "\n")
    .split("\n")
    .filter((line) => line.slice(66) === target);
  assert.equal(
    rows.length,
    1,
    "Filename must match exactly one package in the trusted manifest",
  );
  const hash = createHash("sha256");
  for await (const buf of createReadStream(file)) hash.update(buf);
  assert.equal(
    hash.digest("hex") + "  " + target,
    rows[0],
    "Checksum mismatch. Do not open this file.",
  );
  return target;
}
export function checkJobs(jobs, requireSigning) {
  const signMac = "Sign and notarize the app and disk image",
    signWin = "Sign and verify Windows packages";
  const passed = (job, label) =>
    job?.steps.some((s) => s.name === label && s.conclusion === "success");
  for (const os of [
    "macos-latest",
    "macos-15-intel",
    "windows-latest",
    "ubuntu-latest",
  ]) {
    const job = jobs.find((j) => j.name === "package (" + os + ")");
    assert.ok(job?.conclusion === "success", "Missing passing build for " + os);
    if (requireSigning) {
      if (os.startsWith("macos")) {
        assert.ok(passed(job, signMac), "Missing Apple notarization on " + os);
        assert.ok(
          passed(job, "Verify, mount and launch the app copied from the DMG"),
          "Missing Gatekeeper verification",
        );
      }
      if (os.startsWith("windows"))
        assert.ok(passed(job, signWin), "Missing Authenticode verification");
    }
  }
}
async function main() {
  const {
    values: { version, build, publisher, file },
  } = parseArgs({
    options: {
      version: { type: "string" },
      build: { type: "string" },
      publisher: { type: "boolean" },
      file: { type: "string" },
    },
  });
  expected(version);
  const sums = new URL(
    "../docs/releases/" + version + "-SHA256SUMS",
    import.meta.url,
  );
  if (file) {
    if (publisher || build) throw Error("Use --file for offline checks only");
    console.log(
      "Verified " + (await checkFile(file, readFileSync(sums, "utf8"))),
    );
    return;
  }
  assert.match(
    build,
    /^\d+$/,
    "Supply the native workflow run ID with --build",
  );
  const path = "actions/runs/" + build,
    run = json(path);
  assert.equal(run.path, ".github/workflows/desktop.yml");
  assert.equal(run.head_branch, "main");
  assert.equal(run.event, "workflow_dispatch");
  assert.equal(run.conclusion, "success");
  const releases = json("releases?per_page=100").filter(
    (r) => r.tag_name === "v" + version,
  );
  assert.equal(
    releases.length,
    1,
    "Expected exactly one release for this version",
  );
  const release = releases[0];
  assert.equal(
    release.target_commitish,
    run.head_sha,
    "Release and native build revisions differ",
  );
  const tag = json("git/ref/tags/v" + version);
  assert.equal(
    tag.object.sha,
    run.head_sha,
    "Git tag and native build revisions differ",
  );
  const text = manifest(version, release);
  assert.equal(
    text,
    readFileSync(sums, "utf8").replaceAll("\r\n", "\n"),
    "Repository checksums differ from GitHub",
  );
  checkJobs(json(path + "/jobs").jobs, publisher);
  console.log(
    "Verified 12 assets, manifest, git tag and four native jobs for " +
      version +
      " (" +
      run.head_sha.slice(0, 8) +
      ").",
  );
  console.log(
    release.draft ? "Unpublished draft" : "Published release",
    release.html_url,
  );
  console.log(
    publisher
      ? "Publisher signing steps passed. Test a browser download on consumer devices before release."
      : "Integrity check only. Run with --publisher to require Apple and Windows signing.",
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await main();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
