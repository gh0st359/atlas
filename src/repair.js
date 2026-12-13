import path from "node:path";
import { parse } from "acorn";
import { createTwoFilesPatch } from "diff";

// Explore one syntactic change at a time. Keep source trivia, including comments.
// Operators are replaced at parser token boundaries, never by text search.
const alternatives = new Map(
  Object.entries({
    "<": ["<=", ">"],
    "<=": ["<", ">="],
    ">": [">=", "<"],
    ">=": [">", "<="],
    "===": ["!=="],
    "!==": ["==="],
    "==": ["===", "!="],
    "!=": ["!==", "=="],
    "&&": ["||"],
    "||": ["??", "&&"],
    "??": ["||"],
    "+": ["-"],
    "-": ["+"],
    "*": ["/"],
    "/": ["*"],
    "%": ["/"],
    "<<": [">>"],
    ">>": ["<<", ">>>"],
    ">>>": [">>"],
    "|": ["&"],
    "&": ["|"],
  }),
);
const methods = new Map(
  Object.entries({
    sort: ["toSorted"],
    reverse: ["toReversed"],
    splice: ["toSpliced", "slice"],
    every: ["some"],
    some: ["every"],
    find: ["findLast"],
    findLast: ["find"],
    indexOf: ["lastIndexOf"],
    lastIndexOf: ["indexOf"],
    startsWith: ["endsWith"],
    endsWith: ["startsWith"],
    toUpperCase: ["toLowerCase"],
    toLowerCase: ["toUpperCase"],
  }),
);
const math = new Map(
  Object.entries({
    min: ["max"],
    max: ["min"],
    floor: ["ceil", "round", "trunc"],
    ceil: ["floor", "round", "trunc"],
    round: ["floor", "ceil"],
    trunc: ["floor", "ceil"],
  }),
);

export function validateRepair({ file, line, trials = 12 }, check) {
  if (!check?.trim())
    throw Error("Local repair requires a verification command.");
  if (typeof file !== "string" || !/\.[cm]?js$/i.test(file))
    throw Error("Choose a JavaScript source file (.js, .mjs or .cjs).");
  if (/(^|[\\/._-])(tests?|specs?|__tests__)([\\/._-]|$)/i.test(file))
    throw Error("Choose an implementation file, not a test.");
  if (
    !Number.isInteger(trials) ||
    trials < 1 ||
    trials > 32 ||
    (line != null && (!Number.isSafeInteger(line) || line < 1))
  )
    throw Error("Use 1–32 trials and a positive line number.");
}

function syntax(source, name, onToken) {
  return parse(source, {
    sourceType:
      path.extname(name).toLowerCase() === ".cjs" ? "script" : "module",
    ecmaVersion: "latest",
    allowHashBang: true,
    locations: true,
    allowReturnOutsideFunction: /\.cjs$/i.test(name),
    preserveParens: true,
    onToken,
  });
}

export function* repairsFor(before, { file: name, line, trials = 12 }) {
  if (before.length > 128000)
    throw Error("Local repair supports up to 128,000 characters per file.");
  const tokens = new Map();
  let lastEnd = 0;
  const tree = syntax(before, name, (t) => {
    tokens.set(lastEnd, t);
    lastEnd = t.end;
  });
  const proposals = [];
  function propose(node, options) {
    if (!options || (line && node.loc.start.line !== line)) return;
    for (const [priority, to] of options.entries())
      proposals.push({
        start: node.start,
        end: node.end,
        row: node.loc.start.line,
        priority,
        to,
      });
  }
  const todo = [tree];
  while (todo.length) {
    const node = todo.pop();
    if (node.type === "BinaryExpression" || node.type === "LogicalExpression") {
      const token = tokens.get(node.left.end);
      if (token && before.slice(token.start, token.end) === node.operator)
        propose(token, alternatives.get(node.operator));
    }
    if (
      node.type === "CallExpression" &&
      node.callee.type === "MemberExpression" &&
      !node.callee.computed
    ) {
      const { object, property } = node.callee;
      const family =
        object.type === "Identifier" && object.name === "Math" ? math : methods;
      propose(property, family.get(property.name));
    }
    for (const item of Object.values(node)) {
      if (Array.isArray(item)) {
        for (const child of item) if (child?.type) todo.push(child);
      } else if (item?.type) todo.push(item);
    }
  }
  proposals.sort((a, b) => a.priority - b.priority || a.start - b.start);
  let count = 0;
  for (const { start, end, row, to } of proposals.slice(0, 128)) {
    const after = before.slice(0, start) + to + before.slice(end);
    try {
      syntax(after, name);
    } catch {
      continue;
    }
    const patch = createTwoFilesPatch(
      "a/" + name,
      "b/" + name,
      before,
      after,
      "",
      "",
      { timeout: 500 },
    );
    if (!patch || patch.length > 300000) continue;
    yield {
      label: name + ":" + row + " · " + before.slice(start, end) + " → " + to,
      edits: [{ name, before, after, patch }],
    };
    if (++count >= trials) return;
  }
}

// Each call to execute clones the original workspace. A first pass is provisional.
export async function findRepair({
  original,
  options,
  baseline,
  lane,
  update,
  execute,
  signal,
}) {
  if (baseline.passed)
    throw Error(
      "Baseline already passes. Supply a check that reproduces the failure.",
    );
  if (/^Timed out/.test(baseline.output))
    throw Error("The baseline timed out. Choose a faster check.");
  const run = async (label, edits) => {
    signal.throwIfAborted();
    lane.actions.push({ name: "verify", detail: label });
    update("checking");
    const result = await execute(edits);
    signal.throwIfAborted();
    lane.checks.push({ ...result, label });
    return result.passed;
  };
  for (const { label, edits } of repairsFor(original, options)) {
    if (!(await run(label, edits))) continue;
    if (await run("Repeat baseline", []))
      throw Error("The original code now passes. The check is inconsistent.");
    if (!(await run("Confirm " + label, edits)))
      throw Error("The candidate failed on repeat. The check is inconsistent.");
    lane.edits = edits;
    lane.answer =
      "Proposed " +
      label +
      ". The original failed twice and the change passed twice. Review the diff for behavior outside your tests.";
    update("passed");
    return;
  }
  lane.answer = lane.checks.length
    ? "No single change passed the check."
    : "No eligible expression in the selected source.";
  update("failed");
}
