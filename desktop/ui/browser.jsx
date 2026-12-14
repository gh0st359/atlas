import React, { useEffect, useState } from "react";
import { Globe, Camera, ArrowUpRight, Trash2, Plus, X } from "lucide-react";
import { Studio, Tabs } from "./intelligence";
import { Btn } from "./panels";
export function Browser({ d, wait, busy, attach, show, ...shell }) {
  const [tab, pick] = useState("Browser"),
    [url, visit] = useState(""),
    [device, size] = useState("desktop"),
    [steps, edit] = useState([]),
    [res, set] = useState({ rows: [] }),
    [err, warn] = useState(""),
    [compare, baseline] = useState(""),
    [diff, overlay] = useState(false),
    [windows, list] = useState([]),
    [shot, preview] = useState(null);
  const item = res.item;
  async function request(data = {}) {
    warn("");
    overlay(false);
    if (data.run) wait(true);
    try {
      set(await window.atlas.call("browser", { root: d.root, ...data }));
      if (data.remove === compare) baseline("");
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      if (data.run) wait(false);
    }
  }
  useEffect(() => {
    if (d.root) request();
  }, []);
  async function capture(w) {
    warn("");
    try {
      if (!w) {
        preview(null);
        list(await window.atlas.call("capture-windows"));
      } else
        preview({
          name: w.name,
          image: await window.atlas.call("capture-window", w),
        });
    } catch (e) {
      warn(e.message);
    }
  }
  const selected = tab === "Window" ? shot : item;
  return (
    <Studio
      {...shell}
      title="Visual workspace"
      actions={
        busy && (
          <button onClick={() => window.atlas.call("stop")}>Cancel</button>
        )
      }
    >
      <h1>See what’s on screen</h1>
      <Tabs
        names={["Browser", "Window", "History"]}
        tab={tab}
        set={(n) => {
          if (!busy) {
            pick(n);
            warn("");
          }
        }}
      />
      {!d.root ? (
        <button className="primary" onClick={() => show("Workspace")}>
          Choose a folder
        </button>
      ) : (
        <>
          {tab === "Browser" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                request({
                  run: { url, device, steps, compare: compare || undefined },
                });
              }}
            >
              <p>
                Open a page in a fresh browser, check a workflow or compare it
                with an earlier capture. Text and screenshots are saved in your
                local profile.
              </p>
              <div className="sheet">
                <div className="row">
                  <Globe />
                  <input
                    type="url"
                    required
                    aria-label="Page URL"
                    value={url}
                    placeholder="https://…"
                    onChange={(e) => visit(e.target.value)}
                  />
                  <select
                    aria-label="Viewport"
                    value={device}
                    onChange={(e) => {
                      size(e.target.value);
                      baseline("");
                    }}
                  >
                    {["desktop", "phone", "tablet"].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </div>
                {steps.map((s, i) => {
                  const change = (part) =>
                    edit(
                      steps.map((x, j) => (i === j ? { ...x, ...part } : x)),
                    );
                  return (
                    <div key={i} className="row webStep">
                      <select
                        aria-label="Action"
                        value={s.action}
                        onChange={(e) =>
                          change({ action: e.target.value, value: "" })
                        }
                      >
                        {["expect", "click", "fill", "press", "scroll"].map(
                          (a) => (
                            <option key={a}>{a}</option>
                          ),
                        )}
                      </select>
                      <input
                        value={s.target}
                        required
                        placeholder={
                          s.action === "fill"
                            ? "Field label"
                            : "Text or css:selector"
                        }
                        onChange={(e) => change({ target: e.target.value })}
                      />
                      {["press", "fill"].includes(s.action) && (
                        <input
                          placeholder={s.action === "press" ? "Enter" : "Value"}
                          value={s.value}
                          onChange={(e) => change({ value: e.target.value })}
                        />
                      )}
                      <Btn
                        type="button"
                        title="Remove step"
                        onClick={() => edit(steps.filter((_, j) => j !== i))}
                      >
                        <X />
                      </Btn>
                    </div>
                  );
                })}
                <div className="actions">
                  <button
                    type="button"
                    disabled={steps.length >= 20}
                    onClick={() =>
                      edit([
                        ...steps,
                        { action: "expect", target: "", value: "" },
                      ])
                    }
                  >
                    <Plus />
                    Add step
                  </button>
                  <span />
                  <select
                    aria-label="Compare with"
                    value={compare}
                    onChange={(e) => baseline(e.target.value)}
                  >
                    <option value="">No comparison</option>
                    {res.rows
                      .filter((r) => r.device === device)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title.slice(0, 25)} · {r.id.slice(0, 5)}
                        </option>
                      ))}
                  </select>
                  <button disabled={busy || !url} className="primary">
                    <Camera />
                    {busy ? "Capturing…" : "Capture"}
                  </button>
                </div>
              </div>
              {steps.length > 0 && (
                <small>
                  Actions can submit data or change a website. Use a trusted
                  test page. Never enter secrets.
                </small>
              )}
            </form>
          )}
          {tab === "Window" && (
            <>
              <p>
                Choose a visible window to capture once. Review the image before
                attaching it to a message. Your system may ask for screen
                recording access.
              </p>
              <button className="outline" onClick={() => capture()}>
                List open windows
              </button>
              {!shot &&
                windows.map((w) => (
                  <button
                    key={w.id}
                    className="setting"
                    onClick={() => capture(w)}
                  >
                    {w.name}
                    <ArrowUpRight />
                  </button>
                ))}
            </>
          )}
          {tab === "History" && (
            <>
              {!res.rows.length && <small>No saved pages yet.</small>}
              {res.rows.map((r) => (
                <div className="row webHistory" key={r.id}>
                  <button
                    onClick={() => {
                      request({ id: r.id });
                      visit(r.url);
                      size(r.device);
                      edit([]);
                      baseline("");
                      pick("Browser");
                    }}
                  >
                    {r.title || r.url}
                  </button>
                  <span className="spacer" />
                  <small>
                    {r.device} · {r.id.slice(0, 5)}
                  </small>
                  <Btn
                    title="Delete capture"
                    onClick={() => request({ remove: r.id })}
                  >
                    <Trash2 />
                  </Btn>
                </div>
              ))}
            </>
          )}
          {err && <p className="error">{err}</p>}
          {tab !== "History" && selected && (
            <>
              <h2>{selected.title || selected.name || selected.url}</h2>
              {selected.device && (
                <small>
                  {selected.width} × {selected.height} · {selected.missingAlt}{" "}
                  images missing alt text ·{" "}
                  {selected.overflow ? "Horizontal overflow" : "Fits viewport"}{" "}
                  · {selected.errors.length} page errors
                </small>
              )}
              <div className="actions">
                {selected.diff && (
                  <button className="outline" onClick={() => overlay(!diff)}>
                    {selected.percentage}% changed ·{" "}
                    {diff ? "Show page" : "View differences"}
                  </button>
                )}
                <span />
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => attach(diff ? selected.diff : selected.image)}
                >
                  Attach to chat <ArrowUpRight />
                </button>
              </div>
              <img
                className="pageShot"
                alt="Capture preview"
                src={diff ? selected.diff : selected.image}
              />
              {selected.device && (
                <details>
                  <summary>Text and page diagnostics</summary>
                  <pre>
                    {selected.text}
                    {"\n\n"}
                    {selected.errors.join("\n")}
                    {"\n"}
                    {selected.blocked.map((t) => "Blocked · " + t).join("\n")}
                  </pre>
                </details>
              )}
            </>
          )}
        </>
      )}
    </Studio>
  );
}
