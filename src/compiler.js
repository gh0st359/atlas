// A read-only virtual TypeScript project. No project scripts, plugins, global
// typings, module loaders or external config files are executed by the service.
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { read, walk, resolveFile, clip } from "./files.js";
import { createTwoFilesPatch } from "diff";

const dir = "/workspace/",
  lib = "/stdlib/";
const norm = (name) => path.posix.normalize(name.replaceAll("\\", "/"));
const fileName = (f) => norm(f).slice(dir.length);
function project(root) {
  const files = new Map(),
    sources = [],
    versions = new Map(),
    budget = { left: 50000 };
  let size = 0;
  for (const name of walk(root, "", budget)) {
    if (!/\.[cm]?[jt]sx?$/i.test(name)) continue;
    const source = read(root, name);
    size += source.length;
    if (size > 12000000 || sources.length >= 1800)
      throw Error(
        "Project exceeds 1,800 source files or 12M characters. Open a smaller folder.",
      );
    const virtual = dir + name;
    files.set(virtual, source);
    sources.push(virtual);
  }
  if (budget.left <= 0) throw Error("Too many files. Open a smaller folder.");
  if (!files.size)
    throw Error("No JavaScript or TypeScript files in this workspace.");
  const opts = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.Preserve,
    allowJs: true,
    checkJs: true,
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    resolveJsonModule: false,
  };
  for (const name of ["tsconfig.json", "jsconfig.json"]) {
    let body;
    try {
      body = read(root, name, true);
    } catch {
      continue;
    }
    if (!body) continue;
    const c =
      ts.parseConfigFileTextToJson(name, body).config?.compilerOptions ?? {};
    for (const key of [
      "strict",
      "strictNullChecks",
      "checkJs",
      "noImplicitAny",
      "exactOptionalPropertyTypes",
      "noUncheckedIndexedAccess",
      "experimentalDecorators",
      "allowSyntheticDefaultImports",
    ])
      if (typeof c[key] === "boolean") opts[key] = c[key];
    if (typeof c.baseUrl === "string" || c.paths)
      opts.baseUrl = norm(dir + (c.baseUrl || "."));
    if (
      c.paths &&
      typeof c.paths === "object" &&
      Object.values(c.paths).every(
        (v) => Array.isArray(v) && v.every((s) => typeof s === "string"),
      )
    )
      opts.paths = c.paths;
    break;
  }
  const packaged = path.dirname(ts.getDefaultLibFilePath(opts));
  function get(file) {
    const key = norm(file);
    if (!files.has(key) && /^\/stdlib\/lib\.[\w.-]+\.d\.ts$/.test(key)) {
      try {
        files.set(
          key,
          fs.readFileSync(
            path.join(packaged, path.posix.basename(key)),
            "utf8",
          ),
        );
      } catch {}
    }
    return files.get(key);
  }
  const host = {
    getCompilationSettings: () => opts,
    getScriptFileNames: () => sources,
    getScriptVersion: (f) => String(versions.get(norm(f)) || 0),
    getScriptSnapshot(f) {
      const text = get(f);
      return text === undefined
        ? undefined
        : ts.ScriptSnapshot.fromString(text);
    },
    getCurrentDirectory: () => dir,
    getDefaultLibFileName: () => lib + ts.getDefaultLibFileName(opts),
    readFile: get,
    fileExists: (f) => get(f) !== undefined,
    readDirectory: () => [],
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
  };
  const service = ts.createLanguageService(host);
  function update(f, text) {
    files.set(f, text);
    versions.set(f, 1);
  }
  return { sources, files, service, update };
}
function analyze(root, q) {
  const { sources, files, service, update } = project(root);
  const program = () => service.getProgram();
  const report = { action: q.action, count: sources.length };
  const inProject = (f) => norm(f).startsWith(dir) && files.has(norm(f));
  const source = (f) => program().getSourceFile(norm(f));
  let target;
  if (q.file) {
    target =
      dir +
      path.relative(root, resolveFile(root, q.file)).split(path.sep).join("/");
    if (!files.has(target)) throw Error("File is outside the indexed sources.");
  }
  function loc(f, start) {
    const sf = source(f),
      { line, character } = sf.getLineAndCharacterOfPosition(start);
    const text = sf.text
      .slice(
        sf.getPositionOfLineAndCharacter(line, 0),
        sf.getLineStarts()[line + 1],
      )
      .trimEnd();
    return {
      file: fileName(f),
      line: line + 1,
      column: character + 1,
      text: clip(text, 360),
    };
  }
  function problems(list) {
    const out = [];
    for (const f of list) {
      for (const d of [
        ...service.getSyntacticDiagnostics(f),
        ...service.getSemanticDiagnostics(f),
      ]) {
        if (!d.file || !inProject(d.file.fileName)) continue;
        out.push({
          ...loc(d.file.fileName, d.start || 0),
          code: d.code,
          message: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        });
        if (out.length > 2000) return out;
      }
    }
    return out;
  }
  if (q.action === "diagnostics") {
    const list = problems(target ? [target] : sources);
    return {
      ...report,
      diagnostics: list.slice(0, 250),
      more: list.length > 250,
    };
  }
  if (q.action === "symbols") {
    const rows = [];
    const query = (q.query || "").trim().toLowerCase();
    for (const f of target ? [target] : sources) {
      const sf = ts.createSourceFile(f, files.get(f), ts.ScriptTarget.Latest);
      function visit(n) {
        if (rows.length > 1000) return;
        if (
          n.name &&
          ts.isIdentifier(n.name) &&
          (ts.isFunctionDeclaration(n) ||
            ts.isClassDeclaration(n) ||
            ts.isTypeAliasDeclaration(n) ||
            ts.isInterfaceDeclaration(n) ||
            ts.isEnumDeclaration(n) ||
            ts.isVariableDeclaration(n) ||
            ts.isMethodDeclaration(n) ||
            ts.isPropertyDeclaration(n)) &&
          (!query || n.name.text.toLowerCase().includes(query))
        ) {
          const p = sf.getLineAndCharacterOfPosition(n.name.getStart(sf));
          rows.push({
            file: fileName(f),
            line: p.line + 1,
            column: p.character + 1,
            name: n.name.text,
            kind: ts.SyntaxKind[n.kind].replace(/Declaration$/, ""),
          });
        }
        ts.forEachChild(n, visit);
      }
      visit(sf);
      if (rows.length > 1000) break;
    }
    return {
      ...report,
      symbols: rows.slice(0, 1000),
      more: rows.length > 1000,
    };
  }
  if (
    !target ||
    ![q.line, q.column].every((i) => Number.isSafeInteger(i) && i >= 1)
  )
    throw Error("Specify file:line:column, starting at 1.");
  const sf = source(target),
    start = sf.getLineStarts()[q.line - 1],
    at = start + q.column - 1;
  if (
    start === undefined ||
    at >= (sf.getLineStarts()[q.line] ?? sf.text.length)
  )
    throw Error("Position outside this file.");
  const info = service.getQuickInfoAtPosition(target, at);
  if (!info) throw Error("No symbol here. Choose a position inside a symbol.");
  report.signature = ts.displayPartsToString(info.displayParts);
  report.documentation = clip(
    ts.displayPartsToString(info.documentation),
    4000,
  );
  const points = (items) =>
    (items || [])
      .filter((i) => inProject(i.fileName))
      .map((i) => loc(i.fileName, i.textSpan.start));
  if (q.action === "inspect") {
    const refs = points(service.getReferencesAtPosition(target, at));
    return {
      ...report,
      definitions: points(service.getDefinitionAtPosition(target, at)),
      references: refs.slice(0, 300),
      more: refs.length > 300,
    };
  }
  if (q.action !== "rename") throw Error("Unknown code operation");
  const name = q.name;
  if (
    typeof name !== "string" ||
    !/^[a-zA-Z_$][\w$]{0,99}$/.test(name) ||
    ts.stringToToken(name) !== undefined
  )
    throw Error("Use a valid, non-keyword JavaScript identifier.");
  const change = service.getRenameInfo(target, at, {
    allowRenameOfImportPath: false,
  });
  if (!change.canRename || change.fileToRename)
    throw Error(change.localizedErrorMessage || "Cannot rename a file here");
  if (name === change.displayName) throw Error("Enter a different name");
  const locations = service.findRenameLocations(target, at, false, false, {
    providePrefixAndSuffixTextForRename: true,
  });
  if (!locations?.length || locations.length > 2500)
    throw Error("No editable references or too many matches");
  const groups = new Map();
  for (const item of locations) {
    const f = norm(item.fileName);
    if (!inProject(f))
      throw Error("Rename touches a file outside this project.");
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f).push(item);
  }
  if (groups.size > 100)
    throw Error("More than 100 files. Narrow the project.");
  const beforeIssues = problems(sources);
  if (beforeIssues.length > 2000)
    throw Error("Too many initial diagnostics to verify the rename.");
  const edits = [];
  for (const [f, items] of groups) {
    const before = files.get(f);
    let after = before;
    for (const { textSpan: s, prefixText, suffixText } of items.sort(
      (a, b) => b.textSpan.start - a.textSpan.start,
    )) {
      after =
        after.slice(0, s.start) +
        (prefixText || "") +
        name +
        (suffixText || "") +
        after.slice(s.start + s.length);
    }
    if (before === after) continue;
    const file = fileName(f);
    const patch = createTwoFilesPatch(
      "a/" + file,
      "b/" + file,
      before,
      after,
      "",
      "",
      { timeout: 1000 },
    );
    if (
      !patch ||
      patch.length > 160000 ||
      after.length > 1048576 ||
      Buffer.byteLength(after) > 1048576
    )
      throw Error("Rename too large to review");
    edits.push({ name: file, before, after, patch });
    update(f, after);
  }
  if (!edits.length || edits.reduce((s, e) => s + e.patch.length, 0) > 500000)
    throw Error("No changes or diff too large");
  const counts = new Map();
  const key = (d) => JSON.stringify([d.file, d.code, d.message]);
  for (const d of beforeIssues)
    counts.set(key(d), (counts.get(key(d)) ?? 0) + 1);
  const introduced = problems(sources).filter((d) => {
    const k = key(d);
    if (!counts.get(k)) return true;
    counts.set(k, counts.get(k) - 1);
    return false;
  });
  if (introduced.length)
    throw Error(
      "Rename introduces a diagnostic in " +
        introduced[0].file +
        ":" +
        introduced[0].line +
        " · " +
        introduced[0].message,
    );
  return {
    ...report,
    edits,
    previous: change.displayName,
    next: name,
    occurrences: locations.length,
  };
}
try {
  parentPort.postMessage({
    value: analyze(workerData.root, workerData.request),
  });
} catch (error) {
  parentPort.postMessage({ error: error.message });
}
