import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import {
  MousePointer2,
  Hand,
  ArrowLeft,
  ArrowRight,
  ChevronUp,
  ChevronDown,
  Globe,
  Camera,
  CircleAlert,
  Search,
  Plus,
  X,
  Maximize2,
  Minimize2,
  RotateCw,
  TextSelect,
  ShieldCheck,
  LoaderCircle,
  LockKeyhole,
  Link2,
} from "lucide-react";
import { Btn, key } from "./panels";
import "./dock.css";

const api = window.atlas;
export function BrowserApproval({ ask }) {
  return (
    <>
      <div className="visitPlan">
        <div className="visitSite">
          <Globe size={15} />
          <bdi>{ask.site}</bdi>
        </div>
        {ask.items.map(({ label, target, value }, index) => (
          <div className="visitStep" key={index}>
            <span>{index + 1}</span>
            <div>
              {label}{" "}
              <strong>
                <bdi>{target}</bdi>
              </strong>
              {value !== undefined && (
                <code>
                  <bdi>{JSON.stringify(value)}</bdi>
                </code>
              )}
            </div>
          </div>
        ))}
        {ask.vision && (
          <div className="visitSite">
            <Camera size={15} /> Include a screenshot
          </div>
        )}
      </div>
      <p className="visitNotice">{ask.detail}</p>
    </>
  );
}

export function Dock({
  request,
  useTab,
  close,
  wide,
  expand,
  obscured,
  busy,
  reviewPage,
  attachImage,
  search,
}) {
  const input = useRef(),
    slot = useRef(),
    strip = useRef(),
    pane = useRef(),
    opened = useRef();
  const [state, set] = useState({ tabs: [] }),
    [address, type] = useState(""),
    [err, warn] = useState("");
  const [find, query] = useState(null),
    [width, resize] = useState(0),
    [working, read] = useState(false);
  const tab = state.tabs.find((t) => t.id === state.current);
  const id = tab?.id;
  function addressFocus() {
    input.current.focus();
    input.current.select();
  }
  function error(e) {
    warn(e.message.replace(/^.*?Error: /, ""));
  }
  const call = (name, data = {}) =>
    api.call("web-" + name, { id, ...data }).catch(error);
  useEffect(
    () => () => {
      api.call("web-detach").catch(() => {});
    },
    [],
  );
  useEffect(
    () =>
      api.subscribe((e) => {
        if (e.type === "web-state") {
          if (!e.tabs.length) close();
          else set(e);
        }
      }),
    [],
  );
  useEffect(() => {
    if (opened.current === request) return;
    opened.current = request;
    api
      .call(request.url ? "web-new" : "web-start", request.url)
      .catch(async (e) => {
        await api.call("web-start");
        error(e);
      });
    if (!request.url && !request.agent) addressFocus();
  }, [request]);
  useLayoutEffect(() => {
    const el = slot.current;
    if (obscured || !el) {
      api.call("web-bounds", null);
      return;
    }
    function position() {
      const { x, y, width, height } = el.getBoundingClientRect();
      api.call("web-bounds", { id, x, y, width, height });
    }
    const observer = new ResizeObserver(position);
    position();
    observer.observe(el);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      api.call("web-bounds", null);
    };
  }, [obscured, wide, id, !!tab?.url, !!tab?.error, !!err, find !== null]);
  useEffect(() => {
    type(tab?.url || "");
    query(null);
    if (id && !tab.url) addressFocus();
    strip.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return () => {
      if (id) api.call("web-find", { id, value: "" }).catch(() => {});
    };
  }, [id, tab?.url]);
  function shortcut(k) {
    if (obscured) return false;
    if (k === "l") addressFocus();
    else if (k === "t") api.call("web-new").catch(error);
    else if (k === "w") call("close");
    else if (k === "r") call("reload");
    else if (k === "f" && tab?.url) {
      query("");
      pane.current.querySelector(".pageFind input")?.select();
    } else return false;
    return true;
  }
  useEffect(() => {
    const off = api.subscribe((e) => {
      if (e.type === "web-key") {
        if (e.key === "k") search();
        else shortcut(e.key);
      }
    });
    const keys = (e) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        shortcut(e.key.toLowerCase())
      )
        e.preventDefault();
    };
    window.addEventListener("keydown", keys);
    return () => {
      off();
      window.removeEventListener("keydown", keys);
    };
  });
  async function share(image) {
    warn("");
    read(true);
    try {
      const result = await api.call(image ? "web-shot" : "web-share", { id });
      if (pane.current) (image ? attachImage : reviewPage)(result);
    } catch (e) {
      error(e);
    } finally {
      read(false);
    }
  }
  function endFind() {
    query(null);
    call("find", { value: "" });
  }
  const ready = !!tab?.url && !tab.busy && !tab.error && !busy && !working;
  function size(w) {
    resize(
      Math.max(
        366,
        Math.min(
          pane.current.parentElement.clientWidth -
            (pane.current.parentElement.querySelector(".sidebar")
              ?.offsetWidth || 0) -
            390,
          w,
        ),
      ),
    );
  }
  return (
    <section
      className={"dock" + (wide ? " wide" : "")}
      aria-label="Browser"
      ref={pane}
      style={width && !wide ? { flexBasis: width } : undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !obscured) {
          e.stopPropagation();
          if (state.progress) call("takeover");
          else if (find !== null) endFind();
          else if (err) warn("");
          else if (wide) expand(false);
          else close();
        }
      }}
    >
      {!wide && (
        <div
          className="grip"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize browser"
          tabIndex={0}
          onDoubleClick={() => resize(0)}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId))
              size(window.innerWidth - e.clientX);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              size(
                pane.current.offsetWidth + (e.key === "ArrowLeft" ? 30 : -30),
              );
          }}
        />
      )}
      <header>
        <div className="tabStrip" role="tablist" aria-label="Pages" ref={strip}>
          {state.tabs.map((t) => (
            <div
              className={"webTab " + (t.id === id ? "chosen" : "")}
              key={t.id}
            >
              <button
                role="tab"
                aria-selected={id === t.id}
                onClick={() => call("switch", { id: t.id })}
                title={t.title || t.url || "New tab"}
              >
                {t.busy ? <LoaderCircle className="spin" /> : <Globe />}
                <span>{t.title || t.url || "New tab"}</span>
              </button>
              <Btn
                title="Close tab"
                onClick={() => call("close", { id: t.id })}
              >
                <X size={13} />
              </Btn>
            </div>
          ))}
        </div>
        <Btn title="New tab" onClick={() => shortcut("t")}>
          <Plus />
        </Btn>
        <div className="spacer" />
        <Btn
          title={wide ? "Show chat" : "Expand browser"}
          onClick={() => expand(!wide)}
        >
          {wide ? <Minimize2 /> : <Maximize2 />}
        </Btn>
        <Btn title="Hide browser" onClick={close}>
          <X />
        </Btn>
      </header>
      <form
        className="webBar"
        onSubmit={(e) => {
          e.preventDefault();
          warn("");
          call("go", { value: address });
          input.current.blur();
        }}
      >
        <Btn
          type="button"
          title="Back"
          disabled={!tab?.back}
          onClick={() => call("back")}
        >
          <ArrowLeft />
        </Btn>
        <Btn
          type="button"
          title="Forward"
          disabled={!tab?.forward}
          onClick={() => call("forward")}
        >
          <ArrowRight />
        </Btn>
        <Btn
          type="button"
          title={tab?.busy ? "Stop loading" : "Reload"}
          disabled={!tab?.url}
          onClick={() => call(tab.busy ? "stop" : "reload")}
        >
          {tab?.busy ? <X /> : <RotateCw />}
        </Btn>
        <div className="urlBox">
          {address !== tab?.url || !address ? (
            <Search size={14} />
          ) : address.startsWith("https:") && !tab.error ? (
            <LockKeyhole size={14} />
          ) : (
            <Globe size={14} />
          )}
          <input
            ref={input}
            aria-label="Search or enter address"
            placeholder="Search or enter address"
            spellCheck={false}
            value={address}
            onChange={(e) => type(e.target.value)}
            onFocus={(e) => e.target.select()}
            onBlur={() => {
              if (!address) type(tab?.url || "");
            }}
          />
        </div>
        <Btn
          type="button"
          title="Find on page"
          disabled={!tab?.url}
          onClick={() => (find === null ? shortcut("f") : endFind())}
        >
          <Search />
        </Btn>
      </form>
      {find !== null && (
        <div className="pageFind">
          <input
            aria-label="Find text"
            autoFocus
            placeholder="Find on page"
            value={find}
            onChange={(e) => {
              query(e.target.value);
              call("find", { value: e.target.value });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter")
                call("find", { value: find, next: true, prev: e.shiftKey });
            }}
          />
          {tab?.found && (
            <small>
              {tab.found.activeMatchOrdinal} / {tab.found.matches}
            </small>
          )}
          <Btn
            title="Previous match"
            onClick={() =>
              call("find", { value: find, next: true, prev: true })
            }
          >
            <ChevronUp />
          </Btn>
          <Btn
            title="Next match"
            onClick={() => call("find", { value: find, next: true })}
          >
            <ChevronDown />
          </Btn>
          <Btn title="Close find" onClick={endFind}>
            <X />
          </Btn>
        </div>
      )}
      {err && (
        <button className="error" onClick={() => warn("")}>
          {err}
          <X />
        </button>
      )}
      {tab?.error ? (
        <div className="webEmpty">
          <CircleAlert />
          <strong>Couldn't load the page</strong>
          <small>{tab.error}</small>
          <button className="outline" onClick={() => call("reload")}>
            Try again
          </button>
        </div>
      ) : tab?.url ? (
        <div className="webSlot" ref={slot}>
          {obscured && <Globe />}
        </div>
      ) : (
        <div className="webEmpty">
          <Globe />
          <strong>Browse alongside Atlas</strong>
          <p>
            Open a link or search with DuckDuckGo. Choose the text or screenshot
            you want to bring into chat.
          </p>
          <button className="outline" onClick={addressFocus}>
            <Search />
            Search the web <kbd>{key} L</kbd>
          </button>
        </div>
      )}
      <div className="webFoot">
        {state.progress ? (
          <div className="browserDrive">
            <MousePointer2 className="drivePointer" />
            <div role="status">
              <strong>
                Atlas{" "}
                {state.progress.total > 0 && state.progress.index > 0 && (
                  <span>
                    {" "}
                    · {state.progress.index} of {state.progress.total}
                  </span>
                )}
              </strong>
              <span title={state.progress.label}>{state.progress.label}</span>
            </div>
            <button
              className="takeover"
              onClick={() => call("takeover")}
              title="Stop the task and take over (Esc)"
            >
              <Hand />
              Take over
            </button>
          </div>
        ) : tab?.url ? (
          <>
            <button
              className="useTab"
              disabled={!ready}
              title="Start an Agent request for the visible tab"
              onClick={useTab}
            >
              <MousePointer2 />
              Use tab
            </button>
            <button
              disabled={!ready}
              onClick={() => share(false)}
              className="addPage"
              title="Review selected text or the page before adding it to chat"
            >
              <TextSelect />
              Add to chat
            </button>
            <Btn
              disabled={!ready}
              title="Attach page screenshot"
              onClick={() => share(true)}
            >
              <Camera />
            </Btn>
            <div className="spacer" />
            <Btn
              title="Copy link"
              onClick={() =>
                navigator.clipboard.writeText(tab.url).catch(error)
              }
            >
              <Link2 />
            </Btn>
          </>
        ) : (
          <small>
            <ShieldCheck />
            Temporary tabs · Nothing shared automatically
          </small>
        )}
      </div>
    </section>
  );
}
