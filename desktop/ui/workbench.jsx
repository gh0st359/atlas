import React, { useState, useEffect, useRef } from "react";
import {
  PanelLeft,
  X,
  Folder,
  FilePlus,
  FileText,
  Save,
  Play,
  Square,
  GitBranch,
  Terminal,
  Paperclip,
  ArrowUpRight,
} from "lucide-react";
import { basicSetup } from "codemirror";
import { EditorView, keymap } from "@codemirror/view";
import { EditorState, Prec } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { javascript } from "@codemirror/lang-javascript";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { html } from "@codemirror/lang-html";
import { css } from "@codemirror/lang-css";
import { sql } from "@codemirror/lang-sql";
import { json } from "@codemirror/lang-json";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import { Btn, base } from "./panels";
import "./bench.css";
const api = window.atlas;
const buffers = new Map();
function syntax(name) {
  const ext = name.split(".").at(-1).toLowerCase();
  if (/^[cm]?[jt]sx?$/.test(ext))
    return javascript({
      jsx: ext.endsWith("x"),
      typescript: ext.includes("ts"),
    });
  return (
    { md: markdown, mdx: markdown, py: python, css, html, sql, json }[
      ext
    ]?.() || []
  );
}
function Editor({ doc, onChange, onSave }) {
  const target = useRef(),
    change = useRef(),
    save = useRef();
  change.current = onChange;
  save.current = onSave;
  useEffect(() => {
    const crlf =
      doc.text.includes("\r\n") &&
      !doc.text.replaceAll("\r\n", "").includes("\n");
    const view = new EditorView({
      parent: target.current,
      doc: doc.text,
      extensions: [
        basicSetup,
        syntax(doc.name),
        document.querySelector(".app.dark") ? oneDark : [],
        EditorState.readOnly.of(!!doc.readonly),
        EditorView.editable.of(!doc.readonly),
        EditorView.lineWrapping,
        Prec.highest(
          keymap.of([
            {
              key: "Mod-s",
              run: () => {
                save.current();
                return true;
              },
            },
          ]),
        ),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const text = u.state.doc.toString();
            change.current(crlf ? text.replaceAll("\n", "\r\n") : text);
          }
        }),
      ],
    });
    return () => view.destroy();
  }, [doc.name]);
  return <div className="editor" ref={target} />;
}
export default function Workbench({
  d,
  side,
  toggle,
  busy,
  wait,
  close,
  attach,
  initial,
  show,
}) {
  const saved = buffers.get(d.root) || { tabs: [] };
  const [tabs, set] = useState(saved.tabs),
    [active, pick] = useState(saved.active || ""),
    [paths, list] = useState([]),
    [query, search] = useState(""),
    [err, warn] = useState(""),
    [panel, switchTo] = useState(""),
    [output, print] = useState(saved.log || ""),
    [cmd, type] = useState(""),
    [history, record] = useState(saved.history || []),
    [index, select] = useState(0),
    [newName, name] = useState(""),
    [dialog, ask] = useState(""),
    [notice, tell] = useState(""),
    [preview, render] = useState(false),
    [tree, expand] = useState(true);
  const log = useRef(),
    doc = tabs.find((t) => t.name === active);
  const call = (op, args = {}) =>
    api.call("workbench", { op, root: d.root, ...args });
  const error = (e) => warn(e.message.replace(/^.*?Error: /, ""));
  const refresh = () => call("list").then(list).catch(error);
  useEffect(() => {
    if (!d.root) return;
    refresh();
    if (initial) {
      const file = "Draft " + Date.now() + ".md";
      set((t) => [...t, { name: file, text: initial, before: null }]);
      pick(file);
      render(true);
    }
    return api.subscribe((e) => {
      if (e.type === "terminal") print((v) => (v + e.text).slice(-64000));
    });
  }, []);
  useEffect(() => {
    buffers.set(d.root, {
      tabs,
      active,
      log: panel === "Terminal" ? output : buffers.get(d.root)?.log,
      history,
    });
  }, [tabs, active, output, history, panel]);
  useEffect(() => {
    if (log.current && panel === "Terminal")
      log.current.scrollTop = log.current.scrollHeight;
  }, [output]);
  function choose(n) {
    warn("");
    tell("");
    pick(n);
    render(false);
    ask("");
  }
  async function open(n) {
    try {
      if (!tabs.some((t) => t.name === n)) {
        const next = await call("open", { name: n });
        set((t) => [...t.filter((f) => f.name !== n), next]);
      }
      choose(n);
    } catch (e) {
      error(e);
    }
  }
  function drop(n) {
    const rest = tabs.filter((t) => t.name !== n);
    set(rest);
    choose(active === n ? rest.at(-1)?.name || "" : active);
  }
  function change(text) {
    set((all) => all.map((t) => (t.name === active ? { ...t, text } : t)));
    tell("");
  }
  async function save(target = active) {
    if (doc?.readonly && target === active) return;
    warn("");
    try {
      if (target !== active && tabs.some((t) => t.name === target))
        throw Error("That file is already open.");
      const session = await call("save", {
        name: target,
        before: target === active ? doc.before : null,
        text: doc.text,
      });
      set((all) =>
        all.map((t) =>
          t.name === active
            ? { ...t, name: target, before: doc.text, readonly: false }
            : t,
        ),
      );
      choose(target);
      tell("Saved · undo in session " + session.slice(0, 8));
      refresh();
    } catch (e) {
      error(e);
    }
  }
  async function submit(e) {
    e.preventDefault();
    warn("");
    try {
      if (dialog === "New file") {
        if (
          !newName.trim() ||
          tabs.some((t) => t.name === newName) ||
          paths.includes(newName)
        )
          throw Error("Choose an unused filename.");
        set([...tabs, { name: newName, before: null, text: "" }]);
        choose(newName);
      } else if (dialog === "Save a copy") await save(newName);
      else if (dialog === "Export to Word") {
        await call("word", { name: newName, text: doc.text });
        ask("");
        tell("Exported " + newName);
        refresh();
      }
    } catch (e) {
      error(e);
    }
  }
  function start(label) {
    ask(label);
    name(
      label === "Export to Word"
        ? active.replace(/\.[^.]+$/, "") + ".docx"
        : "",
    );
  }
  async function git(view) {
    switchTo("Git");
    print("Loading…");
    try {
      print(await call("git", { view }));
    } catch (e) {
      print(e.message);
    }
  }
  async function execute(e) {
    e.preventDefault();
    if (busy || !cmd.trim()) return;
    wait(true);
    print((old) => old + "\n$ " + cmd + "\n");
    record([...history, cmd].slice(-50));
    select(0);
    type("");
    try {
      const s = await call("command", { command: cmd });
      print((v) => v + "\n" + s.split("\n")[0] + "\n");
    } catch (e) {
      print(
        (v) =>
          v + "\n" + e.message.replace(/^.*?Error: /, "").split("\n")[0] + "\n",
      );
    } finally {
      wait(false);
    }
  }
  const shown = paths
    .filter((s) => s.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 400);
  return (
    <main className="bench">
      <header>
        {!side && (
          <Btn title="Expand sidebar" onClick={() => toggle(true)}>
            <PanelLeft />
          </Btn>
        )}
        <Btn title="Toggle files" onClick={() => expand(!tree)}>
          <Folder />
        </Btn>
        <strong>Workbench</strong>
        <span className="spacer" />
        <button disabled={busy} onClick={() => git("changes")}>
          <GitBranch />
          Git
        </button>
        <button
          onClick={() => {
            if (panel !== "Terminal") {
              print(buffers.get(d.root)?.log || "");
              switchTo("Terminal");
            }
          }}
        >
          <Terminal />
          Terminal
        </button>
        <Btn title="Back to session" disabled={busy} onClick={close}>
          <X />
        </Btn>
      </header>
      {!d.root ? (
        <button onClick={() => show("Workspace")}>Choose a folder</button>
      ) : (
        <>
          <div className="benchGrid">
            {tree && (
              <div className="fileTree">
                <div className="row">
                  <input
                    aria-label="Filter files"
                    placeholder="Find a file…"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <Btn title="New file" onClick={() => start("New file")}>
                    <FilePlus />
                  </Btn>
                </div>
                <div className="fileRows">
                  {shown.map((s) => (
                    <button
                      key={s}
                      title={s}
                      className={active === s ? "selected" : ""}
                      onClick={() => open(s)}
                    >
                      <FileText />
                      <span>{s}</span>
                    </button>
                  ))}
                  {shown.length === 400 && (
                    <small>Filter for more results</small>
                  )}
                </div>
              </div>
            )}
            <section className="benchBody">
              {tabs.length > 0 && (
                <div className="docTabs">
                  {tabs.map((t) => (
                    <div
                      className={active === t.name ? "active" : ""}
                      key={t.name}
                    >
                      <button title={t.name} onClick={() => choose(t.name)}>
                        {t.text !== t.before ? "• " : ""}
                        {base(t.name)}
                      </button>
                      <Btn
                        title={"Close " + t.name}
                        onClick={() =>
                          t.text !== t.before
                            ? ask("Discard:" + t.name)
                            : drop(t.name)
                        }
                      >
                        <X />
                      </Btn>
                    </div>
                  ))}
                </div>
              )}
              {dialog.startsWith("Discard:") ? (
                <div className="row suggest">
                  Discard unsaved changes to {dialog.slice(8)}?
                  <button onClick={() => ask("")}>Cancel</button>
                  <button
                    className="danger"
                    onClick={() => drop(dialog.slice(8))}
                  >
                    Discard
                  </button>
                </div>
              ) : (
                dialog && (
                  <form className="row suggest" onSubmit={submit}>
                    <input
                      required
                      autoFocus
                      placeholder="Filename, e.g. plan.md"
                      value={newName}
                      onChange={(e) => name(e.target.value)}
                    />
                    <button onClick={() => ask("")} type="button">
                      Cancel
                    </button>
                    <button className="primary">{dialog}</button>
                  </form>
                )
              )}
              {err && (
                <button className="error" onClick={() => warn("")}>
                  {err}
                </button>
              )}
              {!doc ? (
                <div className="blankBench">
                  <FileText />
                  <h2>Open a file to start</h2>
                  <p>Review a document, write a draft or edit your code.</p>
                  <button className="outline" onClick={() => start("New file")}>
                    <FilePlus />
                    New file
                  </button>
                </div>
              ) : (
                <>
                  <div className="docTools">
                    {!doc.readonly && (
                      <button
                        className="primary"
                        disabled={doc.before === doc.text}
                        onClick={() => save()}
                      >
                        <Save />
                        Save
                      </button>
                    )}
                    <button onClick={() => start("Save a copy")}>
                      Save a copy
                    </button>
                    <button onClick={() => render(!preview)}>
                      {preview ? "Edit" : "Preview"}
                    </button>
                    <button onClick={() => start("Export to Word")}>
                      Word <ArrowUpRight />
                    </button>
                    <button
                      disabled={doc.before !== doc.text || busy}
                      onClick={() => attach(active)}
                    >
                      <Paperclip />
                      Attach
                    </button>
                  </div>
                  {preview ? (
                    <article className="paper">
                      <Markdown
                        remarkPlugins={[gfm]}
                        skipHtml
                        components={{
                          img: ({ alt }) => <span>{alt}</span>,
                          a: ({ children }) => <span>{children}</span>,
                        }}
                      >
                        {doc.text}
                      </Markdown>
                    </article>
                  ) : (
                    <Editor
                      doc={doc}
                      onChange={change}
                      onSave={() => {
                        if (doc.text !== doc.before) save();
                      }}
                    />
                  )}
                  <small className="docFoot">
                    {notice ||
                      (doc.readonly
                        ? "Extracted text · read only"
                        : doc.before !== doc.text
                          ? "Unsaved · keep Atlas open"
                          : "Saved")}{" "}
                    · {doc.text.length.toLocaleString()} characters
                  </small>
                </>
              )}
            </section>
          </div>
          {panel && (
            <div className="terminal">
              <div className="row">
                <b>{panel}</b>
                {panel === "Git" &&
                  ["changes", "diff", "history", "branches", "worktrees"].map(
                    (v) => (
                      <button key={v} onClick={() => git(v)}>
                        {v}
                      </button>
                    ),
                  )}
                <span className="spacer" />
                <Btn
                  title="Close panel"
                  disabled={busy}
                  onClick={() => switchTo("")}
                >
                  <X />
                </Btn>
              </div>
              <pre ref={log}>
                {output ||
                  (panel === "Terminal"
                    ? "Commands run in this folder with your account permissions. Each starts a new shell."
                    : "")}
              </pre>
              {panel === "Terminal" && (
                <form className="row" onSubmit={execute}>
                  <input
                    aria-label="Command"
                    placeholder="Enter a command…"
                    value={cmd}
                    onChange={(e) => type(e.target.value)}
                    onKeyDown={(e) => {
                      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                        e.preventDefault();
                        const n = Math.min(
                          history.length,
                          Math.max(0, index + (e.key === "ArrowUp" ? 1 : -1)),
                        );
                        select(n);
                        type(n ? history.at(-n) : "");
                      }
                    }}
                  />
                  {busy ? (
                    <button type="button" onClick={() => api.call("stop")}>
                      <Square />
                      Stop
                    </button>
                  ) : (
                    <button type="submit">
                      <Play />
                      Run
                    </button>
                  )}
                </form>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
