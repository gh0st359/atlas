import http from "node:http";
import { timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";
import { enqueue, listMissions, mission, report } from "./missions.js";

// One process serves one workspace. The worker is an independent consumer of
// its persistent queue, so disconnecting a client never retries paid work.
export async function serve(
  root,
  {
    port = 7731,
    model,
    tokens = 30000,
    token = process.env.ATLAS_SERVICE_TOKEN,
  } = {},
) {
  if (typeof token !== "string" || !/^[\x21-\x7e]{32,256}$/.test(token))
    throw Error(
      "Set ATLAS_SERVICE_TOKEN to a random secret of at least 32 characters.",
    );
  if (
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535 ||
    !Number.isSafeInteger(tokens) ||
    tokens < 1 ||
    tokens > 10000000
  )
    throw Error("Invalid port or token limit.");
  const expected = Buffer.from("Bearer " + token);
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 1024,
    perMessageDeflate: false,
  });
  const server = http.createServer({
    maxHeaderSize: 8192,
    requestTimeout: 10000,
    headersTimeout: 5000,
  });
  const host = () => "127.0.0.1:" + server.address()?.port;
  function allowed(req) {
    const header = Buffer.from(req.headers.authorization || "");
    return (
      req.headers.host === host() &&
      !req.headers.origin &&
      !req.headers["sec-fetch-site"] &&
      expected.length === header.length &&
      timingSafeEqual(header, expected)
    );
  }
  const snapshot = () =>
    listMissions(root)
      .slice(0, 100)
      .map(({ id, status, done, total, workflow, created }) => ({
        id,
        status,
        done,
        total,
        workflow,
        created,
      }));
  server.on("request", async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      });
      res.end(JSON.stringify(body));
    };
    if (!allowed(req)) return send(401, { error: "Unauthorized" });
    try {
      if (req.method === "GET") {
        if (req.url === "/v1/missions") return send(200, snapshot());
        const id = /^\/v1\/missions\/([a-f0-9-]{36})$/.exec(req.url)?.[1];
        if (id) {
          const j = mission(root, id);
          return send(200, {
            id,
            status: j.status,
            report: j.status === "done" ? report(j) : undefined,
          });
        }
      }
      if (req.method === "POST" && req.url === "/v1/missions") {
        if (req.headers["content-type"] !== "application/json")
          return send(415, { error: "Expected JSON" });
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 20000) return send(413, { error: "Task too large" });
          chunks.push(chunk);
        }
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (
          !["brief", "investigate", "review", "health", "team"].includes(
            body.workflow,
          ) ||
          Object.keys(body).some((k) => !["workflow", "prompt"].includes(k))
        )
          return send(400, { error: "Use prompt and a read-only workflow." });
        if (
          listMissions(root).filter((j) =>
            ["queued", "running"].includes(j.status),
          ).length >= 12
        )
          return send(429, { error: "Queue full" });
        const job = enqueue(root, {
          prompt: body.prompt,
          workflow: body.workflow,
          models: [model],
          minutes: 20,
          steps: 10,
          tokens,
        });
        return send(202, { id: job.id, status: job.status });
      }
      send(404, { error: "No such operation" });
    } catch {
      send(req.method === "POST" ? 400 : 404, {
        error:
          "Mission unavailable. Check input and local model configuration.",
      });
    }
  });
  server.on("upgrade", (req, socket, head) => {
    if (!allowed(req) || req.url !== "/v1/events" || sockets.clients.size >= 16)
      return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (ws) => {
      ws.on("error", () => ws.terminate());
      ws.on("message", () => ws.close(1008));
      try {
        ws.send(JSON.stringify(snapshot()));
      } catch {
        ws.close(1011);
      }
    });
  });
  let last = "";
  const timer = setInterval(() => {
    if (!sockets.clients.size) return;
    try {
      const data = JSON.stringify(snapshot());
      if (data === last) return;
      last = data;
      for (const ws of sockets.clients)
        if (ws.readyState === 1) {
          if (ws.bufferedAmount > 65536) ws.terminate();
          else ws.send(data);
        }
    } catch {
      for (const ws of sockets.clients) ws.close(1011);
    }
  }, 750);
  timer.unref();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  function close() {
    clearInterval(timer);
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
    server.close();
    server.closeAllConnections();
  }
  return { url: "http://" + host(), close };
}
