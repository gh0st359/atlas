import { waves } from "../../src/waves.js";
import React, { useState, useEffect, useRef } from "react";
import { WorkPage } from "./code";
import {
  Plus,
  CalendarClock,
  Workflow,
  Play,
  ArrowRight,
  Check,
  LoaderCircle,
  ChevronDown,
  RefreshCw,
  Square,
  Trash2,
  CircleDot,
  Layers,
  Clock3,
} from "lucide-react";
import { Btn } from "./panels";
const api = window.atlas;
const time = (t) =>
  new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const icon = (status) =>
  status === "running" ? (
    <LoaderCircle className="spin" />
  ) : status === "done" ? (
    <Check />
  ) : status === "queued" ? (
    <Clock3 />
  ) : (
    <CircleDot />
  );
const running = (job) => ["running", "queued"].includes(job.status);

export function Missions(props) {
  const { d, warn, error, act, onArena, show } = props;
  const [rows, setRows] = useState([]),
    [id, select] = useState(""),
    [job, setJob] = useState(null),
    [pending, wait] = useState(false);
  const [goal, type] = useState(""),
    [flow, setFlow] = useState("brief"),
    [minutes, setMinutes] = useState(60),
    [retries, setRetries] = useState(0),
    [advanced, more] = useState(false),
    [roster, assign] = useState({}),
    [delay, after] = useState(0),
    [every, interval] = useState(0),
    [runs, limit] = useState(3),
    [steps, setSteps] = useState(""),
    [tokens, setTokens] = useState(90000);
  const [remove, ask] = useState(false);
  const current = useRef(0);
  const spec = d.workflows[flow],
    local = flow === "health";
  const providers = d.providers.filter(
    (p) => p.ready || ["ollama", "lmstudio", "bedrock"].includes(p.id),
  );
  function choose(next) {
    if (next !== id) current.current++;
    select(next);
    setJob(null);
    ask(false);
    warn("");
  }
  useEffect(() => {
    if (!d.root) return;
    const seq = ++current.current;
    async function refresh() {
      try {
        const res = await api.call("missions-list", { root: d.root, id });
        if (seq === current.current) {
          setRows(res.rows);
          setJob(res.job);
        }
      } catch (e) {
        if (seq === current.current) warn(e.message);
      }
    }
    refresh();
    const poll = setInterval(refresh, 1500);
    return () => {
      clearInterval(poll);
      current.current++;
    };
  }, [id, d.root]);
  async function start() {
    if (!local && !d.selected) return show("Models");
    wait(true);
    warn("");
    try {
      const models = local
        ? []
        : spec.stages.map((s) => roster[s.id] || d.selected);
      const result = await api.call("missions-add", {
        root: d.root,
        prompt: goal,
        workflow: flow,
        minutes,
        retries,
        models,
        delay: delay * 60000,
        every,
        runs: every ? runs : 1,
        tokens,
        steps: steps ? Number(steps) : null,
      });
      choose(result.id);
      setJob(result);
      type("");
      interval(0);
      after(0);
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
    }
  }
  async function control(action) {
    wait(true);
    warn("");
    try {
      const result = await api.call("missions-control", {
        root: d.root,
        id,
        action,
      });
      if (!result || result.id !== id) choose(result?.id || "");
      setJob(result);
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
    }
  }
  const valid =
    goal.trim() && delay >= 0 && (!every || (runs >= 2 && runs <= 30));
  return (
    <WorkPage
      {...props}
      title="Missions"
      actions={
        <button onClick={() => choose("")}>
          <Plus />
          New mission
        </button>
      }
    >
      <div className="workLayout missions">
        <div className="workLeft">
          <div className="row">
            <Workflow /> <b>Workspace queue</b>
          </div>
          <small>
            {rows.filter(running).length} active · {rows.length} total
          </small>
          <div className="workList">
            {rows.map((r) => (
              <button
                key={r.id}
                className={(r.id === id ? "selected " : "") + r.status}
                disabled={pending}
                onClick={() => {
                  if (id !== r.id) choose(r.id);
                }}
              >
                {icon(r.status)}
                <div>
                  <b>{r.prompt}</b>
                  <small>
                    {r.status} ·{" "}
                    {r.status === "queued"
                      ? time(r.due)
                      : r.done + "/" + r.total + " stages"}
                  </small>
                </div>
              </button>
            ))}
            {!rows.length && (
              <small>Queued runs and completed reports will appear here.</small>
            )}
          </div>
        </div>
        <div className="workDetail">
          {error && <div className="error">{error}</div>}
          {!id ? (
            <>
              <div className="emblem">
                <Workflow />
              </div>
              <h2>New mission</h2>
              <p>
                Run a workflow in the background. Continue working while it
                runs.
              </p>
              <div className="missionGrid">
                {Object.entries(d.workflows).map(([key, w]) => (
                  <button
                    key={key}
                    aria-pressed={flow === key}
                    aria-label={w.title}
                    onClick={() => {
                      setFlow(key);
                      assign({});
                    }}
                  >
                    <b>
                      {w.title}
                      {flow === key && <Check size={14} />}
                    </b>
                    <small>{w.description}</small>
                  </button>
                ))}
              </div>
              <textarea
                aria-label="Mission goal"
                className="missionGoal"
                placeholder={
                  local
                    ? "Which feature should Atlas locate?"
                    : "Describe the outcome you want…"
                }
                value={goal}
                onChange={(e) => type(e.target.value)}
              />
              <div className="stageRoute">
                {spec.stages.map((s) => (
                  <span key={s.id} title={s.prompt}>
                    {s.id}
                  </span>
                ))}
              </div>
              <button onClick={() => more(!advanced)} className="outline">
                <CalendarClock />
                {local ? "Schedule" : "Schedule, models & limits"}
                <ChevronDown size={14} />
              </button>
              {advanced && (
                <section className="missionConfig">
                  <div className="limits">
                    <label>
                      Start in minutes
                      <input
                        aria-label="Start in minutes"
                        type="number"
                        min="0"
                        value={delay}
                        onChange={(e) => after(+e.target.value)}
                      />
                    </label>
                    <label>
                      Repeat
                      <select
                        aria-label="Repeat"
                        value={every}
                        onChange={(e) => interval(+e.target.value)}
                      >
                        {[
                          [0, "Never"],
                          [3600000, "Hourly"],
                          [86400000, "Daily"],
                          [604800000, "Weekly"],
                        ].map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                    {!!every && (
                      <label>
                        Runs
                        <input
                          type="number"
                          min="2"
                          max="30"
                          value={runs}
                          onChange={(e) => limit(+e.target.value)}
                        />
                      </label>
                    )}
                  </div>
                  {!local && (
                    <>
                      <div className="limits">
                        <label>
                          Requests per stage
                          <input
                            type="number"
                            min="1"
                            placeholder="Unlimited"
                            value={steps}
                            onChange={(e) => setSteps(e.target.value)}
                          />
                        </label>
                        <label>
                          Tokens per run
                          <input
                            type="number"
                            min="1"
                            value={tokens}
                            onChange={(e) => setTokens(+e.target.value)}
                          />
                        </label>
                      </div>
                      <div className="limits">
                        <label>
                          Minutes per run
                          <input
                            type="number"
                            min="1"
                            max="1440"
                            value={minutes}
                            onChange={(e) => setMinutes(+e.target.value)}
                          />
                        </label>
                        <label>
                          Transient retries
                          <input
                            type="number"
                            min="0"
                            max="3"
                            value={retries}
                            onChange={(e) => setRetries(+e.target.value)}
                          />
                        </label>
                      </div>
                      {flow === "team" && (
                        <small>
                          Specialists use the Draft model. The coordinator can
                          add up to four read-only roles.
                        </small>
                      )}
                      {spec.stages.map((s) => (
                        <label key={s.id} className="stageModel">
                          <span>{s.id}</span>
                          <select
                            value={roster[s.id] || ""}
                            onChange={(e) =>
                              assign({ ...roster, [s.id]: e.target.value })
                            }
                          >
                            <option value="">
                              {d.selected || "Select a model"}
                            </option>
                            {providers.map((p) => (
                              <optgroup key={p.id} label={p.name}>
                                {p.models.map((m) => (
                                  <option key={m} value={p.id + "/" + m}>
                                    {p.id + "/" + m}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </label>
                      ))}
                    </>
                  )}
                </section>
              )}
              <p>
                <small>
                  Due missions run while this workspace is open or a CLI worker
                  is active.{" "}
                  {local
                    ? "Analysis stays local."
                    : "Each run sends project context and stage findings to the selected models."}
                </small>
              </p>
              <div className="row missionActions">
                {!local && (
                  <button onClick={() => show("Models")}>
                    <span>{d.selected || "Choose model"}</span>
                  </button>
                )}
                <button
                  className="primary"
                  disabled={!valid || pending}
                  onClick={start}
                >
                  <Play size={14} />
                  {delay ? "Schedule mission" : "Start mission"}
                </button>
              </div>
            </>
          ) : !job ? (
            <LoaderCircle className="spin" />
          ) : (
            <>
              <small className={"row " + job.status}>
                {icon(job.status)} {job.status} · {job.workflow} ·{" "}
                {job.id.slice(0, 8)}
              </small>
              <h2 className="missionTitle">{job.prompt}</h2>
              <div className="flowGraph">
                {waves(job.stages).map((group, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <ArrowRight />}
                    <div>
                      {group.map((s) => (
                        <button
                          key={s.id}
                          title={s.prompt}
                          className={s.status}
                          onClick={() => {
                            const el = document.getElementById("stage-" + s.id);
                            if (el) {
                              el.open = true;
                              el.scrollIntoView({ block: "nearest" });
                            }
                          }}
                        >
                          {icon(s.status)}
                          {s.id}
                        </button>
                      ))}
                    </div>
                  </React.Fragment>
                ))}
              </div>
              <small>
                {job.spent.toLocaleString()} tokens ·{" "}
                {job.status === "queued"
                  ? "Due " + time(job.due)
                  : time(job.started || job.created)}
                {job.remaining && !job.finished
                  ? " · " + job.remaining + " repeats remaining"
                  : ""}
              </small>
              <div className="row missionControls">
                {job.session && (
                  <button
                    className="primary"
                    onClick={() => act("open", job.session)}
                  >
                    Open report <ArrowRight />
                  </button>
                )}
                {running(job) ? (
                  <button
                    disabled={pending}
                    className="outline"
                    onClick={() => control("stop")}
                  >
                    <Square />
                    Stop
                  </button>
                ) : (
                  <>
                    {["failed", "stopped"].includes(job.status) && (
                      <button
                        className="primary"
                        disabled={pending}
                        onClick={() => control("resume")}
                      >
                        Resume
                      </button>
                    )}
                    <button
                      disabled={pending}
                      className="outline"
                      onClick={() => control("repeat")}
                    >
                      <RefreshCw />
                      Run again
                    </button>
                    <Btn title="Delete mission" onClick={() => ask(!remove)}>
                      <Trash2 />
                    </Btn>
                  </>
                )}
                {job.next && rows.some((r) => r.id === job.next) && (
                  <button onClick={() => choose(job.next)}>
                    Next run
                    <ArrowRight />
                  </button>
                )}
              </div>
              {remove && (
                <div className="row">
                  Remove this record? Saved sessions remain.
                  <button className="danger" onClick={() => control("remove")}>
                    Remove
                  </button>
                </div>
              )}
              {job.error && <div className="error">{job.error}</div>}
              {job.stages.map((s) => (
                <details
                  key={s.id}
                  id={"stage-" + s.id}
                  className="missionStage"
                  open={s.status === "failed" || undefined}
                >
                  <summary className={s.status}>
                    {icon(s.status)}
                    <div>
                      <b>{s.id}</b>
                      <small>
                        {s.model || "Local"} ·{" "}
                        {s.status === "running" ? s.activity : s.status}
                      </small>
                    </div>
                    <small>
                      {s.requests} calls
                      {s.attempts > 1 ? " · " + s.attempts + " attempts" : ""}
                    </small>
                    <ChevronDown size={14} />
                  </summary>
                  <div className="stageBody">
                    {s.needs.length > 0 && (
                      <small>Uses {s.needs.join(" + ")}</small>
                    )}
                    {s.prompt && <p>{s.prompt}</p>}
                    {s.error && <div className="error">{s.error}</div>}
                    {s.actions.length > 0 && (
                      <details>
                        <summary>Activity · {s.actions.length}</summary>
                        <pre>{s.actions.join("\n")}</pre>
                      </details>
                    )}
                    {s.output && <div className="stageOutput">{s.output}</div>}
                  </div>
                </details>
              ))}
              {job.stages.map((s) =>
                s.arena ? (
                  <button
                    key={s.id}
                    className="outline"
                    onClick={() => onArena(s.arena)}
                  >
                    <Layers />
                    Review in Arena
                    <ArrowRight />
                  </button>
                ) : null,
              )}
            </>
          )}
        </div>
      </div>
    </WorkPage>
  );
}
