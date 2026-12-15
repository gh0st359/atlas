import { Lab } from "./lab";
import React, { useState, useEffect, useRef } from "react";
import { X, PanelLeft, Brain, Pin, Trash2, ArrowUpRight } from "lucide-react";
import { Btn } from "./panels";
import "./studio.css";
export function Studio({ title, children, side, toggle, close, actions }) {
  return (
    <main className="studio">
      <header>
        {!side && (
          <Btn title="Expand sidebar" onClick={() => toggle(true)}>
            <PanelLeft />
          </Btn>
        )}
        <strong>{title}</strong>
        <div className="spacer" />
        {actions}
        <Btn title="Back to session" onClick={close}>
          <X />
        </Btn>
      </header>
      <div className="studioScroll">
        <section>{children}</section>
      </div>
    </main>
  );
}
export function Tabs({ names, tab, set }) {
  return (
    <div className="studioTabs">
      {names.map((n) => (
        <button
          key={n}
          className={tab === n ? "on" : ""}
          onClick={() => set(n)}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
export function Intelligence({
  d,
  act,
  error,
  auto,
  useAuto,
  initial,
  ...shell
}) {
  const [tab, pick] = useState(initial || "Memory"),
    [res, set] = useState({ facts: [], usage: [] }),
    [text, edit] = useState(""),
    [tags, tag] = useState(""),
    [query, search] = useState(""),
    [err, warn] = useState(""),
    [policy, change] = useState(d.routing),
    [confirm, ask] = useState(""),
    [saved, ack] = useState(false);
  const seq = useRef(0);
  async function refresh(data = {}) {
    const i = ++seq.current;
    warn("");
    try {
      const next = await window.atlas.call("intelligence", {
        root: d.root,
        query,
        ...data,
      });
      if (i === seq.current) set(next);
      return true;
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    if (!d.root) return;
    const t = setTimeout(refresh, 190);
    return () => clearTimeout(t);
  }, [query]);
  const names = ["Memory", "Routing", "Usage", "Lab"];
  return (
    <Studio title="Intelligence" {...shell}>
      <h1>Intelligence</h1>
      <Tabs names={names} tab={tab} set={pick} />
      {(err || error) && <p className="error">{err || error}</p>}
      {tab === "Lab" && <Lab d={d} />}
      {tab === "Memory" && (
        <>
          <h2>What should Atlas remember?</h2>
          <p>
            Save preferences and decisions for this folder. Relevant notes go to
            your selected model with your next request. Keep private details
            out.
          </p>
          <form
            className="sheet"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await refresh({
                  action: "add",
                  text,
                  tags: tags.split(/[,\s]+/).filter(Boolean),
                })
              ) {
                edit("");
                tag("");
                search("");
              }
            }}
          >
            <textarea
              aria-label="Memory text"
              placeholder="Use a friendly tone in customer emails."
              required
              maxLength={2400}
              value={text}
              onChange={(e) => edit(e.target.value)}
            />
            <div className="row">
              <input
                aria-label="Memory tags"
                value={tags}
                onChange={(e) => tag(e.target.value)}
                placeholder="Tags to connect notes, e.g. clients, tone"
              />
              <button className="primary" disabled={!d.root || !text.trim()}>
                Save memory
              </button>
            </div>
          </form>
          <input
            placeholder="Find related memories…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <small>
            {res.facts.length} memories ·{" "}
            {res.embedding || "Local keyword and concept matching"}
          </small>
          {res.facts.map((f) => (
            <div className="sheet" key={f.id}>
              <div className="row">
                <small>
                  {f.tags.map((t) => "#" + t).join(" ")}{" "}
                  {f.links.length > 0 && " · " + f.links.length + " related"}
                </small>
                <div className="spacer" />
                <Btn
                  title={f.pinned ? "Unpin" : "Pin to every turn"}
                  onClick={() => refresh({ action: "pin", id: f.id })}
                >
                  <Pin fill={f.pinned ? "currentColor" : "none"} />
                </Btn>
                <Btn title="Forget" onClick={() => ask(f.id)}>
                  <Trash2 />
                </Btn>
              </div>
              <div className="factText">{f.text}</div>
              {confirm === f.id && (
                <div className="actions">
                  <span />
                  <button onClick={() => ask("")}>Cancel</button>
                  <button
                    className="danger"
                    onClick={() => refresh({ action: "forget", id: f.id })}
                  >
                    Forget memory
                  </button>
                </div>
              )}
            </div>
          ))}
        </>
      )}
      {tab === "Routing" && (
        <>
          <h2>Choose how Atlas handles a request</h2>
          <p>
            Use model IDs from connected providers. Enabling Auto lets each
            listed provider receive conversation context and attachments. A
            fallback can take over before an answer starts.
          </p>
          <form
            className="sheet"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act("routes", policy)) {
                ack(true);
                useAuto(true);
              }
            }}
          >
            <datalist id="policyModels">
              {d.providers.flatMap((p) =>
                p.models.map((m) => (
                  <option key={p.id + "/" + m} value={p.id + "/" + m} />
                )),
              )}
            </datalist>
            {Object.entries({
              quick: "Everyday tasks",
              deep: "Planning and analysis",
              code: "Software development",
              vision: "Images",
              fallback: "Fallback",
            }).map(([k, name]) => (
              <label key={k}>
                {name}
                <input
                  list="policyModels"
                  placeholder={
                    k === "quick"
                      ? "provider/model"
                      : k === "fallback"
                        ? "No fallback"
                        : "Use everyday model"
                  }
                  required={k === "quick"}
                  value={policy[k] || ""}
                  onChange={(e) => {
                    ack(false);
                    change({ ...policy, [k]: e.target.value });
                  }}
                />
              </label>
            ))}
            <div className="actions">
              {saved && <small>Saved</small>}
              <span />
              {auto && (
                <button type="button" onClick={() => useAuto(false)}>
                  Turn off Auto
                </button>
              )}
              <button className="primary">Save and enable Auto</button>
            </div>
          </form>
        </>
      )}
      {tab === "Usage" && (
        <>
          <h2>Model activity</h2>
          <p>
            Recent calls for this folder. Estimates use your configured rates
            and reported tokens.
          </p>
          {res.usage.length === 0 && (
            <small>No model calls recorded yet.</small>
          )}
          {res.usage.map((m) => (
            <div className="sheet" key={m.model}>
              <b>{m.model}</b>
              <div className="metrics">
                {Object.entries({
                  Calls: m.calls,
                  Errors: m.failures,
                  Tokens: m.tokens,
                  "Avg. ms": m.meanMs,
                  "Est. USD": m.priced ? m.usd.toFixed(4) : "—",
                }).map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <h2>{v.toLocaleString()}</h2>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </Studio>
  );
}
