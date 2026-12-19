import React, { useState, useEffect } from "react";
import {
  X,
  Pin,
  Check,
  FolderOpen,
  Search,
  MessageSquare,
  History,
  BookOpen,
  ArrowLeft,
  RefreshCw,
  File,
  Sun,
  Moon,
  Monitor,
  Box,
  Undo2,
  Cpu,
  ChevronRight,
} from "lucide-react";
export const base = (p) => p?.split(/[/\\]/).pop() || p;
export const key = window.atlas.platform === "darwin" ? "⌘" : "Ctrl";
export function Btn({ title, children, ...props }) {
  return (
    <button title={title} aria-label={title} className="icon" {...props}>
      {children}
    </button>
  );
}
export function Patch({ text }) {
  return (
    <pre className="patch">
      {text.split("\n").map((line, i) => (
        <div
          key={i}
          className={
            line.startsWith("+") ? "add" : line.startsWith("-") ? "sub" : ""
          }
        >
          {line || " "}
        </div>
      ))}
    </pre>
  );
}
export function Review({ s, act, busy, close }) {
  return (
    <aside className="review">
      <div className="heading">
        <b>Activity</b>
        <Btn title="Close activity" onClick={close}>
          <X />
        </Btn>
      </div>
      {s?.plan?.length > 0 && (
        <>
          <h4>Plan</h4>
          {s.plan.map((step, i) => (
            <div key={i} className={"step " + step.status}>
              <span>
                {step.status === "done" ? <Check size={13} /> : i + 1}
              </span>
              {step.text}
            </div>
          ))}
        </>
      )}
      <h4>File edits · {s?.changes.length || 0}</h4>
      {s?.changes.length ? (
        <>
          {[...s.changes].reverse().map(({ name, patch }, i) => (
            <details key={i} open={!i}>
              <summary>{name}</summary>
              <Patch text={patch} />
            </details>
          ))}
          <button
            className="outline"
            disabled={busy}
            onClick={() => act("undo")}
          >
            <Undo2 /> Undo last edit
          </button>
        </>
      ) : (
        <small>
          Edits made with Atlas file tools will appear here. Command changes
          aren’t tracked.
        </small>
      )}
    </aside>
  );
}
function Models({ data, act, close }) {
  const initial = data.selected?.split("/")[0] || "openai";
  const [id, pick] = useState(initial),
    [model, set] = useState(
      data.selected?.slice(initial.length + 1) || data.providers[0].models[0],
    );
  const [sessionOnly, setSessionOnly] = useState(false);
  const [key, secret] = useState(""),
    [name, label] = useState(""),
    [url, endpoint] = useState(""),
    [api, protocol] = useState("chat");
  const p = data.providers.find((x) => x.id === id);
  const [loading, wait] = useState(false);
  function change(id) {
    pick(id);
    setSessionOnly(false);
    secret("");
    set(data.providers.find((x) => x.id === id)?.models[0] || "");
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await act("connect", {
            id: p ? id : name,
            model,
            key,
            sessionOnly,
            baseUrl: p ? undefined : url,
            api,
          })
        )
          close();
      }}
    >
      <label>
        Provider
        <select value={id} onChange={(e) => change(e.target.value)}>
          {data.providers.map((x) => (
            <option value={x.id} key={x.id}>
              {x.name}
              {x.ready ? "  ·  connected" : ""}
            </option>
          ))}
          <option value="custom">Custom endpoint…</option>
        </select>
      </label>
      {!p && (
        <>
          <div className="pair">
            <label>
              Short name
              <input
                required
                placeholder="my-server"
                value={name}
                onChange={(e) => label(e.target.value)}
              />
            </label>
            <label>
              Protocol
              <select value={api} onChange={(e) => protocol(e.target.value)}>
                {data.protocols.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Base URL
            <input
              required
              type="url"
              placeholder="http://localhost:8000/v1"
              value={url}
              onChange={(e) => endpoint(e.target.value)}
            />
          </label>
        </>
      )}
      <label>
        Model ID
        <div className="row">
          <input
            list="models"
            value={model}
            onFocus={(e) => e.target.select()}
            onChange={(e) => set(e.target.value)}
            required
            placeholder="Enter model name"
          />
          {!!p && id !== "bedrock" && (
            <button
              className="outline"
              type="button"
              title="Refresh model list with saved credentials"
              disabled={loading}
              onClick={async () => {
                wait(true);
                await act("discover", id);
                wait(false);
              }}
            >
              <RefreshCw className={loading ? "spin" : ""} />
            </button>
          )}
        </div>
        <datalist id="models">
          {p?.models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </label>
      {!["ollama", "lmstudio", "bedrock"].includes(id) && (
        <label>
          API key
          <input
            type="password"
            autoComplete="off"
            required={!!p && !p.ready}
            value={key}
            placeholder={
              p?.ready
                ? "Configured · enter to replace"
                : p?.env || "Optional for local endpoints"
            }
            onChange={(e) => secret(e.target.value)}
          />
        </label>
      )}
      {!!key.trim() && (
        <label>
          Key storage
          <select
            value={sessionOnly ? "temporary" : "secure"}
            onChange={(e) => setSessionOnly(e.target.value === "temporary")}
          >
            <option value="secure">Save securely on this device</option>
            <option value="temporary">This session only</option>
          </select>
        </label>
      )}
      <small>
        {sessionOnly && key.trim()
          ? "Keep this key in memory until you close the Atlas window. No Keychain access for this key. Any saved key stays in place."
          : p?.temporary && !key.trim()
            ? "Using a temporary key until this window closes. Any saved key is available again after that."
            : id === "bedrock"
              ? "Uses your AWS credential chain and region."
              : id === "lmstudio" || id === "ollama"
                ? "Start your local server and use its installed model ID."
                : p?.legacy
                  ? "Legacy plaintext key. Enter it again to use secure storage."
                  : "Uses your OS credential store or ATLAS_VAULT_KEY. Provider environment variables take precedence."}
      </small>
      <div className="actions">
        {p?.temporary && (
          <button
            type="button"
            className="outline"
            onClick={() => act("remove-temporary", id)}
          >
            Forget temporary key
          </button>
        )}
        {!p?.temporary && (p?.stored || p?.name === id) && (
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (await act("disconnect", id)) close();
            }}
          >
            Disconnect
          </button>
        )}
        <span />
        <button
          className="outline"
          type="button"
          onClick={() => change("custom")}
        >
          Custom endpoint
        </button>
        <button type="submit" className="primary">
          Use model
        </button>
      </div>
    </form>
  );
}
function SkillEditor({ data, act, close }) {
  const [text, write] = useState(""),
    [name, setName] = useState(""),
    [pending, wait] = useState(false),
    [error, warn] = useState("");
  const id = data.session.id;
  useEffect(
    () => () => {
      window.atlas.call("skill-cancel", { id }).catch(() => {});
    },
    [id],
  );
  async function draft() {
    wait(true);
    warn("");
    try {
      const result = await window.atlas.call("skill-draft", {
        id,
        model: data.selected,
      });
      write(result.text);
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        if (await act("skill-save", { id, name, text })) close();
        wait(false);
      }}
    >
      <small>
        Write your own instructions or draft a procedure from this session.
        Saved skills are available to Atlas in all workspaces on this computer.
      </small>
      <label>
        Skill name
        <input
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={48}
          placeholder="review-migrations"
        />
      </label>
      <label>
        Instructions
        <textarea
          className="notes skillText"
          disabled={pending}
          required
          maxLength={16000}
          placeholder="When to use this skill, what to do, and how to check the result…"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {text ? (
        <small>
          Remove private details and review every instruction. To use it, open
          Search or type /skill {name || "name"} followed by your task.
        </small>
      ) : data.selected ? (
        <small>
          Drafting sends conversation excerpts, tool names and completion status
          to {data.selected}. Raw tool output and attached files are excluded.
        </small>
      ) : (
        <small>Choose a model to draft from a conversation.</small>
      )}
      <div className="actions">
        {!text && data.selected && (
          <button
            type="button"
            className="outline"
            onClick={draft}
            disabled={pending}
          >
            <BookOpen />
            {pending ? "Drafting…" : "Draft with model"}
          </button>
        )}
        <span />
        <button type="button" onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          type="submit"
          disabled={!name || !text.trim() || pending}
        >
          Save skill
        </button>
      </div>
    </form>
  );
}

function Timeline({ act, data, close }) {
  const [items, set] = useState(null),
    [point, select] = useState(null),
    [plan, preview] = useState(null),
    [error, warn] = useState(""),
    [pending, wait] = useState(false);
  const id = data.session.id;
  useEffect(() => {
    window.atlas
      .call("timeline", { id })
      .then(set)
      .catch((e) => warn(e.message));
  }, [id]);
  async function pick(t) {
    select(t);
    preview(null);
    warn("");
    if (!t.restorable) return;
    wait(true);
    try {
      preview(
        await window.atlas.call("timeline-preview", { id, number: t.number }),
      );
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    } finally {
      wait(false);
    }
  }
  async function go(restore) {
    wait(true);
    if (
      await act("timeline-branch", {
        id,
        number: point.number,
        restore,
        stamp: plan?.stamp,
      })
    )
      close();
    wait(false);
  }
  return (
    <>
      {point ? (
        <>
          <button
            disabled={pending}
            className="outline"
            onClick={() => {
              select(null);
              warn("");
            }}
          >
            <ArrowLeft />
            All turns
          </button>
          <h4>Before turn {point.number}</h4>
          <p className="turnPrompt">{point.prompt}</p>
          {pending && <small>Checking changes…</small>}
          {plan ? (
            <>
              <small>
                Restore {plan.files.length} tracked{" "}
                {plan.files.length === 1 ? "file" : "files"} in this workspace.
                Commands and external actions are unchanged. The original
                session stays available.
              </small>
              <div className="restoreFiles">
                {plan.files.map((f) => (
                  <details
                    open={plan.files.length === 1 || undefined}
                    key={f.name}
                  >
                    <summary>
                      {f.name} · {f.operation}
                    </summary>
                    <Patch text={f.patch} />
                  </details>
                ))}
              </div>
            </>
          ) : (
            !pending &&
            !error && (
              <small>
                Branch the conversation up to this point. There are no tracked
                file changes to restore.
              </small>
            )
          )}
        </>
      ) : (
        <>
          <small>
            Select a turn to branch just before it. Review any tracked edits
            before restoring files.
          </small>
          <div className="results turnList">
            {items?.toReversed().map((t) => (
              <button key={t.number} onClick={() => pick(t)}>
                <b>{t.number}</b>
                <span>{t.prompt}</span>
                {t.edits > 0 && (
                  <small>
                    {t.edits} {t.edits === 1 ? "edit" : "edits"}
                  </small>
                )}
                <ChevronRight />
              </button>
            ))}
            {items?.length === 0 && <p>No conversation turns yet.</p>}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
      {point && (
        <div className="actions">
          <span />
          <button
            className={plan ? "outline" : "primary"}
            disabled={pending}
            onClick={() => go(false)}
          >
            Branch chat only
          </button>
          {plan && (
            <button
              className="primary"
              disabled={pending}
              onClick={() => go(true)}
            >
              <History />
              Restore &amp; branch
            </button>
          )}
        </div>
      )}
    </>
  );
}
function Finder({ items, onPick, root, openSession }) {
  const [q, set] = useState(""),
    [index, focus] = useState(0);
  const [result, save] = useState(null);
  useEffect(() => {
    const query = q.trim();
    if (!root || query.length < 2 || query.length > 200) return;
    let live = true;
    const timer = setTimeout(
      () =>
        window.atlas
          .call("recall", { root, query })
          .then((res) => {
            if (live) save({ ...res, q });
          })
          .catch(() => {
            if (live) save(null);
          }),
      180,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, root]);
  const hits = result?.q === q ? result.matches : [];
  const shown = items
    .filter((t) =>
      (t.name + " " + (t.detail || "")).toLowerCase().includes(q.toLowerCase()),
    )
    .slice(0, 100)
    .concat(
      hits.map((r) => ({
        name: r.title,
        detail: "Turn " + r.number,
        excerpt: r.excerpt,
        icon: History,
        action: () => openSession(r.id),
      })),
    );
  return (
    <>
      <div className="filter">
        <Search />
        <input
          autoFocus
          placeholder={root ? "Search commands and conversations…" : "Search…"}
          value={q}
          onChange={(e) => {
            set(e.target.value);
            focus(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && shown[index]) onPick(shown[index]);
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const n = Math.max(
                0,
                Math.min(
                  shown.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
              focus(n);
              document
                .getElementById("option" + n)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
      </div>
      <div className="results">
        {shown.length ? (
          shown.map(({ name, icon: Icon, detail, excerpt }, i) => (
            <button
              id={"option" + i}
              key={i}
              className={i === index ? "selected" : ""}
              onClick={() => onPick(shown[i])}
            >
              <Icon />
              <span className={excerpt ? "excerpt" : ""}>
                {name}
                {excerpt && <em>{excerpt}</em>}
              </span>
              <small>{detail}</small>
            </button>
          ))
        ) : (
          <p>No matches</p>
        )}
      </div>
    </>
  );
}
export function Modal({
  panel,
  show,
  data,
  target,
  act,
  commands,
  preview,
  editPage,
  addPage,
  shortcuts,
  pins,
  togglePin,
  still,
  setStill,
  attach,
  error,
  clear,
}) {
  const close = () => show("");
  const [paths, update] = useState([]);
  useEffect(() => {
    if (panel === "Attach files") window.atlas.call("files").then(update);
  }, [panel]);
  const [name, set] = useState(target?.title || "");
  const [notes, write] = useState(data.memory);
  let content;
  if (panel === "Workspace memory")
    content = (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act("memory", { text: notes, previous: data.memory }))
            close();
        }}
      >
        <small>
          Atlas includes these notes in every request for this workspace. Keep
          secrets out.
        </small>
        <textarea
          className="notes"
          autoFocus
          placeholder="Conventions, test commands, preferences…"
          value={notes}
          maxLength={8000}
          onChange={(e) => write(e.target.value)}
        />
        <div className="actions">
          <small>{notes.length} / 8,000</small>
          <span />
          <button className="primary">Save notes</button>
        </div>
      </form>
    );
  if (panel === "Models") content = <Models {...{ data, act, close }} />;
  if (panel === "Review web text" && preview)
    content = (
      <div className="webReview">
        <small>{preview.url}</small>
        <textarea
          aria-label="Web text"
          value={preview.text}
          maxLength={18000}
          onChange={(e) => editPage({ ...preview, text: e.target.value })}
        />
        <small>
          {preview.truncated ? "First 18,000 characters. " : ""}
          {preview.selection ? "Selected text" : "Page text"} · Edit what you
          want to share. The URL and text will be included when you send your
          message.
        </small>
        <div className="actions">
          <span />
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            disabled={!preview.text.trim()}
            onClick={() => {
              close();
              addPage(preview);
            }}
          >
            Add to message
          </button>
        </div>
      </div>
    );
  if (panel === "Tools")
    content = (
      <div className="toolShelf">
        {shortcuts.map(({ icon: Icon, id, name, detail, action }, i) => {
          const pinned = pins.includes(id);
          return (
            <React.Fragment key={id}>
              {i === 0 && <h4>Work with Atlas</h4>}
              {i === 3 && <h4>Advanced</h4>}
              <div className="pinRow">
                <button
                  autoFocus={i === 0}
                  aria-label={name}
                  onClick={() => {
                    close();
                    action();
                  }}
                >
                  <Icon />
                  <div>
                    {name}
                    <small>{detail}</small>
                  </div>
                </button>
                <Btn
                  title={(pinned ? "Unpin " : "Pin ") + name}
                  aria-pressed={pinned}
                  onClick={() => togglePin(id)}
                >
                  <Pin fill={pinned ? "currentColor" : "none"} />
                </Btn>
              </div>
            </React.Fragment>
          );
        })}
        <p className="muted">Pin a tool to keep it in the sidebar.</p>
      </div>
    );
  if (panel === "Settings")
    content = (
      <>
        <button className="setting" onClick={() => show("Models")}>
          <Cpu /> Model <small>{data.selected || "Configure"}</small>
          <ChevronRight />
        </button>
        {data.root && (
          <button
            className="setting"
            style={{ marginTop: 8 }}
            onClick={() => show("Workspace memory")}
          >
            <File />
            Workspace memory
            <small>{data.memory ? "Edit notes" : "Add notes"}</small>
            <ChevronRight />
          </button>
        )}
        <label>
          Appearance
          <div className="segments">
            {[
              ["light", Sun],
              ["dark", Moon],
              ["system", Monitor],
            ].map(([value, Icon]) => (
              <button
                key={value}
                className={data.theme === value ? "on" : ""}
                onClick={() => act("theme", value)}
              >
                <Icon />
                {value}
              </button>
            ))}
          </div>
        </label>
        <label>
          Motion
          <div className="segments">
            {["Follow system", "Reduce motion"].map((name, i) => (
              <button
                key={name}
                className={still === !!i ? "on" : ""}
                aria-pressed={still === !!i}
                onClick={() => setStill(!!i)}
              >
                {name}
              </button>
            ))}
          </div>
        </label>
        <label>
          Reasoning effort
          <select
            value={data.reasoning}
            onChange={(e) => act("reasoning", e.target.value)}
          >
            {["off", "low", "medium", "high"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <small>
          Optional for compatible models. Off uses the provider default.
        </small>
        <h4>Skills · {data.skills.length}</h4>
        <small>
          {data.skills.join(", ") ||
            "Add SKILL.md files to .agents/skills/<name>/"}
        </small>
        <h4>MCP servers · {data.servers.length}</h4>
        <small>
          {data.servers.join(", ") ||
            "Add trusted servers to your configuration."}
        </small>
        <h4>
          Atlas {data.version} · {data.arch}
        </h4>
        <div className="location">{data.configPath}</div>
      </>
    );
  if (panel === "Workspace")
    content = (
      <Finder
        items={[
          { icon: FolderOpen, name: "Open folder…" },
          ...data.recent.map((p) => ({ icon: Box, name: base(p), detail: p })),
        ]}
        onPick={async (t) => {
          if (await act("workspace", t.detail)) close();
        }}
      />
    );
  if (panel === "Create skill")
    content = <SkillEditor {...{ data, act, close }} />;
  if (panel === "Timeline") content = <Timeline {...{ act, data, close }} />;
  if (panel === "Search")
    content = (
      <Finder
        root={data.root}
        openSession={(id) => act("open", id)}
        items={[
          ...commands,
          ...data.sessions.map((s) => ({
            name: s.title,
            icon: MessageSquare,
            detail: "Session",
            action: () => act("open", s.id),
          })),
        ]}
        onPick={(t) => {
          close();
          t.action();
        }}
      />
    );
  if (panel === "Attach files")
    content = (
      <Finder
        items={paths.map((name) => ({ name, icon: File }))}
        onPick={(t) => {
          attach(t.name);
          close();
        }}
      />
    );
  if (panel === "Rename session")
    content = (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (name.trim() && (await act("rename", { ...target, name })))
            close();
        }}
      >
        <input
          autoFocus
          required
          aria-label="Session title"
          maxLength={100}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <div className="actions">
          <span />
          <button className="primary" disabled={!name.trim()}>
            Save
          </button>
        </div>
      </form>
    );
  if (panel === "Delete session")
    content = (
      <>
        <p>
          Delete “{target.title}” and its undo history? Your files will stay
          unchanged.
        </p>
        <div className="actions">
          <span />
          <button onClick={close}>Cancel</button>
          <button
            className="danger outline"
            onClick={async () => {
              if (await act("remove", target)) close();
            }}
          >
            Delete permanently
          </button>
        </div>
      </>
    );
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="modal" role="dialog" aria-label={panel}>
        <div className="heading">
          <strong>{panel}</strong>
          <Btn title="Close" onClick={close}>
            <X />
          </Btn>
        </div>
        {content}
        {error && (
          <button className="error" onClick={clear}>
            {error}
            <X />
          </button>
        )}
      </div>
    </div>
  );
}
