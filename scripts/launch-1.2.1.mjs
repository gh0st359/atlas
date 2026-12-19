// One release, one immutable tag and one existing draft. Never change visibility,
// create another tag, replace package bytes, or publish a different revision.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { validateDraft } from "./draft-upload.mjs";
import { checkJobs, manifest } from "./verify-release.mjs";

const repo = "gh0st359/atlas";
const version = "1.2.1";
const revision = "39924625af80d19d7e0ac02c21b87f7674dd0e39";
const native = 50387068767;
const draft = 488467730;
const sums = "docs/releases/1.2.1-SHA256SUMS";
const notes = "docs/releases/1.2.1.md";
const read = (file) => readFileSync(file, "utf8");
const run = (bin, ...args) =>
  execFileSync(bin, args, { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
const git = (...args) => run("git", ...args).trimEnd();

function api(path, method = "GET", body) {
  const raw = execFileSync(
    "gh",
    [
      "api",
      "-H",
      "X-GitHub-Api-Version: 2026-03-10",
      "-X",
      method,
      "repos/" + repo + (path ? "/" + path : ""),
      ...(body ? ["--input", "-"] : []),
    ],
    {
      input: body ? JSON.stringify(body) : undefined,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  return raw.trim() ? JSON.parse(raw) : null;
}

export function checkTarget(repository, tag, release) {
  assert.equal(repository.full_name, repo);
  assert.equal(repository.visibility, "public", "Atlas must be public first");
  assert.equal(repository.default_branch, "main");
  assert.equal(tag.object.type, "commit");
  assert.equal(tag.object.sha, revision);
  assert.equal(release.id, draft);
  assert.equal(release.target_commitish, revision);
  assert.equal(release.tag_name, "v" + version);
  assert.equal(release.prerelease, true);
  if (release.draft) validateDraft(release, version, revision);
}

export function checkRun(info, workflow, sha) {
  assert.equal(info.path, ".github/workflows/" + workflow + ".yml");
  assert.equal(info.event, "workflow_dispatch");
  assert.equal(info.head_branch, "main");
  assert.equal(info.head_sha, sha);
}

function target() {
  const release = api("releases/" + draft);
  checkTarget(api(""), api("git/ref/tags/v" + version), release);
  return release;
}
async function monitor(id, workflow, sha, minAttempt = 1) {
  assert.ok(Number.isSafeInteger(id));
  console.log("Checking https://github.com/" + repo + "/actions/runs/" + id);
  for (;;) {
    const info = api("actions/runs/" + id);
    checkRun(info, workflow, sha);
    if (info.run_attempt >= minAttempt && info.status === "completed") {
      assert.equal(info.conclusion, "success", workflow + " did not pass");
      return id;
    }
    await wait(20000);
  }
}
async function dispatch(workflow, inputs) {
  const head = git("rev-parse", "HEAD");
  assert.equal(
    api("git/ref/heads/main").object.sha,
    head,
    "main changed during release",
  );
  const { workflow_run_id: id } = api(
    "actions/workflows/" + workflow + ".yml/dispatches",
    "POST",
    { ref: "main", inputs },
  );
  return monitor(id, workflow, head);
}
function commit(files, message) {
  git("add", "--", ...files);
  if (!git("diff", "--cached", "--name-only")) return;
  git("diff", "--cached", "--check");
  git(
    "-c",
    "user.name=github-actions[bot]",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "-m",
    message,
    "--",
    ...files,
  );
  git("push", "origin", "HEAD:refs/heads/main");
}

export function updateReadme(text) {
  return text
    .replace(/^\*\*Packaged preview · 1\.2\.0\*\*.*\n\n/m, "")
    .replace(
      "In the 1.2.1 source preview, open a trusted workspace and choose",
      "In a trusted workspace, choose",
    )
    .replaceAll("1.2.0", "1.2.1");
}
async function main() {
  assert.equal(process.env.GITHUB_REPOSITORY, repo);
  assert.equal(process.env.GITHUB_REF, "refs/heads/main");
  assert.ok(
    ["public", "workflow_dispatch"].includes(process.env.GITHUB_EVENT_NAME),
  );
  const release = target();
  if (!release.draft) {
    assert.equal(manifest(version, release), read(sums));
    return;
  }
  assert.equal(git("rev-parse", "v" + version), revision);
  assert.equal(JSON.parse(read("package.json")).version, version);
  assert.equal(read("docs/releases/current").trim(), "1.2.0");
  assert.equal(git("status", "--porcelain"), "");
  const body =
    git("show", revision + ":" + notes) +
    "\n\n[Support Atlas on Ko-fi](https://ko-fi.com/henryhilf)\n";
  const build = api("actions/runs/" + native);
  checkRun(build, "desktop", revision);
  let attempt = build.run_attempt;
  if (build.status === "completed" && build.conclusion !== "success") {
    assert.equal(build.conclusion, "failure");
    api("actions/runs/" + native + "/rerun-failed-jobs", "POST");
    attempt++;
  }
  await monitor(native, "desktop", revision, attempt);
  checkJobs(api("actions/runs/" + native + "/jobs").jobs, false);
  const inputs = { run_id: String(native), draft_id: String(draft) };
  const archive = await dispatch("archive", inputs);
  const cli = await dispatch("distribution", { ...inputs, sequoia: true });
  const text = manifest(version, target());
  if (existsSync(sums)) assert.equal(read(sums), text);
  else writeFileSync(sums, text, { flag: "wx" });
  commit([sums], "Pin verified Atlas 1.2.1 package checksums");
  const mac = await dispatch("mac-download", { version, sequoia: true });
  const verify = () =>
    console.log(
      run(
        "node",
        "scripts/verify-release.mjs",
        "--version",
        version,
        "--build",
        String(native),
      ),
    );
  verify();
  const current = target();
  assert.ok(current.draft);
  assert.equal(manifest(version, current), text);
  assert.equal(api("git/ref/heads/main").object.sha, git("rev-parse", "HEAD"));
  const update = (file, change) => writeFileSync(file, change(read(file)));
  update("README.md", updateReadme);
  update("SECURITY.md", (s) => s.replaceAll("1.2.0", "1.2.1"));
  update("docs/mac.md", (s) =>
    s.replace("**Atlas 1.2.0 uses", "**Atlas 1.2.1 uses"),
  );
  writeFileSync(notes, body);
  writeFileSync("docs/releases/current", version + "\n");
  const link = (name, id) =>
    "[" + name + "](https://github.com/" + repo + "/actions/runs/" + id + ")";
  update("docs/verification.md", (s) =>
    s
      .replace(
        "## Version 1.2.1 · Source preview",
        "## Version 1.2.1 · Early access",
      )
      .replace(
        /^The \[native jobs\].*$/m,
        [
          link("Native builds", native),
          link("Verified packages", archive),
          link("CLI checks", cli),
          link("Apple Silicon download and local installation", mac),
          "[Checksums](releases/1.2.1-SHA256SUMS)",
        ].join(" · ") +
          "\n\nAll four native builds passed on retry. Mac builds are ad-hoc signed without notarization. Windows builds lack publisher signatures.",
      ),
  );
  run("node", "--test", "test/release.test.js");
  git("diff", "--check");
  const result = api("releases/" + draft, "PATCH", {
    name: "Atlas 1.2.1 · Early access",
    tag_name: "v" + version,
    target_commitish: revision,
    body,
    draft: false,
    prerelease: true,
    make_latest: "false",
  });
  assert.equal(result.draft, false);
  assert.equal(result.prerelease, true);
  verify();
  commit(
    [
      "README.md",
      "SECURITY.md",
      "docs/mac.md",
      "docs/verification.md",
      notes,
      "docs/releases/current",
    ],
    "Point Atlas downloads to the verified 1.2.1 preview",
  );
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main();
