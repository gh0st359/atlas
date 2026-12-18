import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  checkTarget,
  checkRun,
  updateReadme,
} from "../scripts/launch-1.2.1.mjs";

const repo = {
  full_name: "gh0st359/atlas",
  visibility: "public",
  default_branch: "main",
};
const sha = "39924625af80d19d7e0ac02c21b87f7674dd0e39";
const tag = { object: { type: "commit", sha } };
const preview = {
  id: 488467730,
  tag_name: "v1.2.1",
  target_commitish: sha,
  name: "Atlas 1.2.1",
  draft: true,
  prerelease: true,
};

test("the preview launcher only accepts public Atlas and its exact tagged draft", () => {
  checkTarget(repo, tag, preview);
  for (const change of [
    { visibility: "private" },
    { visibility: "internal" },
    { full_name: "someone/atlas" },
    { default_branch: "test" },
  ]) {
    assert.throws(() => checkTarget({ ...repo, ...change }, tag, preview));
  }
  assert.throws(() =>
    checkTarget(repo, { object: { type: "commit", sha: "other" } }, preview),
  );
  for (const change of [
    { tag_name: "v1.2.2" },
    { target_commitish: "main" },
    { id: 2 },
    { prerelease: false },
    { name: "replacement" },
  ]) {
    assert.throws(() => checkTarget(repo, tag, { ...preview, ...change }));
  }
});
test("release jobs must match the workflow, event, branch and selected commit", () => {
  const job = {
    path: ".github/workflows/desktop.yml",
    head_branch: "main",
    event: "workflow_dispatch",
    head_sha: sha,
  };
  checkRun(job, "desktop", sha);
  for (const change of [
    { path: ".github/workflows/other.yml" },
    { event: "pull_request" },
    { head_branch: "dev" },
    { head_sha: "newer" },
  ]) {
    assert.throws(() => checkRun({ ...job, ...change }, "desktop", sha));
  }
});
test("promoting the preview keeps eight versioned links and the signing warnings", () => {
  const current = readFileSync(
    new URL("../README.md", import.meta.url),
    "utf8",
  );
  if (!current.includes("Get Atlas 1.2.")) return;
  const next = updateReadme(current);
  assert.equal((next.match(/releases\/download\/v1\.2\.1\//g) || []).length, 8);
  assert.doesNotMatch(next, /1\.2\.0|1\.2\.1 source preview/);
  assert.match(next, /Apple notarization/);
  assert.match(next, /publisher signature/);
  assert.equal(updateReadme(next), next);
});
