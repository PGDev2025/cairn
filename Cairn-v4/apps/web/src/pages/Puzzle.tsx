import { useState } from "react";
import { usePuzzle, useStore } from "../store";
import { navigate } from "../App";
import { fmt, pct, puzzleNumber, short } from "../lib/format";
import { downloadBlob, toCsv } from "../lib/download";
import TargetGraph from "../components/TargetGraph";
import ReuseMatrix from "../components/ReuseMatrix";
import ProgramStream from "../components/ProgramStream";
import Structure from "../components/Structure";
import { CostBars } from "../components/Charts";
import type { TargetAnalysis } from "@cairn/core";

const TABS = [
  ["targets", "Targets"],
  ["build", "Build graph"],
  ["reuse", "Reuse"],
  ["program", "Program"],
  ["structure", "Structure"],
] as const;

const TAB_NOTE: Record<string, string> = {
  targets: "Every target with its build cost, how much of that build is genuinely new, and how many other targets it depends on or feeds.",
  build: "Pick a target on the left, then click any node to drill into its own subgraph. Amber is the node you are inspecting, blue nodes are other targets, green are starting values.",
  reuse: "Rows are builds, columns are targets. A filled cell means the row's build contains the column target instead of recomputing it.",
  program: "The submitted program step by step. Scrub the slider to watch the 48-register file evolve.",
  structure: "Helper analysis: how many intermediate values the program makes, how long each stays live, register pressure over time and which registers are occupied when.",
};

export default function Puzzle({ id, tab, target }: { id: string; tab: string; target?: string }) {
  const { state } = useStore();
  const p = usePuzzle(id);
  const [selected, setSelected] = useState<bigint | null>(target ? BigInt(target) : null);

  const crumbs = (
    <div className="crumbs">
      <button onClick={() => navigate("#/analysis")}>Overview</button>
      <span className="sep">/</span>
      <span className="mono">{id}</span>
    </div>
  );

  const known = !!state.summary?.rows.some((r) => r.id === id);
  if (state.status === "ready" && !known)
    return (
      <div className="page">
        {crumbs}
        <div className="callout warn" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span><b>No puzzle "{id}" in this analysis.</b> It is not in this submission, so there is nothing to open.</span>
          <button className="btn" onClick={() => navigate("#/analysis")}>Back to overview</button>
        </div>
      </div>
    );

  if (!p)
    return (
      <div className="page">
        {crumbs}
        <div className="loading">
          <div>
            <div className="spinner" />
            <div>{state.status === "ready" ? "Loading puzzle…" : "Waiting for the analysis…"}</div>
          </div>
        </div>
      </div>
    );

  const usedBy = new Map<bigint, number>();
  p.targetsAnalysis.forEach((t) => t.usedBy.forEach((u) => usedBy.set(u, (usedBy.get(u) ?? 0) + 1)));
  const active: TargetAnalysis | undefined =
    p.targetsAnalysis.find((t) => t.value === selected) ?? [...p.targetsAnalysis].sort((a, b) => b.cost - a.cost)[0];

  return (
    <div className="page">
      {crumbs}

      <div className="page-head">
        <div>
          <h1 className="h1 mono" style={{ fontSize: 22 }}>{p.id}</h1>
          <p className="sub">
            Puzzle {puzzleNumber(p.id)} · {p.targets.length} targets · {p.programLength} instructions · value limit{" "}
            <span className="mono">{fmt(p.valueLimit)}</span>
            {p.family ? ` · ${p.family} / ${p.tier}` : ""}
          </p>
        </div>
        <div style={{ display: "grid", gap: 6, justifyItems: "end" }}>
          <div className="micro">Starting values</div>
          <div className="chips">
            {p.starting.map((v, i) => (
              <span className="chip start" key={i}>r{i} · {fmt(v)}</span>
            ))}
          </div>
        </div>
      </div>

      {!p.valid ? (
        <>
          <div className="callout warn" style={{ marginBottom: 18 }}>
            <b>Invalid program.</b> {p.error?.step !== undefined && p.error.step >= 0 ? `Step ${p.error.step}: ` : ""}
            {p.error?.message}
          </div>
          <div className="tabs"><button className="tab on">Program</button></div>
          <p className="tab-note">The instructions that ran before the violation. The error is the last row; use the slider to step through them.</p>
          <ProgramStream puzzle={p} />
        </>
      ) : (
        <>
          <div className="kpis">
            <div className="kpi"><div className="kpi-label">Instructions<button className="kpi-help" title="Instructions in the submitted program." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{p.programLength}</div><div className="kpi-sub">submitted program</div></div>
            <div className="kpi"><div className="kpi-label">Summed build cost<button className="kpi-help" title="Summed dependency-cone size over all targets; shared work counts once per target." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{fmt(p.stats.coneSum)}</div><div className="kpi-sub">summed over targets</div></div>
            <div className="kpi"><div className="kpi-label">Sharing<button className="kpi-help" title="Fraction of build work reused from other targets." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{pct(p.stats.sharing)}</div><div className="kpi-sub">reused target work</div></div>
            <div className="kpi"><div className="kpi-label">Reuse edges<button className="kpi-help" title="Target to target dependencies inside builds." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{p.stats.reuseEdges}</div><div className="kpi-sub">{p.stats.reusedTargets} of {p.stats.targets} targets reuse another</div></div>
            <div className="kpi"><div className="kpi-label">Lower bound ≥<button className="kpi-help" title="Always-valid bound: targets not present in the starting registers." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{fmt(p.lb)}</div><div className="kpi-sub">headroom {p.headroom}</div></div>
          </div>

          <div className="tabs">
            {TABS.map(([key, label]) => (
              <button key={key} className={"tab" + (tab === key ? " on" : "")} onClick={() => navigate(`#/analysis/${id}/${key}`)}>
                {label}
              </button>
            ))}
          </div>
          <p className="tab-note">{TAB_NOTE[tab] ?? TAB_NOTE.targets}</p>

          {(tab === "build" || !TABS.some((t) => t[0] === tab)) && active && (
            <div className="detail-grid">
              <section className="panel">
                <div className="panel-head"><div className="panel-title">Targets</div><div className="panel-sub">by build cost</div></div>
                <div className="panel-body flush" style={{ maxHeight: 640, overflowY: "auto" }}>
                  {[...p.targetsAnalysis].sort((a, b) => b.cost - a.cost).map((t) => (
                    <button key={String(t.value)} onClick={() => setSelected(t.value)} className={"target-row" + (t.value === active.value ? " on" : "")}>
                      <div style={{ minWidth: 0 }}>
                        <div className="mono" style={{ fontSize: 11.5, color: "var(--text-2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fmt(t.value)}</div>
                        <div className="bar-track" style={{ height: 4, marginTop: 4 }}>
                          <div className="bar-fill" style={{ width: `${(t.cost / Math.max(p.stats.maxCost, 1)) * 100}%` }} />
                        </div>
                      </div>
                      <div style={{ display: "grid", justifyItems: "end", gap: 2 }}>
                        <div className="num" style={{ fontSize: 12, color: "var(--text-2)" }}>{t.cost}</div>
                        {t.uses.length > 0 && <div className="mono" style={{ fontSize: 9.5, color: "var(--info)" }}>↺ {t.uses.length}</div>}
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              <section className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title mono" style={{ fontSize: 12.5 }}>{fmt(active.value)}</div>
                    <div className="panel-sub">build graph · {active.cost} instructions · depth {active.depth}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <span className="pill accent" title="Instructions that exist only for this target">{active.own} own</span>
                    <span className="pill info" title="Instructions shared with targets this one reuses">{active.shared} shared</span>
                    <span className="pill" title="Other targets whose build contains this target">{usedBy.get(active.value) ?? 0} dependents</span>
                  </div>
                </div>
                <div className="panel-body">
                  <TargetGraph puzzle={p} target={active} />
                </div>
              </section>
            </div>
          )}

          {tab === "targets" && (
            <div className="split">
              <section className="panel">
                <div className="panel-head">
                  <div className="panel-title">Per-target build cost</div>
                  <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <div className="panel-sub">{p.targets.length} targets</div>
                    <button
                      className="btn"
                      style={{ padding: "3px 9px", fontSize: 11.5 }}
                      onClick={() =>
                        downloadBlob(
                          `${p.id}_targets.csv`,
                          toCsv(
                            ["target", "cost", "own", "shared", "depth", "uses", "used_by", "step"],
                            [...p.targetsAnalysis].sort((a, b) => b.cost - a.cost).map((t) => [t.value.toString(), t.cost, t.own, t.shared, t.depth, t.uses.length, t.usedBy.length, t.step])
                          ),
                          "text/csv;charset=utf-8"
                        )
                      }
                    >
                      Export CSV
                    </button>
                  </div>
                </div>
                <div className="panel-body flush">
                  <table className="table">
                    <thead>
                      <tr><th>Target</th><th className="r">Cost</th><th className="r">Own</th><th className="r">Shared</th><th className="r">Depth</th><th className="r">Uses</th><th className="r">Used by</th><th className="r">Step</th></tr>
                    </thead>
                    <tbody>
                      {[...p.targetsAnalysis].sort((a, b) => b.cost - a.cost).map((t) => (
                        <tr key={String(t.value)} onClick={() => navigate(`#/analysis/${id}/build/${t.value}`)}>
                          <td className="mono">{fmt(t.value)}</td>
                          <td className="r num">{t.cost}</td>
                          <td className="r num" style={{ color: "var(--accent)" }}>{t.own}</td>
                          <td className="r num" style={{ color: "var(--info)" }}>{t.shared}</td>
                          <td className="r num">{t.depth}</td>
                          <td className="r num">{t.uses.length}</td>
                          <td className="r num">{t.usedBy.length}</td>
                          <td className="r num muted">{t.step < 0 ? "start" : t.step}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="panel">
                <div className="panel-head"><div className="panel-title">Cost composition</div><div className="panel-sub">per target, descending</div></div>
                <div className="panel-body">
                  <div className="legend" style={{ marginBottom: 10 }}>
                    <span><i style={{ background: "var(--accent)" }} /> own</span>
                    <span><i style={{ background: "var(--info)" }} /> shared</span>
                  </div>
                  <CostBars
                    items={[...p.targetsAnalysis].sort((a, b) => b.cost - a.cost).map((t) => ({ label: short(t.value), a: t.own, b: t.shared }))}
                    bare
                  />
                </div>
              </section>
            </div>
          )}

          {tab === "reuse" && (
            <div className="split">
              <section className="panel">
                <div className="panel-head"><div className="panel-title">Target reuse matrix</div><div className="panel-sub">row's build contains column target</div></div>
                <div className="panel-body"><ReuseMatrix puzzle={p} /></div>
              </section>
              <section className="panel">
                <div className="panel-head"><div className="panel-title">Most reused targets</div></div>
                <div className="panel-body">
                  <CostBars
                    items={[...p.targetsAnalysis]
                      .sort((a, b) => b.usedBy.length - a.usedBy.length)
                      .filter((t) => t.usedBy.length > 0)
                      .slice(0, 14)
                      .map((t) => ({ label: short(t.value), a: t.usedBy.length }))}
                  />
                  <div className="hint" style={{ marginTop: 10 }}>Number of other targets whose build contains the target.</div>
                </div>
              </section>
            </div>
          )}

          {tab === "program" && <ProgramStream puzzle={p} />}
          {tab === "structure" && <Structure puzzle={p} />}
        </>
      )}
    </div>
  );
}
