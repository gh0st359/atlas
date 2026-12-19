import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkFile,
  checkJobs,
  expected,
  manifest,
} from "../scripts/verify-release.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const v = "1.0.0",
  names = expected(v);
function asset(name, content) {
  return {
    name,
    digest: "sha256:" + sha(content),
    size: content.length,
    state: "uploaded",
  };
}
test("release metadata must match each versioned asset and the entire checksum list", () => {
  const sums = names.map((name) => sha(name) + "  " + name + "\n").join("");
  const assets = [
    ...names.map((name) => asset(name, name)),
    asset("SHA256SUMS", sums),
  ];
  const release = { tag_name: "v" + v, assets };
  assert.equal(manifest(v, release), sums);
  assert.throws(() => manifest("1.0.1", release));
  assert.throws(() => manifest(v, { ...release, assets: assets.slice(1) }));
  const inline = {
    ...release,
    assets: assets.slice(0, -1),
    body: "Release\n\n## SHA256SUMS\n\n~~~text\n" + sums + "~~~",
  };
  assert.equal(manifest(v, inline), sums);
  assert.throws(() =>
    manifest(v, {
      ...inline,
      body: inline.body.replace(sha(names[0]), sha("wrong")),
    }),
  );
  assert.throws(() =>
    manifest(v, { ...inline, body: inline.body + inline.body }),
  );
  assert.throws(() =>
    manifest(v, { ...inline, assets: inline.assets.slice(1) }),
  );
  assets[1].digest = "sha256:" + sha("corrupt");
  assert.throws(() => manifest(v, release), /Checksum list/);
});
test("offline download verification rejects partial or renamed files and duplicate hashes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const name = "Atlas-1.0.0-mac-arm64.dmg",
    file = join(dir, name);
  writeFileSync(file, "image");
  const sums = sha("image") + "  " + name + "\r\n";
  assert.equal(await checkFile(file, sums), name);
  await assert.rejects(checkFile(file, sums + sums));
  await assert.rejects(checkFile(file, sums.replace("arm64", "x64")));
  writeFileSync(file, "imag");
  await assert.rejects(checkFile(file, sums), /Checksum mismatch/);
});
test("an unsigned four-platform build never qualifies for publisher distribution", () => {
  const jobs = [
    "macos-latest",
    "macos-15-intel",
    "windows-latest",
    "ubuntu-latest",
  ].map((os) => ({
    name: "package (" + os + ")",
    conclusion: "success",
    steps: [],
  }));
  checkJobs(jobs, false);
  assert.throws(() => checkJobs(jobs, true), /Apple/);
  for (const j of jobs.slice(0, 2))
    j.steps = [
      "Sign and notarize the app and disk image",
      "Verify, mount and launch the app copied from the DMG",
    ].map((name) => ({ name, conclusion: "success" }));
  assert.throws(() => checkJobs(jobs, true), /Authenticode/);
  jobs[2].steps = [
    { name: "Sign and verify Windows packages", conclusion: "success" },
  ];
  checkJobs(jobs, true);
  jobs[1].steps[0].conclusion = "skipped";
  assert.throws(() => checkJobs(jobs, true), /Apple/);
});

test("direct uploads are scoped to an exact draft, source and platform", async () => {
  const { platformFiles, validateDraft } =
    await import("../scripts/draft-upload.mjs");
  const release = {
    name: "Atlas " + v,
    draft: true,
    target_commitish: "abc",
    tag_name: "v" + v,
  };
  validateDraft(release, v, "abc");
  assert.throws(() => validateDraft({ ...release, draft: false }, v, "abc"));
  assert.throws(() => validateDraft(release, v, "other"));
  assert.throws(() => validateDraft(release, "0.1.0", "abc"));
  const all = [
    ["linux", "x64"],
    ["darwin", "arm64"],
    ["darwin", "x64"],
    ["win32", "x64"],
  ].flatMap((args) => platformFiles(v, ...args));
  assert.deepEqual(all.sort(), names);
});

test("preview documentation links to the matching desktop and CLI packages", () => {
  const read = (file) =>
    readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const version = read("docs/releases/current").trim();
  const rows = read("docs/releases/" + version + "-SHA256SUMS")
    .trimEnd()
    .split(/\r?\n/);
  assert.deepEqual(
    rows.map((row) => row.slice(66)),
    expected(version),
  );
  assert.ok(rows.every((row) => /^[0-9a-f]{64}  /.test(row)));
  const required = expected(version).filter(
    (name) => name.includes("-CLI-") || /\.(dmg|exe|AppImage)$/.test(name),
  );
  for (const file of ["README.md", "docs/releases/" + version + ".md"]) {
    const doc = read(file);
    const downloads = Array.from(
      doc.matchAll(
        /\]\(https:\/\/github\.com\/gh0st359\/atlas\/releases\/download\/([^/]+)\/([^)]+)\)/g,
      ),
    );
    for (const [, tag] of downloads) assert.equal(tag, "v" + version, file);
    assert.deepEqual(downloads.map((m) => m[2]).sort(), required, file);
    assert.ok(
      !doc.includes("releases/tag/untagged-"),
      file + " contains a draft-only link",
    );
  }
});
test("local links in the first-run guides and privacy notices resolve from their own folders", () => {
  for (const file of [
    "README.md",
    "PRIVACY.md",
    "SECURITY.md",
    "docs/commands.md",
    "docs/build.md",
    "docs/mac.md",
    "docs/workflows.md",
  ]) {
    const here = new URL("../" + file, import.meta.url);
    for (const [, target] of readFileSync(here, "utf8").matchAll(
      /\]\(([^)\n]+)\)/g,
    )) {
      const link = new URL(target, here);
      if (link.protocol === "file:")
        assert.ok(existsSync(link), file + " links to missing " + target);
    }
  }
});
