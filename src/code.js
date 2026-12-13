import { Worker } from "node:worker_threads";
import { fresh, hash } from "./store.js";
import { applySet, clip } from "./files.js";
export function code(root, request, signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./compiler.js", import.meta.url), {
      workerData: { root, request },
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 570 },
    });
    let done = false;
    function finish(err, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate().catch(() => {});
      if (err) reject(err);
      else resolve(value);
    }
    const abort = () => finish(Error("Analysis cancelled"));
    const timer = setTimeout(
      () => finish(Error("Analysis timed out. Open a smaller folder.")),
      45000,
    );
    signal?.addEventListener("abort", abort, { once: true });
    worker.once("message", ({ error, value }) =>
      finish(error ? Error(error) : null, value),
    );
    worker.once("error", (err) => finish(err));
    worker.once("exit", () => finish(Error("Compiler stopped unexpectedly")));
  });
}
export function preview(report) {
  if (!report.edits) return report;
  return {
    ...report,
    stamp: hash(JSON.stringify(report.edits)),
    edits: report.edits.map(({ name, patch }) => ({ name, patch })),
  };
}
export async function acceptRename(root, report) {
  if (report.action !== "rename") throw Error("Request a rename first.");
  const session = fresh(root);
  session.title = "Rename " + report.previous + " → " + report.next;
  session.messages.push(
    { role: "user", text: session.title },
    {
      role: "notice",
      text:
        "Updated " +
        report.occurrences +
        " references across " +
        report.edits.length +
        " files. Review the changes in Activity.",
    },
  );
  await applySet(session, report.edits);
  return session;
}
export function describe(report) {
  const location = (p) => p.file + ":" + p.line + ":" + p.column;
  if (report.symbols)
    return (
      report.symbols
        .map((s) => location(s) + "  " + s.kind + " " + s.name)
        .join("\n") || "No matching symbols"
    );
  if (report.diagnostics)
    return (
      report.diagnostics
        .map((d) => location(d) + "  TS" + d.code + " " + d.message)
        .join("\n") || "No diagnostics in analyzed sources"
    );
  const show = (items) =>
    items.map((p) => location(p) + "  " + p.text.trim()).join("\n") ||
    "None in workspace";
  if (report.edits) return report.edits.map((e) => e.patch).join("\n");
  return [
    report.signature,
    report.documentation,
    "Definitions",
    show(report.definitions),
    "References",
    show(report.references),
  ]
    .filter(Boolean)
    .join("\n");
}
export function parseCode(args) {
  const [action = "symbols", where, name] = args;
  if (action === "symbols") return { action, query: args.slice(1).join(" ") };
  if (action === "diagnostics") return { action, file: where };
  const pos = where?.match(/^(.+):(\d+):(\d+)$/);
  if (
    !pos ||
    !["inspect", "rename"].includes(action) ||
    (action === "rename" && !name)
  )
    throw Error(
      "Use atlas code symbols [query], diagnostics [file], inspect file:line:column or rename file:line:column newName [--apply]",
    );
  return { action, file: pos[1], line: +pos[2], column: +pos[3], name };
}
