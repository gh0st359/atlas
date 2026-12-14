import fs from "node:fs";
import path from "node:path";
// Include production dependencies and the full dependency closure of the bundled UI.
const lock = JSON.parse(fs.readFileSync("package-lock.json")).packages;
const seen = new Set();
const notices = [];
function add(dir) {
  if (!lock[dir] || seen.has(dir) || !fs.existsSync(dir)) return;
  seen.add(dir);
  const pkg = lock[dir];
  const files = fs
    .readdirSync(dir)
    .filter(
      (n) =>
        /^(licen[sc]e|notice|copyright|copying)([.\-_]|$)/i.test(n) &&
        fs.statSync(path.join(dir, n)).isFile(),
    );
  const title =
    dir.split("node_modules/").at(-1) +
    " " +
    pkg.version +
    " · " +
    (pkg.license || "See package");
  notices.push(
    [
      title,
      ...files.map((n) => fs.readFileSync(path.join(dir, n), "utf8")),
    ].join("\n"),
  );
  for (const k of Object.keys({
    ...pkg.dependencies,
    ...pkg.optionalDependencies,
  })) {
    let base = dir;
    while (base && !lock[base + "/node_modules/" + k])
      base = base.split("/node_modules/").slice(0, -1).join("/node_modules/");
    add((base ? base + "/" : "") + "node_modules/" + k);
  }
}
for (const [dir, pkg] of Object.entries(lock)) {
  if (
    dir &&
    (!pkg.dev ||
      /^node_modules\/(react|react-dom|react-markdown|remark-gfm|lucide-react|@fontsource-variable\/[^/]+)$/.test(
        dir,
      ))
  )
    add(dir);
}
const pdfLicenses = "node_modules/unpdf/dist/licenses";
for (const name of fs.readdirSync(pdfLicenses)) {
  notices.push(
    "unpdf · " +
      name +
      "\n" +
      fs.readFileSync(path.join(pdfLicenses, name), "utf8"),
  );
}
fs.writeFileSync(
  "THIRD-PARTY-NOTICES.txt",
  notices.sort().join("\n\n" + "=".repeat(72) + "\n\n"),
);
