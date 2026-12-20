import { useMemo, useState } from "react";
import { useStore } from "../store";
import { navigate } from "../App";
import { fmt, pct } from "../lib/format";
import { DotPlot, Histogram } from "../components/Charts";
import type { Coverage } from "@cairn/core";

const PAGE = 40;

export default function Overview() {
  const { state, exportAnalysis } = useStore();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"id" | "headroom" | "score" | "sharing" | "density">("id");
  const [page, setPage] = useState(0);
  const sm = state.summary;

  const rows = useMemo(() => {
    if (!sm) return [];
    const r = sm.rows.filter((p) => !q || p.id.includes(q.trim()));
    const by = {
      id: (x: typeof r[0], y: typeof r[0]) => x.id.localeCompare(y.id),
      headroom: (x: typeof r[0], y: typeof r[0]) => y.headroom - x.headroom,
      score: (x: typeof r[0], y: typeof r[0]) => y.programLength - x.programLength,
      sharing: (x: typeof r[0], y: typeof r[0]) => y.sharing - x.sharing,
      density: (x: typeof r[0], y: typeof r[0]) => y.programLength / Math.max(1, y.targets) - x.programLength / Math.max(1, x.targets),
    };
    return [...r].sort(by[sort]);
  }, [sm, q, sort]);

  if (!sm) {
    return (
      <div className="page">
        <div className="loading">
          <div>
            <div className="spinner" />
            <div>Analysing {state.total ? `${state.done} / ${state.total}` : "…"} puzzles</div>
            <div className="hint" style={{ marginTop: 6 }}>Replaying programs and tracing target cones in a worker.</div>
          </div>
        </div>
      </div>
    );
  }

  const g = sm.global;
  const c = sm.coverage;
  const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const valid = sm.rows.filter((p) => p.valid);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="h1">Overview</h1>
          <p className="sub">
            <span className="mono">{sm.meta.submissionName}</span> against <span className="mono">{sm.meta.puzzleSetName}</span> ·{" "}
            {g.puzzles} puzzles · formulas v{sm.meta.formulasVersion}
          </p>
        </div>
        <div className="toolbar">
          <span className={"pill " + (c.analysed === 0 || c.invalid ? "target" : "accent")}>
            {c.analysed === 0 ? "no puzzles" : c.invalid ? `${c.invalid} invalid` : "all valid"}
          </span>
          {c.analysed > 0 && c.analysed < c.puzzleSetSize && (
            <span className="pill info">{c.analysed} / {c.puzzleSetSize} puzzles</span>
          )}
          <button className="btn" onClick={exportAnalysis} disabled={c.analysed === 0}>Export JSON</button>
          {state.notice && <span className="notice" role="status">{state.notice}</span>}
        </div>
      </div>

      <CoverageBanner coverage={c} />

      {state.issues.length > 0 && (
        <div className="callout warn" style={{ marginBottom: 16 }}>
          <b>{state.issues.length} file issue{state.issues.length > 1 ? "s" : ""}.</b> {state.issues.slice(0, 3).join(" · ")}
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <div className="kpi-label">Score<button className="kpi-help" title="Total instructions across all programs: the leaderboard score." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value" style={{ color: c.invalid ? "var(--target)" : undefined }}>{fmt(g.totalScore)}</div>
          <div className="kpi-sub">{c.invalid ? `valid puzzles only · Kaggle would reject this file` : "summed instructions"}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Lower bound ≥<button className="kpi-help" title="Always-valid but trivial: Σ |targets − starting values| over valid puzzles. No one can reach it." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.potential)}</div>
          <div className="kpi-sub">Σ |targets − starting|</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Headroom<button className="kpi-help" title="Instructions minus a trivial lower bound (Σ |targets − starting|). That floor is not reachable, so real headroom is unknown." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.headroom)}</div>
          <div className="kpi-sub">{pct(g.totalScore ? g.headroom / g.totalScore : 0)} of the score</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Target-to-target reuse<button className="kpi-help" title="Fraction of build cost that comes from reusing another target's build. Helper sharing is not counted here." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{pct(g.sharing)}</div>
          <div className="kpi-sub">of build cost</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Serving 2+ targets<button className="kpi-help" title="Instructions that sit inside two or more target cones: real reuse, including through helper values." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{pct(g.totalScore ? g.multiTarget / g.totalScore : 0)}</div>
          <div className="kpi-sub">{fmt(g.multiTarget)} instructions</div>
        </div>
      </div>

      <div className="split">
        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Puzzles <span className="panel-sub" style={{ fontWeight: 400, marginLeft: 6 }}>click a row to open</span></div>
            <div className="toolbar">
              <input className="input" placeholder="Filter by id…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ width: 140 }} />
              <div className="seg" role="group" aria-label="Sort puzzles">
                {([["id", "id"], ["density", "instr/target"], ["score", "instructions"], ["sharing", "reuse"], ["headroom", "headroom"]] as const).map(([key, label]) => (
                  <button key={key} className={sort === key ? "on" : ""} aria-pressed={sort === key} onClick={() => setSort(key)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="panel-body flush">
            <table className="table">
              <thead>
                <tr>
                  <th>Puzzle</th>
                  <th className="r">Instr.</th>
                  <th className="r">Targets</th>
                  <th className="r" title="always-valid lower bound">≥ Bound</th>
                  <th className="r" title="instructions minus the bound">Headroom</th>
                  <th className="r" title="instructions per target: comparable across puzzles">Instr/tgt</th>
                  <th style={{ width: 110 }}>Reuse</th>
                  <th className="r" title="reuse edges">Edges</th>
                  <th style={{ width: 18 }} />
                </tr>
              </thead>
              <tbody>
                {slice.map((p) => (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    role="link"
                    aria-label={`Open ${p.id}`}
                    onClick={() => navigate(`#/analysis/${p.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        navigate(`#/analysis/${p.id}`);
                      }
                    }}
                  >
                    <td className="mono">
                      {p.id}
                      {!p.valid && <span className="pill target" style={{ marginLeft: 8, padding: "0 6px" }} title={p.error?.message}>invalid</span>}
                    </td>
                    <td className="r num">{p.programLength}</td>
                    <td className="r num">{p.targets}</td>
                    <td className="r num">{p.valid ? fmt(BigInt(p.lb)) : "–"}</td>
                    <td className="r num">{p.valid ? p.headroom : "–"}</td>
                    <td className="r num">{(p.programLength / Math.max(1, p.targets)).toFixed(1)}</td>
                    <td>
                      {p.valid ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div className="bar-track" style={{ height: 6, flex: 1, minWidth: 36 }}>
                            <div className="bar-fill" style={{ width: `${p.sharing * 100}%` }} />
                          </div>
                          <span className="num" style={{ fontSize: 11, color: "var(--muted)", width: 30, textAlign: "right" }}>{pct(p.sharing)}</span>
                        </div>
                      ) : (
                        <span className="faint">–</span>
                      )}
                    </td>
                    <td className="r num">{p.valid ? p.reuseEdges : "–"}</td>
                    <td className="chev" aria-hidden>›</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="toolbar" style={{ padding: "10px 14px", justifyContent: "space-between", borderTop: "1px solid var(--border)" }}>
              <span className="muted" style={{ fontSize: 12 }}>{rows.length} puzzles · page {page + 1} / {pages}</span>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn" style={{ padding: "3px 10px" }} onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>←</button>
                <button className="btn" style={{ padding: "3px 10px" }} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1}>→</button>
              </div>
            </div>
          </div>
        </section>

        <div className="stack">
          <section className="panel">
            <div className="panel-head"><div className="panel-title">Headroom distribution</div><div className="panel-sub">puzzles per bucket · instructions − bound</div></div>
            <div className="panel-body">
              {valid.length ? (
                <Histogram values={valid.map((p) => p.headroom)} bins={22} color="var(--target)" xLabel={(v) => v.toFixed(0)} />
              ) : (
                <div className="empty">No valid puzzles.</div>
              )}
            </div>
          </section>
          <section className="panel">
            <div className="panel-head"><div className="panel-title">Instructions per target</div><div className="panel-sub">comparable across puzzles</div></div>
            <div className="panel-body">
              <Histogram values={valid.map((p) => p.programLength / Math.max(1, p.targets))} bins={22} color="var(--info)" xLabel={(v) => v.toFixed(1)} />
            </div>
          </section>
          <section className="panel">
            <div className="panel-head"><div className="panel-title">Instructions vs. targets</div><div className="panel-sub">one dot per valid puzzle</div></div>
            <div className="panel-body">
              {valid.length ? (
                <DotPlot points={valid.map((p) => ({ x: p.targets, y: p.programLength, label: `${p.id}: ${p.programLength} instr, ${p.targets} targets` }))} xLabel="targets" yLabel="instructions" />
              ) : (
                <div className="empty">No valid puzzles.</div>
              )}
            </div>
          </section>
        </div>
      </div>

    </div>
  );
}

function CoverageBanner({ coverage }: { coverage: Coverage }) {
  const c = coverage;
  if (c.analysed === 0) {
    const detail = c.submissionRows
      ? `${c.submissionRows} submission row${c.submissionRows === 1 ? "" : "s"} matched none of the ${c.puzzleSetSize} puzzle ids${
          c.unknownCount ? ` (unknown: ${c.unknownIds.slice(0, 3).join(", ")}${c.unknownCount > 3 ? "…" : ""})` : ""
        }.`
      : "The submission has no rows.";
    return (
      <div className="callout warn" style={{ marginBottom: 16 }}>
        <b>Nothing to analyse.</b> {detail} Check that the submission and the puzzles file belong together.
      </div>
    );
  }
  if (!c.invalid && !c.unknownIds.length && !c.missingIds) return null;
  return (
    <div className={"callout " + (c.invalid ? "warn" : "info")} style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span className="pill accent">{c.analysed} parsed</span>
        {c.invalid > 0 && <span className="pill target">{c.invalid} invalid</span>}
        {c.unknownCount > 0 && <span className="pill target">{c.unknownCount} unknown id{c.unknownCount === 1 ? "" : "s"}</span>}
        {c.missingIds > 0 && <span className="pill">{c.missingIds} missing</span>}
      </div>
      <div style={{ marginTop: 7 }}>
        {c.invalid ? "Invalid programs are listed below with their first error. " : ""}
        {c.unknownCount
          ? `Unknown ids were ignored (${c.unknownIds.slice(0, 3).join(", ")}${c.unknownCount > 3 ? "…" : ""}). `
          : ""}
        {c.missingIds
          ? `${c.missingIds} puzzles from the puzzle set are not in this submission, so their scores are not included.`
          : ""}
      </div>
    </div>
  );
}
