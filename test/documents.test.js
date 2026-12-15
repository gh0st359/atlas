import { test, after } from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
const root = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), "atlas-docs-")),
);
process.env.ATLAS_HOME = path.join(root, ".state");
const { workbench } = await import("../src/workbench.js");
const { extract, exportWord } = await import("../src/documents.js");
const { attachments, undo } = await import("../src/files.js");
const { open } = await import("../src/store.js");
const put = (name, content) => fs.writeFileSync(path.join(root, name), content);
after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
test("editor protects external changes and can undo, export and attach a Word draft", async () => {
  const file = {
    op: "save",
    name: "draft.md",
    before: null,
    text: "# Budget\nIncome & spending <2026>",
  };
  const id = await workbench(root, file);
  await assert.rejects(workbench(root, file), /changed/);
  await exportWord(root, "letter.docx", file.text);
  assert.match(
    (await attachments(root, ["letter.docx"])).extra,
    /Budget\nIncome & spending <2026>/,
  );
  await assert.rejects(exportWord(root, "letter.docx", "replace"), /EEXIST/);
  await undo(open(root, id));
  assert.equal(fs.existsSync(path.join(root, file.name)), false);
});
test("extract slide order, cell addresses and cached spreadsheet values", async () => {
  const slide = (n) =>
    strToU8("<p:sld><a:p><a:t>Slide " + n + "</a:t></a:p></p:sld>");
  put(
    "talk.pptx",
    zipSync({
      "ppt/slides/slide10.xml": slide(10),
      "ppt/slides/slide2.xml": slide(2),
    }),
  );
  assert.match(await extract(root, "talk.pptx"), /Slide 2[\s\S]+Slide 10/);
  put(
    "data.xlsx",
    zipSync({
      "xl/sharedStrings.xml": strToU8("<sst><si><t>Value</t></si></sst>"),
      "xl/worksheets/sheet1.xml": strToU8(
        '<worksheet><row><c r="A1" t="s"><v>0</v></c><c r="B1"><f>2+2</f><v>4</v></c></row></worksheet>',
      ),
    }),
  );
  assert.match(await extract(root, "data.xlsx"), /A1=Value\tB1=4/);
});
test("extracts PDF pages in a worker", async () => {
  const content = "BT /F1 12 Tf 10 100 Td (Sample text) Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + content.length + " >>\nstream\n" + content + "\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let data = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  for (const [i, body] of objects.entries()) {
    xref += String(data.length).padStart(10, "0") + " 00000 n \n";
    data += i + 1 + " 0 obj\n" + body + "\nendobj\n";
  }
  put(
    "notes.pdf",
    data +
      xref +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      data.length +
      "\n%%EOF",
  );
  assert.match(await extract(root, "notes.pdf"), /Page 1\nSample text/);
});
test("keyboard picker ranks prefixes ahead of subsequences and server requests use UTF-16 offsets", async () => {
  const { rank } = await import("../bin/picker.js");
  assert.equal(
    rank([{ title: "new item" }, { title: "note" }], "nt")[0].title,
    "note",
  );
  const { language } = await import("../src/language.js");
  const { configure } = await import("../src/store.js");
  put("demo.py", "hello");
  const args = { action: "hover", file: "demo.py", line: 1, column: 3 };
  await assert.rejects(language(root, args), /Configure/);
  configure(
    (c) =>
      (c.languageServers = {
        py: {
          command: process.execPath,
          args: [path.resolve("test/language-fixture.cjs")],
          languageId: "python",
        },
      }),
  );
  assert.equal((await language(root, args)).contents, "python hello 2");
});
test("desktop file grants are scoped snapshots, removable and subject to protected paths", async () => {
  const { Selections } = await import("../desktop/attachments.js");
  const picks = new Selections();
  put("choice.txt", "Selected");
  put(".env.local", "Omit");
  const file = path.join(root, "choice.txt");
  const { items, errors } = await picks.add([
    file,
    file,
    path.join(root, ".env.local"),
    root,
  ]);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /Protected/);
  assert.equal(items.length, 1);
  assert.deepEqual(Object.keys(items[0]), ["id", "name"]);
  put("choice.txt", "Replacement");
  const id = items[0].id;
  assert.equal(picks.read([id])[0].extra, "\n\n--- choice.txt ---\nSelected");
  picks.remove(id);
  assert.throws(() => picks.read([id]));
  const again = await picks.add([file]);
  picks.clear();
  assert.throws(() => picks.read([again.items[0].id]));
});
