import { useMemo, useState } from "react";
import { useStore } from "../store";
import { navigate } from "../App";
import { fmt, pct } from "../lib/format";
import { DotPlot, Histogram } from "../components/Charts";

const PAGE = 40;

export default function Overview() {
  const { state, exportAnalysis } = useStore();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"id" | "headroom" | "score" | "sharing">("id");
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
          <span className={"pill " + (g.invalid ? "target" : "accent")}>{g.invalid ? `${g.invalid} invalid` : "all valid"}</span>
          <button className="btn" onClick={exportAnalysis}>Export JSON</button>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi">
          <div className="kpi-label">Score<button className="kpi-help" title="Total instructions across all programs: the leaderboard score." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.totalScore)}</div>
          <div className="kpi-sub">summed instructions</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Lower bound ≥<button className="kpi-help" title="Always-valid bound: Σ |targets − starting values| over valid puzzles." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.potential)}</div>
          <div className="kpi-sub">Σ |targets − starting|</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Headroom<button className="kpi-help" title="Instructions minus the lower bound: an upper bound on possible improvement, not a promise." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.headroom)}</div>
          <div className="kpi-sub">{pct(g.totalScore ? g.headroom / g.totalScore : 0)} of the score</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Sharing<button className="kpi-help" title="Fraction of summed build cost that is reused target work." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{pct(g.sharing)}</div>
          <div className="kpi-sub">reused target work</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Dead instructions<button className="kpi-help" title="Instructions that are in no target dependency cone." onClick={() => navigate("#/glossary")}>?</button></div>
          <div className="kpi-value">{fmt(g.waste)}</div>
          <div className="kpi-sub">feed no target</div>
        </div>
      </div>

      <div className="split">
        <section className="panel">
          <div className="panel-head">
            <div className="panel-title">Puzzles <span className="panel-sub" style={{ fontWeight: 400, marginLeft: 6 }}>click a row to open</span></div>
            <div className="toolbar">
              <input className="input" placeholder="Filter by id…" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} style={{ width: 140 }} />
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="id">Sort: id</option>
                <option value="headroom">Sort: headroom</option>
                <option value="score">Sort: instructions</option>
                <option value="sharing">Sort: sharing</option>
              </select>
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
                  <th style={{ width: 110 }}>Sharing</th>
                  <th className="r">Reuse</th>
                </tr>
              </thead>
              <tbody>
                {slice.map((p) => (
                  <tr key={p.id} onClick={() => navigate(`#/analysis/${p.id}`)}>
                    <td className="mono">
                      {p.id}
                      {!p.valid && <span className="pill target" style={{ marginLeft: 8, padding: "0 6px" }} title={p.error?.message}>invalid</span>}
                    </td>
                    <td className="r num">{p.programLength}</td>
                    <td className="r num">{p.targets}</td>
                    <td className="r num">{p.valid ? fmt(BigInt(p.lb)) : "–"}</td>
                    <td className="r num">{p.valid ? p.headroom : "–"}</td>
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
              <Histogram values={sm.rows.filter((p) => p.valid).map((p) => p.headroom)} bins={22} color="var(--target)" xLabel={(v) => v.toFixed(0)} />
            </div>
          </section>
          <section className="panel">
            <div className="panel-head"><div className="panel-title">Instructions vs. targets</div><div className="panel-sub">one dot per valid puzzle</div></div>
            <div className="panel-body">
              <DotPlot points={valid.map((p) => ({ x: p.targets, y: p.programLength, label: `${p.id}: ${p.programLength} instr, ${p.targets} targets` }))} xLabel="targets" yLabel="instructions" />
            </div>
          </section>
        </div>
      </div>

      {state.issues.length > 0 && (
        <div className="callout warn" style={{ marginTop: 16 }}>
          <b>{state.issues.length} file issue{state.issues.length > 1 ? "s" : ""}.</b> {state.issues.slice(0, 3).join(" · ")}
        </div>
      )}
    </div>
  );
}
