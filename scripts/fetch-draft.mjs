// Fetch either the native CLI for the acceptance job or the complete set
// for checksum generation. Never extract or launch unverified bytes.
import { execFileSync } from "node:child_process";
import { mkdirSync, openSync, closeSync, statSync } from "node:fs";
import assert from "node:assert/strict";
import { platformFiles, validateDraft } from "./draft-upload.mjs";
import { expected, checkFile, checkJobs } from "./verify-release.mjs";

const { BUILD, DRAFT_ID, GITHUB_REPOSITORY } = process.env;
assert.equal(GITHUB_REPOSITORY, "gh0st359/atlas");
assert.match(DRAFT_ID, /^\d+$/);
assert.match(BUILD, /^\d+$/);
const base = "repos/" + GITHUB_REPOSITORY + "/";
const api = (path) =>
  JSON.parse(
    execFileSync("gh", ["api", base + path], {
      encoding: "utf8",
      maxBuffer: 4 * 1024 * 1024,
    }),
  );
const path = "actions/runs/" + BUILD;
const run = api(path);
assert.equal(run.path, ".github/workflows/desktop.yml");
assert.equal(run.head_branch, "main");
assert.equal(run.event, "workflow_dispatch");
assert.equal(run.conclusion, "success");
checkJobs(api(path + "/jobs").jobs, false);
const { version } = JSON.parse(
  Buffer.from(
    api("contents/package.json?ref=" + run.head_sha).content,
    "base64",
  ).toString(),
);
const draft = api("releases/" + DRAFT_ID);
validateDraft(draft, version, run.head_sha);
const files = expected(version);
const names =
  process.argv[2] === "cli"
    ? platformFiles(version, process.platform, process.arch).filter((n) =>
        n.startsWith("Atlas-CLI-"),
      )
    : files;
assert.deepEqual(
  draft.assets
    .map((a) => a.name)
    .filter((n) => n !== "SHA256SUMS")
    .sort(),
  files,
);
mkdirSync("packages");
for (const name of names) {
  const asset = draft.assets.find((a) => a.name === name);
  assert.equal(asset.state, "uploaded");
  assert.match(asset.digest, /^sha256:[a-f0-9]{64}$/);
  const file = "packages/" + name;
  const fd = openSync(file, "wx");
  try {
    execFileSync(
      "gh",
      [
        "api",
        "-H",
        "Accept: application/octet-stream",
        base + "releases/assets/" + asset.id,
      ],
      { stdio: ["ignore", fd, "inherit"] },
    );
  } finally {
    closeSync(fd);
  }
  assert.equal(statSync(file).size, asset.size);
  await checkFile(file, asset.digest.slice(7) + "  " + name + "\n");
  console.log("Verified", name, asset.digest);
}
