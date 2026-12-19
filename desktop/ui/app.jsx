import { Dock, BrowserApproval } from "./dock";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import Markdown from "react-markdown";
import gfm from "remark-gfm";
import {
  ArrowUp,
  Globe,
  LayoutGrid,
  Pin,
  Square,
  SquarePen,
  Folder,
  FolderOpen,
  Search,
  Settings,
  PanelLeft,
  PanelRight,
  MessageSquare,
  ChevronDown,
  ChevronRight,
  Compass,
  GitFork,
  History,
  BookOpen,
  MoreHorizontal,
  FileDiff,
  File,
  Copy,
  Check,
  Box,
  X,
  Trash2,
  Download,
  TextCursorInput,
  LoaderCircle,
  Cpu,
  Activity,
  Paperclip,
  ScanLine,
  Route,
  ShieldCheck,
  ShieldAlert,
  ClipboardList,
  Zap,
  Layers,
  CodeXml,
  Workflow,
  Brain,
  Camera,
  PanelsTopLeft,
} from "lucide-react";
import { Browser } from "./browser";
import { Intelligence } from "./intelligence";
import { Missions } from "./missions";
import { Code } from "./code";
import { Arena } from "./arena";
import { Logo, Terrain } from "./art";
import { Btn, Modal, Review, Patch, base, key } from "./panels";
import "./style.css";

const Workbench = React.lazy(() => import("./workbench"));
const modes = {
  agent: ["Agent", Box, "Work with files, tools and the web"],
  chat: ["Chat", MessageSquare, "Use this conversation and attachments only"],
  plan: ["Plan", ClipboardList, "Read files and propose a plan"],
  edit: ["Edit", Zap, "Apply file edits automatically"],
};
const starters = [
  [
    Compass,
    "Organize files",
    "Look at the files in this folder. Suggest a clearer organization and show a short list of proposed changes before changing anything.",
  ],
  [
    ScanLine,
    "Compare options",
    "Compare the options in the documents here. Make a table of benefits, costs and unknowns. Cite each document and flag anything I need to confirm.",
  ],
  [
    Route,
    "Make a plan",
    "Turn my notes into a step-by-step plan. Identify decisions and deadlines.\n\nMy notes: ",
  ],
];
const api = window.atlas;
function CopyText({ text, label = "Copy response" }) {
  const [copied, set] = useState(false);
  return (
    <Btn
      title={copied ? "Copied" : label}
      onClick={async () => {
        await api.call("copy-text", text);
        set(true);
        setTimeout(() => set(false), 1500);
      }}
    >
      {copied ? <Check /> : <Copy />}
    </Btn>
  );
}
function linkDomain(href) {
  try {
    return new URL(href).hostname;
  } catch {
    return "";
  }
}
function Thread({ browse, messages, draft, status, output, tool, busy }) {
  const ref = useRef(),
    pin = useRef(true);
  useEffect(() => {
    if (pin.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [messages, draft, output, status]);
  return (
    <div
      className="scroll"
      ref={ref}
      onScroll={(e) => {
        const t = e.target;
        pin.current = t.scrollHeight - t.scrollTop - t.clientHeight < 90;
      }}
    >
      <div className="conversation">
        {messages.map((m, i) => {
          if (m.role === "user")
            return (
              <div key={i} className="promptTurn">
                <div className="question">
                  {m.text}
                  {m.files?.map((f, i) => (
                    <small key={i + f}>
                      <Paperclip size={13} /> {f}
                    </small>
                  ))}
                </div>
                {m.text && (
                  <div className="responseTools promptTools">
                    <CopyText text={m.text} label="Copy prompt" />
                  </div>
                )}
              </div>
            );
          if (m.role === "notice") return <small key={i}>{m.text}</small>;
          if (m.role === "tool") {
            const call = messages
              .slice(0, i)
              .reverse()
              .find((x) => x.calls?.some((c) => c.id === m.id))
              ?.calls.find((c) => c.id === m.id);
            return (
              <details className={"tool " + (m.error ? "failed" : "")} key={i}>
                <summary>
                  {m.error ? <X /> : <Check />}
                  {m.name === "browser" ? "Browser" : m.name}
                  <span>
                    {m.name === "browser" &&
                      ((typeof call?.args?.url === "string" && call.args.url) ||
                        (typeof call?.args?.search === "string" &&
                          call.args.search) ||
                        (call?.args?.steps?.length
                          ? call.args.steps.length === 1 &&
                            typeof call.args.steps[0]?.action === "string"
                            ? call.args.steps[0].action
                            : call.args.steps.length + " actions"
                          : "Read tab"))}
                    {call?.args?.path ||
                      call?.args?.command ||
                      call?.args?.query}
                  </span>
                  <ChevronRight />
                </summary>
                <pre>
                  {JSON.stringify(call?.args, null, 2)}
                  {"\n\n" + m.text}
                </pre>
              </details>
            );
          }
          if (!m.text) return null;
          return (
            <article key={i}>
              <div className="by">
                <Logo size={19} />
                Atlas <small>{m.model}</small>
              </div>
              <Markdown
                remarkPlugins={[gfm]}
                components={{
                  a: ({ children, href }) =>
                    /^https?:\/\//i.test(href) ? (
                      <a
                        href={href}
                        className="link"
                        title={"Open in browser · " + href}
                        onClick={(e) => {
                          e.preventDefault();
                          browse(href);
                        }}
                      >
                        {children} <small>({linkDomain(href)})</small>
                      </a>
                    ) : (
                      <span>{children}</span>
                    ),
                  img: ({ alt }) => <span>{alt}</span>,
                }}
              >
                {m.text}
              </Markdown>
              <div className="responseTools">
                <CopyText text={m.text} />
              </div>
            </article>
          );
        })}
        {draft && <article className="partial">{draft}</article>}
        {busy && (
          <div className="live">
            <LoaderCircle className="spin" />
            {tool || status || "Starting"}
          </div>
        )}
        {output && <pre>{output}</pre>}
      </div>
    </div>
  );
}

const tools = [
  {
    id: "bench",
    icon: PanelsTopLeft,
    name: "Workbench",
    detail: "Write documents, edit files and use the terminal",
  },
  {
    id: "missions",
    icon: Workflow,
    name: "Missions",
    detail: "Schedule tasks and follow their progress",
  },
  {
    id: "browser",
    icon: Camera,
    name: "Visual workspace",
    detail: "Capture windows and compare page snapshots",
  },
  {
    id: "intelligence",
    icon: Brain,
    name: "Intelligence",
    detail: "Manage memory, model routing and usage",
  },
  {
    id: "code",
    icon: CodeXml,
    name: "Code intelligence",
    detail: "Explore definitions, references and renames",
  },
  {
    id: "arena",
    icon: Layers,
    name: "Arena",
    detail: "Compare solutions, check and repair code",
  },
];
function HistoryMenu({ menu: { anchor, row }, pop, manage }) {
  const menu = useRef();
  const { right, top, bottom } = anchor.getBoundingClientRect();
  useEffect(() => {
    const close = () => pop("");
    window.addEventListener("resize", close);
    menu.current.firstElementChild.focus({ preventScroll: true });
    return () => window.removeEventListener("resize", close);
  }, [anchor, pop]);
  return (
    <div
      ref={menu}
      role="menu"
      aria-label={"Options for " + row.title}
      className="popup historyMenu"
      style={{
        left: Math.max(8, right - 164),
        ...(bottom + 108 <= window.innerHeight
          ? { top: bottom + 4, bottom: "auto" }
          : { bottom: window.innerHeight - top + 4 }),
      }}
      onKeyDown={(e) => {
        if (e.key === "Tab") {
          anchor.focus({ preventScroll: true });
          pop("");
        } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
          e.preventDefault();
          const { firstElementChild: first, lastElementChild: last } =
            e.currentTarget;
          (e.key === "Home" || (e.key !== "End" && e.target === last)
            ? first
            : last
          ).focus();
        }
      }}
    >
      <button role="menuitem" onClick={() => manage("Rename session", row)}>
        <TextCursorInput /> Rename
      </button>
      <button
        role="menuitem"
        className="danger"
        onClick={() => manage("Delete session", row)}
      >
        <Trash2 /> Delete
      </button>
    </div>
  );
}
function App() {
  const [pins, pin] = useState(() =>
    tools
      .filter((t) => localStorage.getItem("pin-" + t.id) === "yes")
      .map((t) => t.id),
  );
  function togglePin(id) {
    const active = pins.includes(id);
    localStorage.setItem("pin-" + id, active ? "no" : "yes");
    pin(active ? pins.filter((t) => t !== id) : [...pins, id]);
  }
  // IPC event delivery and invoke() completion use different channels. A
  // late delta or message must never duplicate the saved answer.
  const activeTurn = useRef(null);
  const [still, reduce] = useState(
    () => localStorage.getItem("still") === "yes",
  );
  const [access, grant] = useState(null);
  const [d, set] = useState(),
    [prompt, type] = useState(""),
    [files, attach] = useState([]),
    [mode, change] = useState("agent");
  // Full access belongs to this open Agent conversation only. It never
  // travels in the saved chat, settings, model context or background jobs.
  useEffect(() => {
    grant(null);
  }, [d?.session?.id, d?.root, mode]);
  const [panel, show] = useState(""),
    [target, setTarget] = useState(),
    [menu, pop] = useState(""),
    [sidebar, toggle] = useState(true),
    [review, inspect] = useState(false);
  const [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [ask, confirm] = useState(),
    [stream, push] = useState([]);
  const [draft, write] = useState(""),
    [status, update] = useState(""),
    [tool, log] = useState(""),
    [output, print] = useState("");
  const [screen, screenshot] = useState(null);
  const [auto, useAuto] = useState(false);
  const [view, changeView] = useState(""),
    [queued, queue] = useState(0);
  const [live, setLive] = useState(""),
    [runId, setRunId] = useState();
  const [dock, openDock] = useState(null),
    [wide, expand] = useState(false);
  const [page, addPage] = useState(null),
    [preview, editPage] = useState(null);
  const [compact, small] = useState(() => window.innerWidth < 1100);
  useEffect(() => {
    const handle = () => small(window.innerWidth < 1100);
    window.addEventListener("resize", handle);
    return () => window.removeEventListener("resize", handle);
  }, []);
  const side = sidebar && !(compact && dock);
  function hideBrowser() {
    openDock(null);
    expand(false);
    focus();
  }
  function browse(url) {
    if (view && busy) return;
    navigate("");
    inspect(false);
    openDock({ url });
    expand(false);
  }
  function reviewPage(v) {
    editPage(v);
    show("Review web text");
  }
  function navigate(next, id) {
    if (next) {
      openDock(null);
      expand(false);
    }
    warn("");
    pop("");
    changeView(next);
    setRunId(id);
  }
  const input = useRef(),
    picker = useRef(),
    generation = useRef(0);
  const [picked, selectFiles] = useState([]),
    [reading, read] = useState(false),
    [dropping, drag] = useState(false);
  function clearPicked() {
    generation.current++;
    addPage(null);
    editPage(null);
    selectFiles([]);
    read(false);
    api.call("clear-picked").catch((e) => warn(e.message));
  }
  async function addFiles(files) {
    if (!files.length || busy || reading || panel || view) return;
    const version = generation.current;
    warn("");
    read(true);
    try {
      const { items, errors } = await api.attach(files);
      if (version !== generation.current) return;
      selectFiles(items);
      if (errors.length) warn(errors.join("\n"));
    } catch (e) {
      if (version === generation.current) warn(e.message);
    } finally {
      if (version === generation.current) {
        read(false);
        focus();
      }
    }
  }
  useEffect(() => {
    const prevent = (e) => {
      e.preventDefault();
      if (e.type === "drop") drag(false);
    };
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);
  const [dark, isDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const change = (e) => isDark(e.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  async function act(op, data) {
    pop("");
    warn("");
    try {
      const result = await api.call(op, data);
      if (op === "send") activeTurn.current = null;
      if (result) {
        // The saved transcript includes this turn. Drop the transient copy in
        // the same React update so it never renders alongside the saved one.
        if (op === "send") {
          push([]);
          write("");
        }
        set(result);
        if (
          [
            "workspace",
            "new",
            "open",
            "fork",
            "timeline-branch",
            "arena-apply",
            "code-apply",
          ].includes(op) ||
          (op === "remove" && result.session?.id !== d.session?.id)
        ) {
          if (op === "workspace" && result.session?.id === d.session?.id)
            return result;
          if (op !== "workspace") {
            navigate("");
            expand(false);
          }
          if (op !== "workspace" || d.root) clearPicked();
          attach([]);
          screenshot(null);
          if (op !== "workspace") type("");
          push([]);
          inspect(false);
        }
      }
      return result;
    } catch (e) {
      warn(e.message.replace(/^.*?Error: /, ""));
    }
  }
  function focus() {
    setTimeout(() => input.current?.focus(), 20);
  }
  function fresh() {
    show("");
    act("new");
    focus();
  }
  useEffect(() => {
    act("state");
    return api.subscribe((e) => {
      if (e.turnId && e.turnId !== activeTurn.current) return;
      if (e.type === "session-title")
        set((prev) =>
          prev?.session?.id === e.row.id
            ? {
                ...prev,
                session: { ...prev.session, ...e.row },
                sessions: [
                  e.row,
                  ...prev.sessions.filter((t) => t.id !== e.row.id),
                ],
              }
            : prev,
        );
      if (e.type === "context")
        log(e.model + " · " + e.memories.length + " memories");
      if (e.type === "mission") setLive(e.status === "running" ? e.root : "");
      if (e.type === "mission-finished")
        set((prev) =>
          prev?.root === e.root ? { ...prev, sessions: e.sessions } : prev,
        );
      if (e.type === "mission-error") warn(e.text);
      if (e.type === "status") {
        update(e.text);
        log("");
        print("");
      }
      if (e.type === "delta") write((s) => s + e.text);
      if (e.type === "unsent") type(e.text);
      if (e.type === "message") {
        if (e.message.role === "user") queue((n) => Math.max(0, n - 1));
        push((a) => [...a, e.message]);
        write("");
        log("");
        print("");
      }
      if (e.type === "tool")
        log(e.call.name + "  " + (e.call.args?.path || ""));
      if (e.type === "output") print((s) => (s + e.text).slice(-3000));
      if (e.type === "worker") log("Researching · " + e.text);
      if (e.type === "plan")
        set((s) => ({ ...s, session: { ...s.session, plan: e.steps } }));
      if (e.type === "web-reveal") {
        expand(false);
        inspect(false);
        openDock((prev) => prev || { agent: true });
      }
      if (e.type === "approval") {
        expand(false);
        confirm(e);
      }
      if (["failure", "warning"].includes(e.type)) warn(e.text);
    });
  }, []);
  useEffect(() => {
    function keys(e) {
      if (e.key === "Escape") {
        if (panel) show("");
        else if (menu) {
          menu.anchor?.focus({ preventScroll: true });
          pop("");
        } else if (busy) act("stop");
        else if (wide) expand(false);
        else if (dock) hideBrowser();
        else if (view && !busy) navigate("");
        else inspect(false);
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        !panel &&
        !dock &&
        e.key.toLowerCase() === "l" &&
        !(busy && view)
      ) {
        e.preventDefault();
        browse();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !busy && !panel) {
        const action = {
          ...(e.shiftKey && !view
            ? { o: () => picker.current?.click() }
            : { o: () => act("workspace") }),
          k: () => {
            pop("");
            show("Search");
          },
          ...(e.shiftKey ? { a: () => navigate("arena") } : {}),
          n: fresh,
          b: () => {
            if (dock && compact) hideBrowser();
            toggle(!side);
          },
          ",": () => show("Settings"),
        }[e.key.toLowerCase()];
        if (action) {
          e.preventDefault();
          action();
        }
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [prompt, d?.session?.id]);
  if (!d)
    return (
      <div className="splash">
        <Logo />
      </div>
    );
  const s = d.session;
  const messages = [...(s?.messages || []), ...stream];
  const empty = !messages.length;
  const [label, Mode] = modes[mode];
  const full = mode === "agent" && !!s && access === s.id;
  async function submit() {
    if (reading) return;
    if (busy) {
      if (!prompt.trim()) return;
      try {
        await api.call("steer", prompt);
        queue((n) => n + 1);
        type("");
      } catch (e) {
        warn(e.message);
      }
      return;
    }
    if (!d.root) return show("Workspace");
    if (!d.selected && !auto) return show("Models");
    if (!prompt.trim()) return focus();
    const task = prompt.trim();
    push([
      {
        role: "user",
        text: task,
        files: [...files, ...picked.map((f) => f.name)],
      },
    ]);
    type("");
    wait(true);
    pop("");
    activeTurn.current = crypto.randomUUID();
    const result = await act("send", {
      turnId: activeTurn.current,
      fullAccessFor: full ? s.id : null,
      prompt: task,
      still: still || matchMedia("(prefers-reduced-motion: reduce)").matches,
      screen,
      files,
      picked: picked.map((f) => f.id),
      page,
      mode,
      model: auto ? "auto" : d.selected,
    });
    activeTurn.current = null;
    if (!result || result.session.messages.length === s.messages.length)
      type(task);
    else {
      attach([]);
      clearPicked();
      screenshot(null);
    }
    push([]);
    write("");
    log("");
    print("");
    update("");
    confirm(null);
    wait(false);
    queue(0);
    focus();
  }
  const shortcuts = tools.map((t) => ({ ...t, action: () => navigate(t.id) }));
  const commands = [
    {
      icon: Globe,
      name: "Browser",
      detail: key + " L",
      action: () => browse(),
    },
    ...shortcuts,
    {
      icon: Paperclip,
      name: "Attach files from computer",
      detail: key + " Shift O",
      action: () => {
        navigate("");
        picker.current.click();
      },
    },
    {
      icon: LayoutGrid,
      name: "Tools",
      detail: "Pin shortcuts to the sidebar",
      action: () => show("Tools"),
    },
    ...["Memory", "Routing", "Usage", "Lab"].map((tab) => ({
      icon: Brain,
      name: tab,
      detail: "Intelligence",
      action: () => navigate("intelligence", tab),
    })),
    {
      icon: PanelLeft,
      name: side ? "Collapse sidebar" : "Expand sidebar",
      detail: key + " B",
      action: () => {
        if (compact && dock) hideBrowser();
        toggle(!side);
      },
    },
    { icon: SquarePen, name: "New session", detail: key + " N", action: fresh },
    {
      icon: FolderOpen,
      name: "Open workspace",
      detail: key + " O",
      action: () => act("workspace"),
    },
    { icon: Cpu, name: "Switch model", action: () => show("Models") },
    {
      icon: Settings,
      name: "Settings",
      detail: key + " ,",
      action: () => show("Settings"),
    },
    ...(d.root
      ? [
          {
            icon: BookOpen,
            name: "Create skill",
            detail: "Write or draft from session",
            action: () => show("Create skill"),
          },
          ...d.skills
            .filter((name) => !/\s/.test(name))
            .map((name) => ({
              icon: BookOpen,
              name: "Use skill · " + name,
              detail: "Add to prompt",
              action: () => {
                navigate("");
                type(
                  "/skill " +
                    name +
                    " " +
                    prompt.replace(/^\/skill\s+\S+\s*/, ""),
                );
                focus();
              },
            })),
          {
            icon: Paperclip,
            name: "Find file in workspace",
            action: () => {
              navigate("");
              show("Attach files");
            },
          },
          {
            icon: History,
            name: "Timeline",
            detail: "Rewind or branch",
            action: () => show("Timeline"),
          },
          {
            icon: FileDiff,
            name: "Review changes",
            action: () => {
              navigate("");
              hideBrowser();
              inspect(true);
            },
          },
        ]
      : []),
    ...Object.entries(modes).map(([k, [name, icon, detail]]) => ({
      name: name + " mode",
      icon,
      detail,
      action: () => change(k),
    })),
  ];
  function menuToggle(name) {
    pop(menu === name ? "" : name);
  }
  function manage(panel, { id, title, updated } = s) {
    setTarget({ root: d.root, id, title, updated });
    pop("");
    show(panel);
  }
  function answer(allow) {
    act("answer", { id: ask.id, allow });
    confirm(null);
  }
  const theme = d.theme === "system" ? (dark ? "dark" : "light") : d.theme;
  return (
    <div
      className={"app " + theme + (still ? " still" : "") + " " + api.platform}
      onMouseDown={(e) => {
        if (!e.target.closest(".popup,.trigger")) pop("");
      }}
    >
      {side && (
        <aside className="sidebar">
          <header>
            <div className="brand">
              <Logo size={27} />
              Atlas
            </div>
            <Btn title="Collapse sidebar" onClick={() => toggle(false)}>
              <PanelLeft />
            </Btn>
          </header>
          <nav aria-label="Main">
            <button className="new" disabled={busy} onClick={fresh}>
              <SquarePen />
              New session<kbd>{key} N</kbd>
            </button>
            <button
              disabled={busy}
              aria-label="Search"
              onClick={() => show("Search")}
            >
              <Search /> Search<kbd>{key} K</kbd>
            </button>
            <button
              aria-label="Browser"
              aria-pressed={!!dock}
              className={dock ? "on" : ""}
              disabled={busy && !!view}
              onClick={() => (dock ? hideBrowser() : browse())}
            >
              <Globe /> Browser <kbd>{key} L</kbd>
            </button>
            <button
              disabled={busy}
              className={view && !pins.includes(view) ? "on" : ""}
              aria-label="Tools"
              onClick={() => show("Tools")}
            >
              <LayoutGrid /> Tools
              {live && d.root === live && (
                <LoaderCircle className="spin" size={14} />
              )}
              <ChevronRight className="pushEnd" size={14} />
            </button>
            {shortcuts
              .filter((t) => pins.includes(t.id))
              .map(({ icon: Icon, id, name, action, detail }) => (
                <div key={id} className={"pinRow " + (view === id ? "on" : "")}>
                  <button disabled={busy} title={detail} onClick={action}>
                    <Icon />
                    {name}
                  </button>
                  <Btn title={"Unpin " + name} onClick={() => togglePin(id)}>
                    <Pin />
                  </Btn>
                </div>
              ))}
          </nav>
          <div
            className="recent"
            onScroll={() => {
              if (menu.anchor) pop("");
            }}
          >
            <h4>Sessions</h4>
            {d.sessions.length ? (
              d.sessions.map((t) => (
                <div
                  key={t.id}
                  className={
                    "sessionRow" + (!view && t.id === s?.id ? " current" : "")
                  }
                >
                  <button
                    disabled={busy}
                    title={t.title}
                    onClick={() => act("open", t.id)}
                  >
                    <MessageSquare />
                    <span>{t.title}</span>
                  </button>
                  <button
                    className="trigger icon"
                    disabled={busy}
                    aria-label={"Options for " + t.title}
                    aria-haspopup="menu"
                    aria-expanded={menu.row?.id === t.id}
                    onClick={(e) =>
                      pop(
                        menu.row?.id === t.id
                          ? ""
                          : { row: t, anchor: e.currentTarget },
                      )
                    }
                  >
                    <MoreHorizontal />
                  </button>
                </div>
              ))
            ) : (
              <div className="muted">Your sessions will appear here.</div>
            )}
          </div>
          {menu.row && <HistoryMenu menu={menu} pop={pop} manage={manage} />}
          <footer>
            <button disabled={busy} onClick={() => show("Workspace")}>
              <FolderOpen />
              Open workspace
            </button>
            <button disabled={busy} onClick={() => show("Settings")}>
              <Settings />
              Settings<kbd>{key} ,</kbd>
            </button>
          </footer>
        </aside>
      )}
      {view === "bench" ? (
        <React.Suspense fallback={<main />}>
          <Workbench
            key={d.root}
            {...{ d, side, toggle, busy, wait, show }}
            close={() => navigate("")}
            initial={runId}
            attach={(f) => {
              attach([...new Set([...files, f])]);
              navigate("");
              focus();
            }}
          />
        </React.Suspense>
      ) : view === "browser" ? (
        <Browser
          key={d.root}
          {...{ d, show, wait, busy, side, toggle }}
          close={() => navigate("")}
          attach={(image) => {
            screenshot(image);
            navigate("");
            focus();
          }}
        />
      ) : view === "intelligence" ? (
        <Intelligence
          key={d.root + (runId || "")}
          initial={runId}
          {...{ d, act, side, toggle, error, auto, useAuto }}
          close={() => navigate("")}
        />
      ) : view === "missions" ? (
        <Missions
          key={d.root}
          {...{ d, act, side, toggle, show, error, warn }}
          close={() => navigate("")}
          onArena={(id) => navigate("arena", id)}
        />
      ) : view === "code" ? (
        <Code
          key={d.root}
          {...{ d, act, side, toggle, show, error, warn, wait }}
          close={() => navigate("")}
        />
      ) : view === "arena" ? (
        <Arena
          key={d.root}
          data={d}
          busy={busy}
          wait={wait}
          show={show}
          act={act}
          close={() => navigate("")}
          side={side}
          toggle={toggle}
          error={error}
          warn={warn}
          initial={prompt}
          runId={runId}
        />
      ) : (
        <main
          className="chat"
          onDragOver={(e) => {
            if (
              !e.dataTransfer.types.includes("Files") ||
              busy ||
              reading ||
              panel
            )
              return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
            drag(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) drag(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            drag(false);
            addFiles(Array.from(e.dataTransfer.files));
          }}
        >
          {dropping && (
            <div className="dropTarget">
              <Paperclip /> Drop files to attach
            </div>
          )}
          <header>
            {!side && (
              <Btn
                title="Expand sidebar"
                onClick={() => {
                  if (compact && dock) hideBrowser();
                  toggle(true);
                }}
              >
                <PanelLeft />
              </Btn>
            )}
            <button
              className="folder"
              title={d.root || "Select workspace"}
              disabled={busy}
              onClick={() => show("Workspace")}
            >
              <Folder />
              <span>{base(d.root) || "Select workspace"}</span>
              <ChevronDown size={14} />
            </button>
            <span className="slash">/</span>
            <span className="title">{s?.title || "New session"}</span>
            <div className="spacer" />
            {!side && (
              <Btn
                title="Toggle browser"
                onClick={() => (dock ? hideBrowser() : browse())}
              >
                <Globe />
              </Btn>
            )}
            {!empty && (
              <div className="anchor">
                <button
                  className="trigger icon"
                  title="Session options"
                  disabled={busy}
                  onClick={() => menuToggle("session")}
                >
                  <MoreHorizontal />
                </button>
                {menu === "session" && (
                  <div className="popup session">
                    <button onClick={() => manage("Rename session")}>
                      <TextCursorInput />
                      Rename
                    </button>
                    <button onClick={() => (pop(""), show("Timeline"))}>
                      <History />
                      Timeline
                    </button>
                    <button onClick={() => act("fork")}>
                      <GitFork />
                      Fork session
                    </button>
                    <button onClick={() => (pop(""), show("Create skill"))}>
                      <BookOpen />
                      Create skill
                    </button>
                    <button onClick={() => act("export")}>
                      <Download />
                      Export Markdown
                    </button>
                    <button
                      className="danger"
                      onClick={() => manage("Delete session")}
                    >
                      <Trash2 />
                      Delete
                    </button>
                  </div>
                )}
              </div>
            )}
            <button
              aria-label="Toggle activity"
              title="Toggle activity"
              className={"activity " + (review ? "on" : "")}
              onClick={() => {
                if (dock) hideBrowser();
                inspect(!review);
              }}
            >
              <PanelRight />
              Activity{!!s?.changes.length && <em>{s.changes.length}</em>}
            </button>
          </header>
          <div className="stage">
            {empty ? (
              <div className="intro">
                <Terrain theme={theme} paused={still || !!panel} />
                <h1>What can I help with?</h1>
              </div>
            ) : (
              <Thread
                browse={browse}
                {...{ messages, draft, status, tool, busy, output }}
              />
            )}
            <div className={"compose " + (empty ? "home" : "")}>
              {error && !panel && (
                <button className="error" onClick={() => warn("")}>
                  {error}
                  <X />
                </button>
              )}
              {ask ? (
                <div className="approval">
                  <b>
                    <ShieldCheck />
                    {ask.title}
                  </b>
                  {ask.kind === "live-browser" ? (
                    <BrowserApproval ask={ask} />
                  ) : ask.kind === "edit" ? (
                    <Patch text={ask.detail} />
                  ) : (
                    <pre>{ask.detail}</pre>
                  )}
                  <div className="actions">
                    <button onClick={() => act("stop")}>Stop</button>
                    <span />
                    <button className="outline" onClick={() => answer(false)}>
                      Deny
                    </button>
                    <button className="primary" onClick={() => answer(true)}>
                      Allow once
                    </button>
                  </div>
                </div>
              ) : (
                <div className="composer">
                  {page && (
                    <div className="pageChip">
                      <button
                        title="Edit web text"
                        disabled={busy}
                        onClick={() => reviewPage(page)}
                      >
                        <Globe />
                        <span>
                          {page.selection ? "Selection" : "Page"} ·{" "}
                          {linkDomain(page.url)}
                        </span>
                      </button>
                      <Btn
                        title="Remove web text"
                        disabled={busy}
                        onClick={() => addPage(null)}
                      >
                        <X size={14} />
                      </Btn>
                    </div>
                  )}
                  {screen && (
                    <button
                      className="screenChip"
                      onClick={() => screenshot(null)}
                    >
                      <img src={screen} alt="Screenshot" />
                      Screenshot · sent with your next message
                      <X />
                    </button>
                  )}
                  {(files.length > 0 || !!picked.length || reading) && (
                    <div className="chips">
                      {reading && <small role="status">Reading files…</small>}
                      {picked.map(({ name, id }) => (
                        <button
                          key={id}
                          title={name}
                          aria-label={"Remove " + name}
                          disabled={busy || reading}
                          onClick={async () => {
                            try {
                              await api.call("detach", id);
                              selectFiles((list) =>
                                list.filter((f) => f.id !== id),
                              );
                            } catch (e) {
                              warn(e.message);
                            }
                          }}
                        >
                          <File />
                          <span>{name}</span>
                          <X />
                        </button>
                      ))}
                      {files.map((f) => (
                        <button
                          key={f}
                          disabled={busy}
                          onClick={() => attach(files.filter((x) => x !== f))}
                        >
                          <File />
                          <span>{base(f)}</span>
                          <X />
                        </button>
                      ))}
                    </div>
                  )}
                  <textarea
                    ref={input}
                    rows="1"
                    autoFocus
                    value={prompt}
                    aria-label="Task"
                    placeholder={
                      busy
                        ? "Send a correction or follow-up while Atlas works…"
                        : empty
                          ? "Describe a task, ask a question, or type / for commands"
                          : "Send a follow-up…"
                    }
                    onChange={(e) => {
                      if (!busy && e.target.value === "/") show("Search");
                      else type(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        submit();
                      }
                    }}
                  />
                  <div className="controls">
                    <Btn
                      title="Attach files"
                      disabled={busy || reading}
                      onClick={() => picker.current.click()}
                    >
                      <Paperclip size={19} />
                    </Btn>
                    <i />
                    <div className="anchor">
                      <button
                        className="trigger"
                        disabled={busy}
                        aria-expanded={menu === "mode"}
                        onClick={() => menuToggle("mode")}
                      >
                        <Mode />
                        {label}
                        <ChevronDown size={13} />
                      </button>
                      {menu === "mode" && (
                        <div className="popup modes">
                          {Object.entries(modes).map(
                            ([k, [name, Icon, desc]]) => (
                              <button
                                key={k}
                                onClick={() => {
                                  change(k);
                                  pop("");
                                }}
                              >
                                <Icon />
                                <div>
                                  {name}
                                  <small>{desc}</small>
                                </div>
                                {mode === k && <Check />}
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                    {mode === "agent" && (
                      <div className="anchor access">
                        <button
                          className={"trigger" + (full ? " elevated" : "")}
                          disabled={busy || !s}
                          title={
                            full
                              ? "Full access for this chat"
                              : "Review actions before they run"
                          }
                          aria-label={
                            "Permissions · " +
                            (full ? "Full access" : "Default")
                          }
                          aria-expanded={menu === "access" || menu === "trust"}
                          onClick={() =>
                            menu === "trust" ? pop("") : menuToggle("access")
                          }
                        >
                          {full ? <ShieldAlert /> : <ShieldCheck />}
                          <span>{full ? "Full access" : "Default"}</span>
                          <ChevronDown size={13} />
                        </button>
                        {menu === "access" && (
                          <div
                            className="popup modes permissions"
                            aria-label="Agent permissions"
                          >
                            <button
                              onClick={() => {
                                grant(null);
                                pop("");
                                focus();
                              }}
                            >
                              <ShieldCheck />
                              <div>
                                Default
                                <small>
                                  Review changes, commands and browser actions
                                  before they run.
                                </small>
                              </div>
                              {!full && <Check />}
                            </button>
                            <button onClick={() => pop(full ? "" : "trust")}>
                              <ShieldAlert />
                              <div>
                                Full access
                                <small>
                                  Run tools without approval in this chat.
                                </small>
                              </div>
                              {full && <Check />}
                            </button>
                          </div>
                        )}
                        {menu === "trust" && (
                          <div
                            className="popup permissions trust"
                            role="dialog"
                            aria-label="Enable full access"
                          >
                            <b>Enable full access for this chat?</b>
                            <small>
                              Atlas can run commands with your account
                              permissions, edit files, use signed-in browser
                              tabs, share page content and call connected tools
                              without asking. Only use this in a trusted
                              workspace.
                            </small>
                            <small>
                              Resets when you leave Agent mode or switch chats.
                            </small>
                            <div className="row">
                              <button onClick={() => pop("")}>Cancel</button>
                              <button
                                className="primary"
                                onClick={() => {
                                  grant(s.id);
                                  pop("");
                                  focus();
                                }}
                              >
                                Enable for this chat
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="spacer" />
                    {d.routing?.quick && (
                      <button
                        title="Automatic model routing"
                        aria-label="Auto"
                        disabled={busy}
                        className={auto ? "selected" : ""}
                        onClick={() => useAuto(!auto)}
                      >
                        <Brain />
                        <span>Auto</span>
                      </button>
                    )}
                    <button
                      className="model"
                      title={d.selected || "Choose a model"}
                      disabled={busy}
                      onClick={() => {
                        useAuto(false);
                        show("Models");
                      }}
                    >
                      <Cpu />
                      <span>
                        {auto
                          ? "Routed"
                          : d.selected?.split("/").slice(1).join("/") ||
                            "Select model"}
                      </span>
                      <ChevronDown size={13} />
                    </button>
                    {busy && prompt.trim() && (
                      <button onClick={submit} className="outline">
                        Send update
                      </button>
                    )}
                    <button
                      className="send"
                      disabled={reading}
                      title={busy ? "Stop" : "Send"}
                      onClick={busy ? () => act("stop") : submit}
                    >
                      {busy ? (
                        <Square fill="currentColor" size={14} />
                      ) : (
                        <ArrowUp size={20} strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                </div>
              )}
              {empty ? (
                <div className="starters">
                  {starters.map(([Icon, name, text]) => (
                    <button
                      key={name}
                      className="outline"
                      onClick={() => {
                        type(text);
                        focus();
                      }}
                    >
                      <Icon />
                      {name}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="meta">
                  <span>{d.tokens.toLocaleString()} tokens</span>
                  <span>
                    {busy
                      ? queued
                        ? queued + " queued · Esc to stop"
                        : "Esc to stop"
                      : "Shift + Enter for a new line"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </main>
      )}
      {!view && dock && (
        <Dock
          {...{ wide, expand, busy, reviewPage }}
          request={dock}
          close={hideBrowser}
          obscured={
            !!(
              panel ||
              (ask && ask.kind !== "live-browser") ||
              menu ||
              dropping
            )
          }
          useTab={() => {
            expand(false);
            if (mode === "chat" || mode === "plan") change("agent");
            type((v) =>
              v.startsWith("In the current browser tab, ")
                ? v
                : "In the current browser tab, " + v,
            );
            focus();
          }}
          search={() => {
            if (!busy) show("Search");
          }}
          attachImage={(image) => {
            screenshot(image);
            expand(false);
            focus();
          }}
        />
      )}
      {!view && review && (
        <Review s={s} act={act} busy={busy} close={() => inspect(false)} />
      )}
      <input
        hidden
        ref={picker}
        type="file"
        multiple
        aria-label="Choose files"
        onChange={(e) => {
          const files = Array.from(e.target.files);
          e.target.value = "";
          addFiles(files);
        }}
      />
      {panel && (
        <Modal
          key={panel}
          {...{
            panel,
            show,
            target,
            data: d,
            act,
            commands,
            preview,
            editPage,
            addPage: (v) => {
              addPage(v);
              expand(false);
              focus();
            },
            shortcuts,
            pins,
            togglePin,
            still,
            setStill: (v) => {
              localStorage.setItem("still", v ? "yes" : "no");
              reduce(v);
            },
            error,
            clear: () => warn(""),
            attach: (f) => {
              attach([...new Set([...files, f])]);
              focus();
            },
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
