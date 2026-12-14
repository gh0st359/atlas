const rpc = require("vscode-jsonrpc/node");
const c = rpc.createMessageConnection(
  new rpc.StreamMessageReader(process.stdin),
  new rpc.StreamMessageWriter(process.stdout),
);
let doc;
c.onRequest("initialize", () => ({ capabilities: { hoverProvider: true } }));
c.onNotification("textDocument/didOpen", (p) => {
  doc = p.textDocument;
});
c.onRequest("textDocument/hover", (p) => ({
  contents: doc.languageId + " " + doc.text + " " + p.position.character,
}));
c.listen();
