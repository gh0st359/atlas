// Opt-in path for private native builds without an Actions artifact copy.
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { expected } from "./verify-release.mjs";

export function validateDraft(release, version, revision) {
  assert.equal(release.draft, true, "Expected an unpublished draft");
  assert.equal(
    release.target_commitish,
    revision,
    "Draft targets another revision",
  );
  assert.equal(release.tag_name, "v" + version);
  assert.equal(release.name, "Atlas " + version);
}
export function platformFiles(version, platform, arch) {
  const os = { linux: "linux", darwin: "mac", win32: "win" }[platform];
  assert.ok(os);
  const names = expected(version).filter(
    (name) =>
      name.startsWith(
        "Atlas-CLI-" + version + "-" + platform + "-" + arch + ".",
      ) ||
      (name.startsWith("Atlas-" + version + "-" + os + "-") &&
        (platform === "linux"
          ? arch === "x64"
          : name.includes("-" + arch + "."))),
  );
  assert.equal(names.length, 3, "Unexpected native platform");
  return names;
}
async function upload() {
  const { DRAFT_ID, GH_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF } =
    process.env;
  assert.equal(GITHUB_REPOSITORY, "gh0st359/atlas");
  assert.equal(GITHUB_REF, "refs/heads/main");
  assert.match(DRAFT_ID, /^\d+$/);
  assert.match(GITHUB_SHA, /^[a-f0-9]{40}$/);
  assert.ok(GH_TOKEN);
  const headers = { Authorization: "Bearer " + GH_TOKEN };
  const endpoint = "/repos/" + GITHUB_REPOSITORY + "/releases/" + DRAFT_ID;
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  const names = platformFiles(version, process.platform, process.arch);
  const local = readdirSync("release").filter((f) =>
    /\.(exe|AppImage|zip|tar\.gz|dmg)$/.test(f),
  );
  assert.deepEqual(local.sort(), names);
  for (const name of names) {
    const response = await fetch("https://api.github.com" + endpoint, {
      headers,
    });
    assert.ok(response.ok, "Cannot inspect draft (" + response.status + ")");
    const release = await response.json();
    validateDraft(release, version, GITHUB_SHA);
    const body = readFileSync("release/" + name);
    assert.ok(body.length > 0);
    const digest = "sha256:" + createHash("sha256").update(body).digest("hex");
    let asset = release.assets.find((a) => a.name === name);
    if (!asset) {
      const sent = await fetch(
        "https://uploads.github.com" +
          endpoint +
          "/assets?name=" +
          encodeURIComponent(name),
        {
          headers: { ...headers, "Content-Type": "application/octet-stream" },
          body,
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(300000),
        },
      );
      assert.ok(
        sent.ok,
        "Upload failed for " + name + " (" + sent.status + ")",
      );
      asset = await sent.json();
    }
    assert.equal(asset.state, "uploaded");
    assert.equal(asset.size, body.length);
    assert.equal(
      asset.digest,
      digest,
      "Refusing a different build for " + name,
    );
    console.log(name, digest);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await upload();
