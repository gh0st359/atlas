import React, { useEffect, useState, useRef } from "react";
import {
  FileCode2,
  Folder,
  PanelLeft,
  X,
  RefreshCw,
  Search,
  CodeXml,
  ChevronDown,
  LoaderCircle,
  CircleAlert,
  Check,
  ArrowRight,
} from "lucide-react";
import { Unified } from "./arena";
import { Btn, base } from "./panels";
import "./work.css";
const api = window.atlas;
export function WorkPage({
  d,
  title,
  show,
  side,
  toggle,
  close,
  children,
  actions,
}) {
  return (
    <main className="work">
      <header>
        {!side && (
          <Btn title="Expand sidebar" onClick={() => toggle(true)}>
            <PanelLeft />
          </Btn>
        )}
        <button onClick={() => show("Workspace")}>
          <Folder />
          {d.root ? base(d.root) : "Workspace"}
          <ChevronDown size={13} />
        </button>
        <span className="slash">/</span>
        <b>{title}</b>
        <span className="spacer" />
        {actions}
        <Btn title="Back to session" onClick={close}>
          <X />
        </Btn>
      </header>
      {d.root ? (
        children
      ) : (
        <div className="workEmpty">
          <Folder />
          <strong>Choose a workspace</strong>
          <button className="primary" onClick={() => show("Workspace")}>
            Open folder
          </button>
        </div>
      )}
    </main>
  );
}
const label = (s) => s.file + ":" + s.line + ":" + s.column;
export function Code(props) {
  const { d, act, wait, error, warn } = props;
  const [mode, setMode] = useState("symbols"),
    [query, setQuery] = useState(""),
    [report, setReport] = useState(),
    [target, select] = useState(),
    [detail, setDetail] = useState(),
    [name, rename] = useState(""),
    [job, setJob] = useState("");
  const current = useRef(0);
  async function analyze(request) {
    const key = ++current.current;
    warn("");
    setJob(request.action);
    try {
      const data = await api.call("code", request);
      if (key !== current.current) return;
      if (["diagnostics", "symbols"].includes(request.action)) {
        setReport(data);
        select();
        setDetail();
      } else setDetail(data);
    } catch (e) {
      if (key === current.current) warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      if (key === current.current) setJob("");
    }
  }
  function list(action = mode, term = "") {
    setQuery(term);
    setMode(action);
    setReport();
    setDetail();
    select();
    rename("");
    analyze({ action, query: term });
  }
  useEffect(() => {
    if (d.root) list("symbols");
    return () => {
      current.current++;
    };
  }, [d.root]);
  const rows = (report?.[mode] ?? []).filter((s) =>
    [s.name, s.file, s.message, s.code]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function inspect(point) {
    select(point);
    setDetail();
    rename("");
    warn("");
    if (point.message) return;
    analyze({
      action: "inspect",
      file: point.file,
      line: point.line,
      column: point.column,
    });
  }
  const operation = () => ({
    action: "rename",
    file: target.file,
    line: target.line,
    column: target.column,
    name: name.trim(),
  });
  async function apply() {
    setJob("apply");
    wait(true);
    try {
      await act("code-apply", { ...operation(), stamp: detail.stamp });
    } finally {
      setJob("");
      wait(false);
    }
  }
  return (
    <WorkPage
      {...props}
      title="Code intelligence"
      actions={
        <Btn title="Refresh index" onClick={() => list(mode)}>
          <RefreshCw />
        </Btn>
      }
    >
      <div className="workLayout">
        <div className="workLeft">
          <div className="workTabs">
            {["symbols", "diagnostics"].map((m) => (
              <button
                key={m}
                className={m === mode ? "selected" : ""}
                onClick={() => list(m)}
              >
                {m === "symbols" ? "Symbols" : "Diagnostics"}
              </button>
            ))}
          </div>
          <form
            className="workFilter"
            onSubmit={(e) => {
              e.preventDefault();
              if (mode === "symbols") list(mode, query);
            }}
          >
            <Search />
            <input
              aria-label="Filter code"
              placeholder="Filter files and symbols"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          <div className="workCount">
            {report
              ? rows.length +
                (report.more ? "+" : "") +
                " results · " +
                report.count +
                " files"
              : job
                ? "Analyzing sources…"
                : "No results"}
          </div>
          <div className="workList">
            {rows.map((s, i) => (
              <button
                key={i}
                aria-label={(s.name || "TS" + s.code) + " in " + s.file}
                className={s === target ? "selected" : ""}
                onClick={() => inspect(s)}
              >
                {s.code ? (
                  <CircleAlert className="warn" />
                ) : (
                  <span className="symbolBadge">{s.kind.slice(0, 2)}</span>
                )}
                <div>
                  <b>{s.name || s.message}</b>
                  <small>
                    {s.file}:{s.line}
                  </small>
                </div>
              </button>
            ))}
            {report?.more && mode === "symbols" && (
              <button onClick={() => list(mode, query)}>
                Search all sources <ArrowRight />
              </button>
            )}
          </div>
        </div>
        <div className="workDetail">
          {error && <div className="error">{error}</div>}
          {job ? (
            <div className="workEmpty">
              <LoaderCircle className="spin" />
              Analyzing {job}…
            </div>
          ) : !target ? (
            <div className="workEmpty">
              <div className="emblem">
                <CodeXml />
              </div>
              <strong>
                {mode === "symbols"
                  ? "Explore a symbol"
                  : rows.length
                    ? "Inspect a diagnostic"
                    : "Compiler diagnostics"}
              </strong>
              <p>
                {mode === "symbols"
                  ? "Select a declaration to trace its references or preview a rename."
                  : report && !rows.length
                    ? "No matching diagnostics."
                    : "Select an issue to see its location and source."}
              </p>
              <small>JS & TS · Workspace sources only</small>
            </div>
          ) : (
            <>
              <small className="row">
                <FileCode2 />
                {label(target)}
              </small>
              {target.code ? (
                <>
                  <h2>TS{target.code}</h2>
                  <p>{target.message}</p>
                  <pre>{target.text}</pre>
                </>
              ) : detail?.edits ? (
                <>
                  <h2>
                    Rename {detail.previous} → {detail.next}
                  </h2>
                  <p>
                    {detail.occurrences} references across {detail.edits.length}{" "}
                    files · No new compiler diagnostics
                  </p>
                  <div className="row">
                    <button className="outline" onClick={() => inspect(target)}>
                      Cancel
                    </button>
                    <button className="primary" onClick={apply}>
                      Apply rename <Check />
                    </button>
                  </div>
                  {detail.edits.map((e) => (
                    <section className="workDiff" key={e.name}>
                      <strong>{e.name}</strong>
                      <Unified patch={e.patch} />
                    </section>
                  ))}
                </>
              ) : detail ? (
                <>
                  <pre className="signature">{detail.signature}</pre>
                  {detail.documentation && <p>{detail.documentation}</p>}
                  <form
                    className="row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      analyze(operation());
                    }}
                  >
                    <input
                      placeholder="New symbol name"
                      aria-label="New symbol name"
                      value={name}
                      onChange={(e) => rename(e.target.value)}
                    />
                    <button className="outline" disabled={!name.trim()}>
                      Preview rename
                    </button>
                  </form>
                  {["definitions", "references"].map((group) => (
                    <section key={group}>
                      <h4>
                        {group === "definitions" ? "Definitions" : "References"}{" "}
                        · {detail[group].length}
                        {group === "references" && detail.more ? "+" : ""}
                      </h4>
                      {detail[group].map((s, i) => (
                        <button
                          className="workRef"
                          key={i}
                          onClick={() => inspect(s)}
                        >
                          <small>{label(s)}</small>
                          <code>{s.text.trim()}</code>
                        </button>
                      ))}
                    </section>
                  ))}
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </WorkPage>
  );
}
