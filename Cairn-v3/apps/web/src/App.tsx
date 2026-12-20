import { useEffect, useMemo, useState } from "react";
import { StoreProvider, useStore } from "./store";
import Land from "./pages/Land";
import Overview from "./pages/Overview";
import Puzzle from "./pages/Puzzle";
import Glossary from "./pages/Glossary";
import Privacy from "./pages/Privacy";
import Compare from "./pages/Compare";
import CommandPalette, { Command } from "./components/CommandPalette";

export type Route =
  | { name: "land" }
  | { name: "analysis" }
  | { name: "puzzle"; id: string; tab: string; target?: string }
  | { name: "compare"; id?: string }
  | { name: "glossary" }
  | { name: "privacy" };

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (parts[0] === "analysis" && parts[1]) return { name: "puzzle", id: parts[1], tab: parts[2] || "build", target: parts[3] };
  if (parts[0] === "analysis") return { name: "analysis" };
  if (parts[0] === "compare") return { name: "compare", id: parts[1] };
  if (parts[0] === "glossary") return { name: "glossary" };
  if (parts[0] === "privacy") return { name: "privacy" };
  return { name: "land" };
}

export function navigate(path: string) {
  window.location.hash = path;
  document.querySelector(".main")?.scrollTo({ top: 0 });
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect x="1.5" y="1.5" width="29" height="29" rx="8" stroke="#d8d4cc" />
      <rect x="13" y="8" width="6" height="3.4" rx="1.7" fill="#0f7a4f" />
      <rect x="10.6" y="13" width="10.8" height="3.4" rx="1.7" fill="#0f7a4f" opacity="0.75" />
      <rect x="8" y="18" width="16" height="3.4" rx="1.7" fill="#0f7a4f" opacity="0.5" />
      <rect x="14" y="23" width="4" height="2.6" rx="1.3" fill="#e0a145" />
    </svg>
  );
}

function Shell() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  const { state, clear } = useStore();
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key?.toLowerCase() === "k" || e.code === "KeyK")) {
        e.preventDefault();
        setPalette((o) => !o);
      } else if (e.key === "Escape") setPalette(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const hasAnalysis = !!state.summary;

  const commands: Command[] = useMemo(() => {
    const c: Command[] = [
      { id: "home", group: "Pages", label: "Home", run: () => navigate("#/") },
      { id: "overview", group: "Pages", label: "Overview", run: () => navigate(hasAnalysis ? "#/analysis" : "#/") },
      { id: "compare", group: "Pages", label: "Compare", run: () => navigate("#/compare") },
      { id: "glossary", group: "Pages", label: "Glossary", run: () => navigate("#/glossary") },
      { id: "privacy", group: "Pages", label: "Privacy", run: () => navigate("#/privacy") },
    ];
    state.summary?.rows.forEach((p) =>
      c.push({ id: `p-${p.id}`, group: "Puzzles", label: p.id, hint: `${p.programLength} instr`, run: () => navigate(`#/analysis/${p.id}`) })
    );
    if (route.name === "puzzle")
      ["targets", "build", "reuse", "program", "structure"].forEach((t) =>
        c.push({ id: `t-${t}`, group: "Tabs", label: `${route.id} · ${t}`, run: () => navigate(`#/analysis/${route.id}/${t}`) })
      );
    return c;
  }, [state.summary, route, hasAnalysis]);
  const nav = (label: string, path: string, active: boolean) => (
    <button className={"nav-item" + (active ? " active" : "")} onClick={() => navigate(path)}>
      <span className="nav-dot" />
      {label}
    </button>
  );

  let page: React.ReactNode;
  if (route.name === "compare") page = <Compare id={route.id} />;
  else if (route.name === "glossary") page = <Glossary />;
  else if (route.name === "privacy") page = <Privacy />;
  else if (route.name === "puzzle" && hasAnalysis) page = <Puzzle key={route.id} id={route.id} tab={route.tab} target={route.target} />;
  else if ((route.name === "analysis" || route.name === "puzzle") && hasAnalysis) page = <Overview />;
  else page = <Land />;

  return (
    <div className="app">
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate("#/")} title="Home" style={{ background: "none", border: 0, cursor: "pointer", textAlign: "left", width: "100%" }}>
          <BrandMark />
          <div>
            <div className="brand-name">cairn</div>
            <div className="brand-sub">submission lens</div>
          </div>
        </button>
        <div className="nav">
          <button className="nav-item" onClick={() => setPalette(true)} aria-keyshortcuts="Control+K Meta+K">
            <span className="nav-dot" />
            Quick jump
            <span className="nav-count">⌘K</span>
          </button>
          <div className="nav-label">Analyse</div>
          {nav("Overview", hasAnalysis ? "#/analysis" : "#/", route.name === "analysis" || route.name === "land")}
          {nav("Compare", "#/compare", route.name === "compare")}
          {route.name === "puzzle" && hasAnalysis && (
            <>
              <div className="nav-label">Open puzzle</div>
              <button className="nav-item active" onClick={() => navigate(`#/analysis/${route.id}`)}>
                <span className="nav-dot" />
                {route.id}
              </button>
            </>
          )}
          <div className="nav-label">Reference</div>
          {nav("Glossary", "#/glossary", route.name === "glossary")}
          {nav("Privacy", "#/privacy", route.name === "privacy")}
        </div>
        <div className="sidebar-foot">
          {hasAnalysis ? (
            <>
              <div className="mono" style={{ color: "var(--text-2)", overflow: "hidden", textOverflow: "ellipsis" }}>{state.submissionName}</div>
              <div>score {state.summary!.global.totalScore.toLocaleString("en-US")}</div>
              <div style={{ marginTop: 6, display: "flex", gap: 8, alignItems: "center" }}>
                <button className="link-btn" onClick={clear}>clear session</button>
              </div>
            </>
          ) : (
            <>
              <div>Built by one person.</div>
              <div>No team, no tracking, no server.</div>
            </>
          )}
        </div>
      </aside>
      <main className="main">
        <div className="mobile-bar">
          <button className="mobile-brand" onClick={() => navigate("#/")}>cairn</button>
          <span style={{ flex: 1 }} />
          <button onClick={() => setPalette(true)} aria-label="Quick jump">⌘K</button>
          <button onClick={() => navigate(hasAnalysis ? "#/analysis" : "#/")}>Overview</button>
          <button onClick={() => navigate("#/glossary")}>Glossary</button>
          <button onClick={() => navigate("#/privacy")}>Privacy</button>
        </div>
        {page}
      </main>
      <CommandPalette open={palette} commands={commands} onClose={() => setPalette(false)} />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
