import { createRequire } from "node:module";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  scryptSync,
} from "node:crypto";
import { home, hash } from "./store.js";

// The registry lists metadata only. Resolve a secret on first use of one endpoint.
const localRequire = createRequire(import.meta.url);
function account(id, url) {
  return hash(JSON.stringify([home, id, url || ""]));
}
function native(id, url, fn) {
  try {
    const { Entry } = localRequire("@napi-rs/keyring");
    return fn(
      new Entry("dev.gh0st359.atlas", account(id, url), {
        linux: { store: "secret-service" },
      }),
    );
  } catch {
    throw Error(
      "Credential store unavailable for " +
        id +
        ". Unlock the OS keychain or use a provider environment variable. For headless storage set ATLAS_VAULT_KEY.",
    );
  }
}
function derive(salt) {
  const pass = process.env.ATLAS_VAULT_KEY;
  if (!pass || pass.length < 16)
    throw Error("ATLAS_VAULT_KEY must contain at least 16 characters.");
  return scryptSync(pass, salt, 32);
}
function binding(id, url) {
  return Buffer.from(JSON.stringify([id, url || ""]));
}
export function protect(id, url, key) {
  if (process.env.ATLAS_VAULT_KEY) {
    const salt = randomBytes(16),
      iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", derive(salt), iv);
    cipher.setAAD(binding(id, url));
    const encrypted = Buffer.concat([
      cipher.update(key, "utf8"),
      cipher.final(),
    ]);
    return {
      store: "vault",
      blob: Buffer.concat([salt, iv, cipher.getAuthTag(), encrypted]).toString(
        "base64",
      ),
    };
  }
  native(id, url, (e) => e.setPassword(key));
  return { store: "keychain" };
}
export function reveal(p) {
  const secret = p.secret;
  delete p.secret;
  if (p.key || !secret) return p;
  if (typeof secret === "string") p.key = secret;
  else if (secret.store === "keychain")
    p.key = native(p.id, p.baseUrl, (e) => e.getPassword());
  else if (secret.store === "vault") {
    const blob = Buffer.from(secret.blob, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      derive(blob.subarray(0, 16)),
      blob.subarray(16, 28),
    );
    decipher.setAAD(binding(p.id, p.baseUrl));
    decipher.setAuthTag(blob.subarray(28, 44));
    try {
      p.key = Buffer.concat([
        decipher.update(blob.subarray(44)),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      throw Error(
        "Could not unlock " +
          p.id +
          ". Check ATLAS_VAULT_KEY and the provider endpoint.",
      );
    }
  }
  if (!p.key) throw Error("Missing credential. Reconnect " + p.name + ".");
  return p;
}
export function forget(id, url, secret) {
  if (secret?.store === "keychain") native(id, url, (e) => e.deletePassword());
}
