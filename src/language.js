import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { config } from "./store.js";
import { read, resolveFile } from "./files.js";
export async function language(root, { action, file, line, column }, signal) {
  if (!["hover", "references", "definition", "documentSymbol"].includes(action))
    throw Error("Choose hover, definition, references or documentSymbol");
  const ext = path.extname(file).slice(1).toLowerCase(),
    servers = config().languageServers || {};
  if (!Object.hasOwn(servers, ext))
    throw Error(
      "Configure a trusted language server for ." +
        ext +
        " in your Atlas profile.",
    );
  const server = servers[ext],
    uri = pathToFileURL(resolveFile(root, file)).href,
    text = read(root, file);
  if (![line, column].every((v) => Number.isInteger(v) && v >= 1))
    throw Error("Use a 1-based line and column");
  const rpc = createRequire(import.meta.url)("vscode-jsonrpc/node");
  const timeout = AbortSignal.timeout(30000);
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout;
  stop.throwIfAborted();
  const proc = spawn(server.command, server.args || [], {
    cwd: root,
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const conn = rpc.createMessageConnection(
    new rpc.StreamMessageReader(proc.stdout),
    new rpc.StreamMessageWriter(proc.stdin),
  );
  let abort;
  const finished = new Promise((_, reject) => {
    abort = () => reject(Error("Language query stopped or timed out"));
    stop.addEventListener("abort", abort, { once: true });
    proc.once("error", reject);
    proc.once("exit", () => reject(Error("Language server stopped.")));
  });
  conn.onRequest("workspace/configuration", (params) =>
    params.items.map(() => null),
  );
  conn.onRequest("client/registerCapability", () => null);
  conn.listen();
  async function query() {
    const rootUri = pathToFileURL(root).href;
    await conn.sendRequest("initialize", {
      processId: process.pid,
      rootUri,
      workspaceFolders: [{ uri: rootUri, name: path.basename(root) }],
      capabilities: {
        textDocument: { hover: { contentFormat: ["plaintext", "markdown"] } },
      },
      initializationOptions: server.initializationOptions,
    });
    await conn.sendNotification("initialized", {});
    await conn.sendNotification("textDocument/didOpen", {
      textDocument: {
        uri,
        text,
        version: 1,
        languageId: server.languageId || ext,
      },
    });
    const result = await conn.sendRequest("textDocument/" + action, {
      textDocument: { uri },
      position: { line: line - 1, character: column - 1 },
      context: { includeDeclaration: true },
    });
    return result ?? [];
  }
  try {
    return await Promise.race([query(), finished]);
  } finally {
    stop.removeEventListener("abort", abort);
    conn.dispose();
    proc.kill();
  }
}
