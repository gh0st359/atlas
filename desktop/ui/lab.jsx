import React, { useEffect, useState } from "react";
export function Lab({ d }) {
  const [file, setFile] = useState("examples/lab.json"),
    [models, setModels] = useState(d.selected || ""),
    [rounds, repeat] = useState(1),
    [improve, revise] = useState(false),
    [list, setList] = useState([]),
    [result, setResult] = useState(null),
    [name, setName] = useState(""),
    [error, warn] = useState(""),
    [busy, working] = useState(false),
    [progress, note] = useState("");
  async function call(action, id) {
    working(true);
    warn("");
    note("");
    try {
      const response = await window.atlas.call("lab", {
        root: d.root,
        action,
        id,
        name,
        file,
        models: models
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
        rounds,
        improve,
      });
      setList(response.list);
      setResult(response.result);
      if (response.saved) note("Saved " + response.saved);
    } catch (e) {
      warn(e.message);
    } finally {
      working(false);
    }
  }
  useEffect(() => {
    if (d.root) call("list");
    return window.atlas.subscribe((e) => {
      if (e.type === "lab")
        note(e.finished + " of " + e.total + " checks complete");
    });
  }, [d.root]);
  return (
    <>
      <h2>Which model fits this task?</h2>
      <p>
        Compare answers against your own examples. To test an improved
        instruction, choose one model and include a few examples reserved for
        the final check.
      </p>
      <form
        className="sheet"
        onSubmit={(e) => {
          e.preventDefault();
          call("run");
        }}
      >
        <label>
          JSON or JSONL file in this folder
          <input
            required
            value={file}
            onChange={(e) => setFile(e.target.value)}
          />
        </label>
        <label>
          Models, separated by commas
          <input
            required
            value={models}
            placeholder="provider/model"
            onChange={(e) => setModels(e.target.value)}
          />
        </label>
        <div className="row">
          <select
            aria-label="Repeats"
            value={rounds}
            onChange={(e) => repeat(Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} × per example
              </option>
            ))}
          </select>
          <select
            aria-label="Experiment"
            value={improve ? "improve" : "compare"}
            onChange={(e) => revise(e.target.value === "improve")}
          >
            <option value="compare">Compare models</option>
            <option value="improve">Improve instruction</option>
          </select>
          <div className="spacer" />
          {busy ? (
            <button type="button" onClick={() => window.atlas.call("stop")}>
              Stop
            </button>
          ) : (
            <button className="primary" disabled={!d.root}>
              Run checks
            </button>
          )}
        </div>
        <small>
          These examples go to the selected providers. Calls can incur charges.
          Tools stay off. Limit of 60,000 reported tokens, checked between
          requests.
        </small>
      </form>
      {error && <p className="error">{error}</p>}
      {progress && <p role="status">{progress}</p>}
      {result && (
        <>
          <h2>
            {result.name} · {result.status}
          </h2>
          {result.error && <p className="error">{result.error}</p>}
          {result.scores.map((s) => (
            <div className="sheet" key={s.id}>
              <strong>
                {s.model} · {s.id}
              </strong>
              <div className="metrics">
                <div>
                  <h2>
                    {s.passed} / {s.total}
                  </h2>
                  Passed
                </div>
                <div>
                  <h2>{s.holdout}</h2>Reserved passes
                </div>
                <div>
                  <h2>{s.medianMs} ms</h2>Median
                </div>
                <div>
                  <h2>{s.tokens}</h2>Tokens
                </div>
              </div>
            </div>
          ))}
          {result.proposal && (
            <div className="sheet">
              <strong>Proposed instruction</strong>
              <pre>{result.proposal}</pre>
              {result.eligible ? (
                <div className="row">
                  <input
                    placeholder="new-skill"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <button
                    disabled={!name || busy}
                    onClick={() => call("adopt", result.id)}
                  >
                    Save skill
                  </button>
                </div>
              ) : (
                <small>
                  Save requires gains on both sets, with no errors or
                  regressions.
                </small>
              )}
            </div>
          )}
          {result.rows.map((r, i) => (
            <details key={i}>
              <summary>
                {r.passed ? "✓" : "×"} {r.id} · {r.variant} · trial {r.round}
                {r.heldOut ? " · reserved" : ""}
              </summary>
              <pre>
                {[r.error, ...(r.errors || []), r.text]
                  .filter(Boolean)
                  .join("\n")}
              </pre>
            </details>
          ))}
        </>
      )}
      <h2>Recent experiments</h2>
      {list.length === 0 && <p>Completed checks will appear here.</p>}
      {list.slice(0, 20).map((a) => (
        <button
          disabled={busy}
          className="sheet"
          key={a.id}
          onClick={() => call("show", a.id)}
        >
          {a.name} · {new Date(a.time).toLocaleString()} · {a.status}
        </button>
      ))}
    </>
  );
}
