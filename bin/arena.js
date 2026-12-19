import {
  verifyCandidate,
  compete,
  review,
  history,
  applyCandidate,
} from "../src/arena.js";
import { catalog } from "../src/models.js";

export async function arenaCLI(
  root,
  argv,
  o,
  { say, clean, patch, blue, strong, dim, signal, ask },
) {
  const [op, ref, num] = argv;
  const json = (value) => say(JSON.stringify(value));
  const print = (...args) => say(...args.map((s) => clean(s)));
  function resolve() {
    const matches = history(root).filter((r) => r.id.startsWith(ref || ""));
    if (matches.length !== 1)
      throw Error("Choose a unique run ID with atlas arena list");
    return matches[0].id;
  }
  function summary(data, full = false) {
    say(
      "\n" +
        blue("  Arena  ") +
        strong(data.id.slice(0, 8)) +
        "   " +
        clean(data.prompt.slice(0, 100)),
    );
    if (data.baseline)
      say(
        dim(
          "  Baseline · " +
            (data.baseline.passed ? "passed" : "failed") +
            "   " +
            clean(data.check),
        ),
      );
    for (const lane of data.lanes) {
      if (full && num && lane.number !== Number(num)) continue;
      const col = "  " + lane.number + "  " + lane.strategy.padEnd(13);
      say(
        strong(col) +
          (lane.status === "passed"
            ? blue("passed".padEnd(12))
            : lane.status.padEnd(12)) +
          clean(lane.model) +
          "   " +
          dim(
            lane.edits.length +
              (lane.edits.length === 1 ? " file · " : " files · ") +
              lane.tokens.toLocaleString() +
              " tokens · " +
              (lane.elapsed / 1000).toFixed(1) +
              "s",
          ),
      );
      if (lane.verification)
        print("     Repeated checks · " + lane.verification.check);
      if (lane.reduced) say(blue("     Smaller patch verified"));
      if (lane.error) print("     " + lane.error);
      if (full) {
        if (lane.answer) print("\n" + lane.answer);
        for (const check of lane.checks)
          print("\n" + (check.label ? check.label + "\n" : "") + check.output);
        for (const edit of lane.edits) say(patch(edit.patch));
      }
    }
    if (data.applied) say(dim("  Applied in session " + data.applied.session));
    else
      say(
        dim(
          "\n  atlas arena show " +
            data.id.slice(0, 8) +
            " [number]    ·    atlas arena apply " +
            data.id.slice(0, 8) +
            " <number>",
        ),
      );
  }
  if (op === "list") {
    const runs = history(root);
    if (o.json) return json(runs);
    for (const r of runs) print(r.id + "  " + r.prompt);
    return;
  }
  if (op === "show") {
    const data = review(root, resolve());
    return o.json ? json(data) : summary(data, true);
  }
  if (op === "apply") {
    const id = resolve();
    if (!ref || !num) throw Error("Usage: atlas arena apply <id> <number>");
    const session = await applyCandidate(root, id, Number(num));
    return o.json
      ? json({ type: "applied", session: session.id })
      : print(
          "Applied " +
            session.changes.length +
            (session.changes.length === 1 ? " file" : " files") +
            ". Resume with atlas -r " +
            session.id.slice(0, 8) +
            " and use /undo to restore the set.",
        );
  }
  if (!op)
    throw Error(
      'Usage: atlas arena "task" [-m provider/model ...] [--check "npm test"] [--repairs 1]',
    );
  if (op === "verify" && (!num || !ref || !o.check?.trim()))
    throw Error('Usage: atlas arena verify ID N --check "node --test"');
  const models = o.model || [catalog().selected, catalog().selected];
  const repair = o["repair-file"]
    ? {
        file: o["repair-file"],
        trials: Number(o.trials ?? 12),
        line: o.line == null ? undefined : Number(o.line),
      }
    : undefined;
  if (repair && !o.check?.trim()) throw Error("Local repair requires --check");
  if (o.check && !o["trust-check"]) {
    if (!ask)
      throw Error(
        "Checks execute generated code with your account permissions. Review the command and explicitly opt in with --trust-check.",
      );
    print(
      "Run this command on the baseline and generated code with your account permissions?\n" +
        o.check,
    );
    if (op === "verify")
      print(
        "Runs the baseline and staged patch twice each, in separate copies.",
      );
    if (repair)
      print(
        "Local repair can run up to " +
          repair.trials +
          " trials plus baseline and repeat checks.",
      );
    if (!/^y(es)?$/i.test(await ask("Allow checks and retries? [y/N] ")))
      return;
  }
  if (op === "verify") {
    const result = await verifyCandidate(root, resolve(), Number(num), {
      check: o.check,
      trusted: true,
      signal,
    });
    if (o.json) json(result);
    else summary(result, true);
    if (result.lanes.find((l) => l.number === Number(num)).status !== "passed")
      process.exitCode = 2;
    return;
  }
  const count = models.length + (repair ? 1 : 0);
  if (!o.json)
    say(
      blue("  ◢◤  ") +
        strong("Arena") +
        dim(
          "   " +
            count +
            (count === 1 ? " candidate" : " candidates") +
            "   ·   review before applying",
        ),
    );
  const states = new Map();
  const emit = (e) => {
    if (o.json) return json(e);
    if (e.type === "arena")
      say(dim("  " + e.stage + "  ·  " + e.run.id.slice(0, 8)));
    if (e.type === "lane") {
      const l = e.lane,
        last = l.actions.at(-1);
      if (l.local && l.status === "checking") {
        print("  " + l.number + "  " + last.detail);
        return;
      }
      if (
        l.status === "thinking" ||
        (states.get(l.number) === l.status && l.status !== "working")
      )
        return;
      states.set(l.number, l.status);
      say(
        blue("  " + l.number + " ") +
          l.strategy.padEnd(13) +
          clean(
            l.status === "working" ? last.name + "  " + last.detail : l.status,
          ),
      );
    }
  };
  const data = await compete(root, {
    prompt: argv.join(" "),
    models,
    repair,
    check: o.check,
    salvage: o.salvage,
    steps: o.steps === undefined ? null : Number(o.steps),
    repairs: Number(o.repairs ?? 1),
    tokens: Number(o.tokens ?? 120000),
    reasoning: o.reasoning || catalog().reasoning,
    signal,
    emit,
  });
  if (o.json) json({ type: "complete", run: data });
  else summary(data);
  if (!data.lanes.some((l) => ["ready", "passed"].includes(l.status)))
    process.exitCode = 2;
}
