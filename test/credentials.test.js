import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "atlas-credential-"));
process.env.ATLAS_HOME = dir;
delete process.env.ATLAS_VAULT_KEY;
const { lockKeychain, clearCredentials, reuseKeychain, reveal } =
  await import("../src/credentials.js");
const { connect, disconnect, lookup, removeTemporary, catalog } =
  await import("../src/models.js");
const { config, configure } = await import("../src/store.js");
const require = createRequire(import.meta.url);
const keyring = require.resolve("@napi-rs/keyring");
const saved = new Map();
let reads = 0,
  writes = 0;
class TestEntry {
  constructor(service, account) {
    this.id = service + account;
  }
  getPassword() {
    reads++;
    return saved.get(this.id);
  }
  setPassword(value) {
    writes++;
    saved.set(this.id, value);
  }
  deletePassword() {
    saved.delete(this.id);
  }
}
require.cache[keyring] = { exports: { Entry: TestEntry }, loaded: true };
after(() => {
  clearCredentials();
  delete require.cache[keyring];
  fs.rmSync(dir, { force: true, recursive: true });
});
test("desktop reuses successful Keychain access only for the same profile, endpoint and key revision", () => {
  const id = "testkeychain",
    baseUrl = "https://example.test/v1",
    model = "first";
  const selected = id + "/" + model;
  const before = reads;
  reuseKeychain();
  connect({ id, model, baseUrl, key: "stored-secret" });
  assert.equal(lookup(selected).key, "stored-secret");
  assert.equal(reads, before);
  lockKeychain();
  assert.equal(lookup(selected).key, "stored-secret");
  assert.equal(lookup(id + "/second").key, "stored-secret");
  assert.equal(reads, before + 1);
  assert.throws(
    () =>
      reveal({ id, baseUrl: "https://example.org", secret: config().keys[id] }),
    /Missing credential/,
  );
  configure((c) => {
    c.keys[id].revision = "rotated-in-another-client";
  });
  assert.equal(lookup(selected).key, "stored-secret");
  assert.equal(reads, before + 3);
  connect({ id, model, key: "replacement" });
  assert.equal(lookup(selected).key, "replacement");
  connect({ id, model, key: "one-session", sessionOnly: true });
  assert.equal(lookup(selected).key, "one-session");
  removeTemporary(id);
  assert.equal(lookup(selected).key, "replacement");
  assert.equal(JSON.stringify(config()).includes("replacement"), false);
  const record = config().keys[id];
  disconnect(id);
  assert.throws(
    () => reveal({ id, baseUrl, secret: record }),
    /Missing credential/,
  );
});
test("session-only keys skip storage and never travel in provider metadata", () => {
  const id = "temporaryfixture",
    baseUrl = "https://example.test/v1/",
    model = "demo";
  const selected = id + "/" + model;
  const before = [reads, writes];
  connect({
    id,
    baseUrl,
    model,
    key: "synthetic-temporary",
    sessionOnly: true,
  });
  assert.equal(lookup(selected).key, "synthetic-temporary");
  assert.equal(catalog().providers.find((p) => p.id === id).temporary, true);
  assert.equal(config().keys[id], undefined);
  assert.equal(
    JSON.stringify([catalog(), config()]).includes("synthetic-temporary"),
    false,
  );
  const other = reveal({ id, baseUrl: "https://other.test" });
  assert.equal(other.key, undefined);
  clearCredentials();
  assert.throws(() => lookup(selected), /connect/);
  assert.deepEqual([reads, writes], before);
  disconnect(id);
});
