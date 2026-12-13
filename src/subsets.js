import { diffLines, createTwoFilesPatch } from "diff";

// Limited delta debugging. Omit one contiguous group at a time, preferring
// deletions. Each trial is reconstructed from the original snapshots.
export function* subsets(edits, maxTrials = 6) {
  const groups = [];
  for (const entry of edits) {
    const changes = diffLines(entry.before ?? "", entry.after, {
      timeout: 300,
      maxEditLength: 2000,
    });
    if (!changes) continue;
    for (let i = 0; i < changes.length; i++) {
      if (!changes[i].removed && !changes[i].added) continue;
      const start = i;
      while (
        i + 1 < changes.length &&
        (changes[i + 1].added || changes[i + 1].removed)
      )
        i++;
      const priority =
        changes[start].removed && start === i ? 0 : start === i ? 1 : 2;
      groups.push({ entry, changes, start, end: i, priority });
    }
  }
  if (groups.length < 2) return;
  groups.sort((a, b) => a.priority - b.priority);
  for (const { entry, changes, start, end } of groups.slice(0, maxTrials)) {
    const after = changes
      .filter((c, i) => (i >= start && i <= end ? !c.added : !c.removed))
      .map((c) => c.value)
      .join("");
    if (after === entry.after) continue;
    const patch = createTwoFilesPatch(
      "a/" + entry.name,
      "b/" + entry.name,
      entry.before || "",
      after,
      "",
      "",
      { timeout: 500 },
    );
    if (!patch || patch.length > 300000) continue;
    const variant = edits.flatMap((e) =>
      e !== entry
        ? [e]
        : (e.before ?? "") === after
          ? []
          : [{ ...entry, after, patch }],
    );
    if (!variant.length) continue;
    const line =
      1 +
      changes.slice(0, start).reduce((n, c) => n + (c.added ? 0 : c.count), 0);
    yield {
      label: "Omit change at " + entry.name + ":" + line,
      edits: variant,
    };
  }
}
