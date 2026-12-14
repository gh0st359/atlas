import fs from "node:fs";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { resolveFile, read, applySet } from "./files.js";
import { fresh } from "./store.js";
import { createTwoFilesPatch } from "diff";
export const office = (name) => /\.(pdf|docx|xlsx|pptx)$/i.test(name);
export async function extract(root, name, signal) {
  if (!office(name)) return read(root, name);
  signal?.throwIfAborted();
  const file = resolveFile(root, name);
  const info = fs.statSync(file);
  if (!info.isFile() || info.size > 16000000)
    throw Error("Choose a document under 16 MB.");
  const bytes = new Uint8Array(fs.readFileSync(file));
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./document-worker.js", import.meta.url),
      {
        workerData: {
          format: path.extname(name).slice(1).toLowerCase(),
          bytes,
        },
        transferList: [bytes.buffer],
        resourceLimits: { maxOldGenerationSizeMb: 300 },
      },
    );
    const abort = () => finish(Error("Reading stopped or timed out"));
    const timer = setTimeout(abort, 25000);
    let ended = false;
    function finish(error, data) {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(data);
    }
    worker.once("message", ({ text, error }) =>
      finish(error ? Error(error) : null, text),
    );
    worker.once("error", finish);
    worker.once("exit", abort);
    signal?.addEventListener("abort", abort, { once: true });
  });
}
export async function saveText(root, name, before, after) {
  if (
    office(name) ||
    typeof after !== "string" ||
    Buffer.byteLength(after) > 1048576 ||
    after.includes("\0") ||
    !/\.[a-zA-Z0-9]+$/.test(name)
  )
    throw Error(
      "Use a text filename with an extension and up to 1 MiB of text.",
    );
  if (before === after) throw Error("No changes to save");
  if (read(root, name, true) !== before)
    throw Error("File changed on disk. Save a copy with a new name.");
  const patch = createTwoFilesPatch(
    "a/" + name,
    "b/" + name,
    before || "",
    after,
    "",
    "",
    { timeout: 900 },
  );
  if (!patch || patch.length > 500000) throw Error("Diff too large for undo");
  const s = fresh(root);
  s.title = "Edit · " + name;
  s.messages.push({ role: "notice", text: "Saved " + name + " in Workbench." });
  await applySet(s, [{ name, before, after, patch }]);
  return s.id;
}
export async function exportWord(root, name, content) {
  if (!/\.docx$/i.test(name) || !content.trim() || content.length > 500000)
    throw Error("Choose a new .docx filename and up to 500,000 characters.");
  const target = resolveFile(root, name);
  const { zipSync, strToU8 } = await import("fflate");
  const escape = (s) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replace(/[\u0000-\u0008\u000b-\u001f]/g, "");
  const lines = content.split(/\r?\n/).map((line) => {
    const heading = /^#{1,6} /.test(line);
    return (
      "<w:p><w:r>" +
      (heading ? '<w:rPr><w:b/><w:sz w:val="32"/></w:rPr>' : "") +
      '<w:t xml:space="preserve">' +
      escape(line.replace(/^#{1,6} /, "")) +
      "</w:t></w:r></w:p>"
    );
  });
  const archive = zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        lines.join("") +
        "</w:body></w:document>",
    ),
  });
  if (resolveFile(root, name) !== target) throw Error("Path changed.");
  fs.writeFileSync(target, archive, { flag: "wx", mode: 0o600 });
  return name;
}
