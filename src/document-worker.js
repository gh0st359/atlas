import { workerData, parentPort } from "node:worker_threads";
import { unzipSync, strFromU8 } from "fflate";
import { SaxesParser } from "saxes";
function office(bytes, format) {
  let total = 0,
    count = 0;
  const archive = unzipSync(bytes, {
    filter: (entry) => {
      const accepted =
        format === "docx"
          ? entry.name === "word/document.xml"
          : format === "pptx"
            ? /^ppt\/slides\/slide\d+\.xml$/.test(entry.name)
            : /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(
                entry.name,
              );
      if (!accepted) return false;
      if (++count > 400 || (total += entry.originalSize) > 32000000)
        throw Error("Document is too large to unpack.");
      return true;
    },
  });
  const parts = Object.keys(archive).sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
  const strings = [];
  let output = "";
  function add(value) {
    output += value;
    if (output.length > 2000000)
      throw Error("Extracted text exceeds two million characters.");
  }
  for (const key of parts) {
    const shared = key === "xl/sharedStrings.xml";
    if (!shared && format !== "docx")
      add("\n## " + key.split("/").pop().split(".")[0] + "\n");
    const parser = new SaxesParser();
    let inText = false,
      txt = "",
      kind = "";
    parser.on("doctype", () => {
      throw Error("Unsupported document type declaration");
    });
    parser.on("opentag", ({ name, attributes }) => {
      const tag = name.split(":").pop();
      if (tag === "si" || tag === "c") {
        txt = "";
        kind = attributes.t;
      }
      if (tag === "t" || tag === "v") inText = true;
      if (tag === "br") add("\n");
      if (tag === "tab") add("\t");
      if (tag === "c") add((attributes.r || "cell") + "=");
    });
    parser.on("text", (v) => {
      if (inText) txt += v;
    });
    parser.on("closetag", ({ name }) => {
      const tag = name.split(":").pop();
      if (tag === "t" || tag === "v") {
        inText = false;
        if (format !== "xlsx") {
          add(txt);
          txt = "";
        }
      }
      if (tag === "p" || tag === "row") add("\n");
      if (tag === "si") strings.push(txt);
      if (tag === "c")
        add((kind === "s" ? (strings[Number(txt)] ?? "") : txt) + "\t");
    });
    parser.write(strFromU8(archive[key])).close();
  }
  return output.trim();
}
try {
  const { bytes, format } = workerData;
  let text;
  if (format === "pdf") {
    const { extractText } = await import("unpdf");
    const pdf = await extractText(bytes, { mergePages: false });
    if (!pdf.text.some((line) => line.trim()))
      throw Error("This PDF needs optical character recognition.");
    text = pdf.text.map((s, i) => "## Page " + (i + 1) + "\n" + s).join("\n\n");
  } else text = office(bytes, format);
  if (!text || text.length > 2000000)
    throw Error("Missing or oversized document text.");
  parentPort.postMessage({ text });
} catch (e) {
  parentPort.postMessage({ error: e.message });
}
