export function waves(stages) {
  const groups = [],
    seen = new Set();
  while (seen.size < stages.length) {
    const group = stages.filter(
      (s) => !seen.has(s.id) && s.needs.every((n) => seen.has(n)),
    );
    if (!group.length) throw Error("Invalid dependencies");
    group.forEach((s) => seen.add(s.id));
    groups.push(group);
  }
  return groups;
}
