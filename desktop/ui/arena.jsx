import React, { useEffect, useState } from "react";
import {
  Folder,
  ChevronDown,
  History,
  ChevronRight,
  PanelLeft,
  Plus,
  ArrowRight,
  GitCompareArrows,
  Layers,
  ShieldCheck,
  Check,
  LoaderCircle,
  Square,
  Minus,
  Clock3,
  FileDiff,
  Terminal,
  Activity,
  X,
  FileCode,
  SlidersHorizontal,
  ArrowLeft,
} from "lucide-react";
import { Btn, base } from "./panels";
import "./arena.css";

const api = window.atlas;
const names = ["Minimal", "Robust", "Performance", "Clarity"];
const pending = [
  "queued",
  "starting",
  "working",
  "checking",
  "repairing",
  "thinking",
];
const commas = (n) => n.toLocaleString();
const duration = (t) => (t / 1000).toFixed(1) + "s";
const markers = ["A", "B", "C", "D"];

export function Unified({ patch }) {
  let a = 0,
    b = 0;
  return (
    <div className="unified">
      {patch
        .split("\n")
        .slice(3)
        .map((text, i) => {
          const m = text.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
          if (m) {
            a = +m[1];
            b = +m[2];
            return (
              <div key={i} className="hunk">
                {text}
              </div>
            );
          }
          if (!text || text.startsWith("\\")) return null;
          const plus = text.startsWith("+"),
            minus = text.startsWith("-");
          return (
            <div key={i} className={plus ? "add" : minus ? "sub" : ""}>
              <span>{!plus && a++}</span>
              <span>{!minus && b++}</span>
              <code>{text}</code>
            </div>
          );
        })}
    </div>
  );
}
function Verify({ lane, busy, onRun }) {
  const [check, command] = useState(lane.verification?.check || ""),
    [trusted, trust] = useState(false);
  return (
    <details className="lateCheck">
      <summary>
        <ShieldCheck />
        {lane.verification ? "Run checks again" : "Verify staged patch"}
        <ChevronDown />
      </summary>
      <div className="checkCommand">
        <Terminal />
        <input
          disabled={busy}
          aria-label="Check staged patch"
          placeholder="e.g. node --test"
          value={check}
          onChange={(e) => {
            command(e.target.value);
            trust(false);
          }}
        />
      </div>
      <label className="authorize">
        <input
          type="checkbox"
          disabled={busy}
          checked={trusted}
          onChange={(e) => trust(e.target.checked)}
        />
        I trust this command to run the original project and generated code
        twice each, with my account permissions.
      </label>
      <button
        className="outline"
        disabled={busy || !check.trim() || !trusted}
        onClick={() => {
          trust(false);
          onRun(check, trusted);
        }}
      >
        {busy ? <LoaderCircle className="spin" /> : <Terminal />}Run checks
      </button>
    </details>
  );
}

function Details({ lane, data }) {
  const [tab, pick] = useState(lane.verification ? "Checks" : "Changes");
  const tabs = [
    ["Changes", FileDiff, lane.edits.length],
    ["Checks", Terminal, lane.checks.length],
    ["Activity", Activity, lane.actions.length],
  ];
  const check = (v, title, i) => (
    <details
      key={title}
      className="patchbox"
      open={i === lane.checks.length - 1}
    >
      <summary>
        <ChevronRight />
        <span>{title}</span>
        <small>{duration(v.ms)}</small>
        <b className={v.passed ? "passed" : "failed"}>
          {v.passed ? "Passed" : "Failed"}
        </b>
      </summary>
      <pre>{v.output}</pre>
    </details>
  );
  return (
    <>
      <div className="tabs">
        {tabs.map(([name, Icon, count]) => (
          <button
            className={tab === name ? "active" : ""}
            key={name}
            onClick={() => pick(name)}
          >
            <Icon />
            {name}
            <em>{count}</em>
          </button>
        ))}
      </div>
      {lane.error && <div className="error">{lane.error}</div>}
      {tab === "Changes" && (
        <>
          {lane.reduced && (
            <div className="confirmation">
              <ShieldCheck />
              Smaller patch verified. Open Checks to review the discarded
              change.
            </div>
          )}
          {lane.answer && (
            <details className="answer">
              <summary>
                <ChevronRight />
                {lane.local ? "Repair summary" : "Agent summary"}
              </summary>
              <p>{lane.answer}</p>
            </details>
          )}
          {!lane.edits.length && (
            <div className="quiet">
              <FileCode />
              {pending.includes(lane.status)
                ? "Waiting for the first patch"
                : "No changes to review"}
            </div>
          )}
          {lane.edits.map((e) => (
            <details className="patchbox" open key={e.name}>
              <summary>
                <ChevronRight />
                <span>{e.name}</span>
                <b className="passed">+{e.adds}</b>
                <b className="failed">−{e.deletes}</b>
              </summary>
              <Unified patch={e.patch} />
            </details>
          ))}
        </>
      )}
      {tab === "Checks" && (
        <>
          {data.check || lane.verification ? (
            <>
              <pre>$ {lane.verification?.check || data.check}</pre>
              {data.baseline && check(data.baseline, "Baseline", -1)}
              {lane.checks.map((v, i) =>
                check(v, v.label || "Attempt " + (i + 1), i),
              )}
            </>
          ) : (
            <div className="quiet">No verification command supplied</div>
          )}
        </>
      )}
      {tab === "Activity" && (
        <div className="timeline">
          {lane.actions.map(({ name, detail, error }, i) => (
            <div key={i}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <b>{name}</b>
              <code>
                {detail}
                {error && <div className="failed">{error}</div>}
              </code>
            </div>
          ))}
          {!lane.actions.length && <div className="quiet">No tool calls</div>}
        </div>
      )}
    </>
  );
}
export function Arena({
  data: d,
  initial,
  runId,
  busy,
  wait,
  show,
  act,
  close,
  side,
  toggle,
  error,
  warn,
}) {
  const [run, set] = useState(),
    [stage, phase] = useState(""),
    [selected, select] = useState(0);
  const [history, record] = useState([]),
    [list, expand] = useState(false);
  const [prompt, type] = useState(initial || ""),
    [models, choose] = useState([d.selected || "", d.selected || ""]);
  const [check, command] = useState(""),
    [trusted, allow] = useState(false),
    [advanced, options] = useState(false);
  const [salvage, trim] = useState(false);
  const [local, setLocal] = useState(false),
    [target, setTarget] = useState(""),
    [line, setLine] = useState(""),
    [trials, setTrials] = useState(12);
  const [sources, setSources] = useState([]);
  useEffect(() => {
    if (!local || !d.root || busy || run) return;
    let stale = false;
    api
      .call("files")
      .then((files) => {
        if (!stale)
          setSources(files.filter((name) => /\.[cm]?js$/i.test(name)));
      })
      .catch((e) => warn(e.message));
    return () => {
      stale = true;
    };
  }, [local, d.root, busy, run]);
  const ready = local
    ? target.trim() &&
      check.trim() &&
      trials >= 1 &&
      trials <= 32 &&
      (!line || +line >= 1)
    : prompt.trim();
  const [repairs, retry] = useState(1),
    [steps, limit] = useState(""),
    [tokens, budget] = useState(120000);
  const [confirm, ask] = useState(false);
  const updateHistory = () =>
    api
      .call("arena-list")
      .then(record)
      .catch((e) => warn(e.message));
  useEffect(() => {
    updateHistory();
    if (runId)
      api
        .call("arena-review", runId)
        .then(load)
        .catch((e) => warn(e.message));
    return api.subscribe((e) => {
      if (e.type === "arena") {
        set(e.run);
        phase(e.stage);
      }
      if (e.type === "lane")
        set((r) =>
          r?.id === e.id
            ? {
                ...r,
                lanes: r.lanes.map((l) =>
                  l.number === e.lane.number ? e.lane : l,
                ),
              }
            : r,
        );
    });
  }, []);
  useEffect(() => {
    if (d.selected) choose((prev) => prev.map((m) => m || d.selected));
  }, [d.selected]);
  const lane = run?.lanes[selected];
  const available = d.providers.filter(
    (p) => p.ready || ["ollama", "lmstudio", "bedrock"].includes(p.id),
  );
  function load(run) {
    set(run);
    select(
      Math.max(
        0,
        run.lanes.findIndex((l) => l.status === "passed"),
      ),
    );
    expand(false);
    ask(false);
  }
  function reset() {
    set(null);
    select(0);
    ask(false);
    warn("");
    expand(false);
    allow(false);
  }
  async function verify(check, trusted) {
    if (busy) return;
    wait(true);
    ask(false);
    warn("");
    phase("checking");
    try {
      set(
        await api.call("arena-verify", {
          root: d.root,
          id: run.id,
          number: lane.number,
          check,
          trusted,
        }),
      );
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
    }
  }
  async function start() {
    if (!d.root) return show("Workspace");
    if (!local && !d.selected) return show("Models");
    if (!ready || busy) return;
    reset();
    wait(true);
    try {
      const run = await api.call("arena-run", {
        prompt: local ? "Repair " + target.trim() : prompt,
        models: local ? [] : models,
        repair: local
          ? {
              file: target.trim(),
              line: line ? Number(line) : undefined,
              trials,
            }
          : undefined,
        check,
        repairs: local ? 0 : repairs,
        salvage: !local && salvage,
        steps: local || !steps ? null : Number(steps),
        tokens: local ? 120000 : tokens,
        trusted,
      });
      load(run);
    } catch (e) {
      set(null);
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
      updateHistory();
    }
  }
  const status = busy
    ? stage === "baseline"
      ? "Checking baseline"
      : stage === "snapshot"
        ? "Copying project"
        : "Running"
    : run?.finished
      ? "Completed"
      : "Interrupted";
  const count = run?.lanes.filter((l) => l.status === "passed").length;
  return (
    <main className="arena">
      <header>
        {!side && (
          <Btn title="Expand sidebar" onClick={() => toggle(true)}>
            <PanelLeft />
          </Btn>
        )}
        <button
          className="folder"
          disabled={busy}
          onClick={() => show("Workspace")}
        >
          <Folder />
          {base(d.root) || "Select workspace"}
          <ChevronDown size={14} />
        </button>
        <span className="slash">/</span>
        <b>Arena</b>
        <div className="spacer" />
        <div className="anchor">
          <button disabled={busy} onClick={() => expand(!list)}>
            <History />
            History <ChevronDown size={13} />
          </button>
          {list && (
            <div className="popup session">
              <small>Previous runs</small>
              {history.map((r) => (
                <button
                  key={r.id}
                  onClick={async () => {
                    try {
                      load(await api.call("arena-review", r.id));
                    } catch (e) {
                      warn(e.message);
                    }
                  }}
                >
                  <span>{r.prompt}</span>
                  {r.applied && <Check />}
                </button>
              ))}
              {!history.length && <small>No saved runs</small>}
            </div>
          )}
        </div>
        {run && (
          <button disabled={busy} onClick={reset}>
            <Plus />
            New run
          </button>
        )}
        <Btn title="Back to session" disabled={busy} onClick={close}>
          <X />
        </Btn>
      </header>
      <div className="arenaScroll">
        <section className="arenaInner">
          {error && (
            <button className="error" onClick={() => warn("")}>
              {error}
              <X />
            </button>
          )}
          {!run ? (
            <>
              <div className="arenaHero">
                <div className="arenaModes">
                  <div className="emblem">
                    {local ? <FileCode /> : <GitCompareArrows />}
                  </div>
                  <div className="modeSwitch">
                    <button
                      aria-pressed={!local}
                      onClick={() => {
                        setLocal(false);
                        allow(false);
                      }}
                    >
                      Compare agents
                    </button>
                    <button
                      aria-pressed={local}
                      onClick={() => {
                        setLocal(true);
                        allow(false);
                      }}
                    >
                      Local repair
                    </button>
                  </div>
                </div>
                <h1>{local ? "Find a small fix" : "Compare solutions"}</h1>
                <p>
                  {local
                    ? "Try single changes to JavaScript operators and methods against a failing test. No model required."
                    : "Give up to four agents the same task. Review their patches before anything is applied."}
                </p>
              </div>
              {local ? (
                <div className="limits repairFields">
                  <label>
                    JavaScript source
                    <input
                      list="repair-list"
                      value={target}
                      autoFocus
                      placeholder="src/filename.js"
                      onChange={(e) => {
                        allow(false);
                        setTarget(e.target.value);
                      }}
                    />
                    <datalist id="repair-list">
                      {sources.map((file) => (
                        <option key={file} value={file} />
                      ))}
                    </datalist>
                  </label>
                  <label>
                    Line{" "}
                    <input
                      type="number"
                      min="1"
                      placeholder="Any"
                      value={line}
                      onChange={(e) => {
                        allow(false);
                        setLine(e.target.value);
                      }}
                    />
                  </label>
                  <label>
                    Max trials{" "}
                    <input
                      type="number"
                      min="1"
                      max="32"
                      value={trials}
                      onChange={(e) => {
                        allow(false);
                        setTrials(+e.target.value);
                      }}
                    />
                  </label>
                </div>
              ) : (
                <>
                  <textarea
                    className="task"
                    aria-label="Arena task"
                    autoFocus
                    placeholder="What should the agents implement?"
                    value={prompt}
                    onChange={(e) => type(e.target.value)}
                  />
                  <div className="sectionTitle">
                    <b>Candidates</b>
                    <span />
                    <button onClick={() => show("Models")}>
                      Configure models
                    </button>
                  </div>
                  <div className="roster">
                    {models.map((model, i) => (
                      <div className="candidate" key={i}>
                        <span className={"letter l" + i}>{markers[i]}</span>
                        <b>{names[i]}</b>
                        <select
                          aria-label={"Model " + markers[i]}
                          value={model}
                          onChange={(e) =>
                            choose(
                              models.map((m, j) =>
                                j === i ? e.target.value : m,
                              ),
                            )
                          }
                        >
                          {!model && <option value="">Select model</option>}
                          {available.map((p) => (
                            <optgroup label={p.name} key={p.id}>
                              {p.models.map((m) => (
                                <option key={m} value={p.id + "/" + m}>
                                  {p.id + "/" + m}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        <Btn
                          title="Remove candidate"
                          disabled={
                            models.length === 1 || i !== models.length - 1
                          }
                          onClick={() => choose(models.slice(0, -1))}
                        >
                          <Minus />
                        </Btn>
                      </div>
                    ))}
                  </div>
                  {models.length < 4 && (
                    <button
                      className="more"
                      onClick={() => choose([...models, d.selected || ""])}
                    >
                      <Plus />
                      Add candidate
                    </button>
                  )}
                </>
              )}
              <div className="sectionTitle">
                <b>Verification</b>
                <small>{local ? "Required" : "Optional"}</small>
              </div>
              <div className="checkCommand">
                <Terminal />
                <input
                  aria-label="Verification command"
                  placeholder="e.g. node --test"
                  value={check}
                  onChange={(e) => {
                    allow(false);
                    command(e.target.value);
                  }}
                />
              </div>
              <small>
                Each attempt uses a fresh copy. Ignored files and installed
                dependencies are excluded.
              </small>
              {local && (
                <div className="repairNote">
                  <ShieldCheck />
                  <div>
                    <b>Review before applying</b>
                    <p>
                      Atlas checks the original, tries up to {trials} edits in
                      separate copies, then repeats both checks to confirm the
                      first passing change.
                    </p>
                  </div>
                </div>
              )}
              {check.trim() && (
                <label className="authorize">
                  <input
                    type="checkbox"
                    checked={trusted}
                    onChange={(e) => allow(e.target.checked)}
                  />
                  I trust this command to run project and generated code with my
                  account permissions, including retries.
                </label>
              )}
              {!local && check.trim() && (
                <label className="authorize">
                  <input
                    type="checkbox"
                    checked={salvage}
                    onChange={(e) => trim(e.target.checked)}
                  />
                  Try smaller patches after a failed repair · up to six extra
                  checks per candidate
                </label>
              )}
              {!local && advanced && (
                <div className="limits">
                  <label>
                    Requests per attempt
                    <input
                      type="number"
                      min="1"
                      placeholder="Unlimited"
                      value={steps}
                      onChange={(e) => limit(e.target.value)}
                    />
                  </label>
                  <label>
                    Repairs per candidate
                    <select
                      value={repairs}
                      onChange={(e) => retry(+e.target.value)}
                    >
                      {[0, 1, 2, 3].map((i) => (
                        <option key={i}>{i}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Tokens per candidate
                    <input
                      type="number"
                      min="1"
                      value={tokens}
                      onChange={(e) => budget(+e.target.value)}
                    />
                  </label>
                </div>
              )}
              <div className="actions">
                {!local ? (
                  <button onClick={() => options(!advanced)}>
                    <SlidersHorizontal />
                    Run limits
                  </button>
                ) : (
                  <small>Local only · No model requests</small>
                )}
                <span />
                <button
                  onClick={start}
                  className="primary"
                  disabled={!ready || busy || (!!check.trim() && !trusted)}
                >
                  {!d.root
                    ? "Choose workspace"
                    : local
                      ? "Find repair"
                      : !d.selected
                        ? "Select model"
                        : "Run Arena"}
                  <ArrowRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="sectionTitle">
                <small className="runTag">
                  <Layers /> {status} · {run.id.slice(0, 8)}
                </small>
                <span />
                {busy && (
                  <button className="outline" onClick={() => act("stop")}>
                    <Square />
                    Stop run
                  </button>
                )}
              </div>
              <h2>{run.prompt}</h2>
              <div className="facts">
                <span>
                  {run.lanes.length}{" "}
                  {run.lanes.length === 1 ? "candidate" : "candidates"}
                </span>
                <i />{" "}
                <span>
                  {commas(run.lanes.reduce((n, l) => n + l.tokens, 0))} tokens
                </span>
                {run.snapshot && (
                  <>
                    <i />
                    <span>{commas(run.snapshot.count)} source files</span>
                  </>
                )}
                {(run.check || run.lanes.some((l) => l.verification)) && (
                  <>
                    <i />
                    <span>{count} passed</span>
                  </>
                )}
              </div>
              <div className="laneGrid">
                {run.lanes.map((l, i) => (
                  <button
                    key={i}
                    className={"lane " + (selected === i ? "chosen" : "")}
                    onClick={() => {
                      select(i);
                      ask(false);
                    }}
                  >
                    <div>
                      <span className={"letter l" + i}>{markers[i]}</span>
                      <b>{l.strategy}</b>
                    </div>
                    <small title={l.model}>{l.model}</small>
                    <div className={l.status}>
                      {pending.includes(l.status) ? (
                        <LoaderCircle className="spin" />
                      ) : l.status === "passed" ? (
                        <Check />
                      ) : (
                        <FileDiff />
                      )}
                      {l.status}
                      <span />
                      {duration(l.elapsed)}
                    </div>
                  </button>
                ))}
              </div>
              <div className="summaryline">
                <small>
                  <Clock3 />
                  {lane.local
                    ? lane.checks.length + " checks after baseline"
                    : lane.requests +
                      " requests · " +
                      commas(lane.tokens) +
                      " tokens"}
                </small>
                <span />
                {run.applied ? (
                  <button
                    className="outline"
                    onClick={() => act("open", run.applied.session)}
                  >
                    <Check />
                    Applied {markers[run.applied.number - 1]} · Open session
                  </button>
                ) : (
                  !busy &&
                  run.finished &&
                  ["ready", "passed"].includes(lane.status) && (
                    <button className="primary" onClick={() => ask(true)}>
                      Apply patch <ArrowRight />
                    </button>
                  )
                )}
              </div>
              {confirm && (
                <div className="confirmation">
                  <ShieldCheck />
                  Apply {lane.edits.length} file{" "}
                  {lane.edits.length === 1 ? "change" : "changes"} from{" "}
                  {lane.strategy}?
                  {!run.check && !lane.verification && " No checks were run."}
                  <span />
                  <button onClick={() => ask(false)}>Cancel</button>
                  <button
                    className="primary"
                    onClick={async () => {
                      ask(false);
                      await act("arena-apply", {
                        id: run.id,
                        number: lane.number,
                      });
                    }}
                  >
                    Confirm apply
                  </button>
                </div>
              )}
              {!run.check &&
                !run.applied &&
                run.finished &&
                (lane.status === "ready" || lane.verification) && (
                  <Verify
                    key={run.id + "-verify-" + selected}
                    lane={lane}
                    busy={busy}
                    onRun={verify}
                  />
                )}
              <Details
                key={run.id + selected + (lane.verification?.at || "")}
                lane={lane}
                data={run}
              />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
