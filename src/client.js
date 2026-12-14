import WebSocket from "ws";
export function atlasClient({
  port = 7731,
  token = process.env.ATLAS_SERVICE_TOKEN,
} = {}) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !token)
    throw Error("Supply a local port and API token.");
  const host = "127.0.0.1:" + port;
  const headers = {
    authorization: "Bearer " + token,
    "content-type": "application/json",
  };
  async function request(path, body) {
    const res = await fetch("http://" + host + "/v1/missions" + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body && JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!res.ok) throw Error(data.error);
    return data;
  }
  return {
    list: () => request(""),
    show: (id) => request("/" + encodeURIComponent(id)),
    queue: (prompt, workflow = "brief") => request("", { prompt, workflow }),
    watch: (onChange, onError = () => {}) => {
      const socket = new WebSocket("ws://" + host + "/v1/events", { headers });
      socket.on("error", onError);
      socket.on("message", (data) => onChange(JSON.parse(data)));
      return () => socket.close();
    },
  };
}
