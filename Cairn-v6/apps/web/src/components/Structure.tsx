import { useMemo, useState } from "react";
import type { PuzzleAnalysis } from "@cairn/core";
import { navigate } from "../App";
import { OP_GLYPH, fmt, short } from "../lib/format";

const W = 720;

export default function Structure({ puzzle }: { puzzle: PuzzleAnalysis }) {
  const n = puzzle.instructions.length;
  const [sortKey, setSortKey] = useState<"targets" | "lifetime">("targets");

  const derived = useMemo(() => {
    const lastUse = new Array<number>(n).fill(-1);
    puzzle.instructions.forEach((ins, k) => {
      if (ins.pa >= 0) lastUse[ins.pa] = Math.max(lastUse[ins.pa], k);
      if (ins.pb >= 0) lastUse[ins.pb] = Math.max(lastUse[ins.pb], k);
    });
    const targetUse = new Map<number, number>();
    for (const t of puzzle.targetsAnalysis) for (const s of t.cone) targetUse.set(s, (targetUse.get(s) ?? 0) + 1);

    const lifetimes = puzzle.instructions.map((_, k) => (lastUse[k] >= 0 ? lastUse[k] : k) - k);
    const distinct = new Set(puzzle.instructions.map((i) => String(i.value))).size;
    const shared = [...targetUse.values()].filter((c) => c > 1).length;

    // register occupancy segments
    const regVal: (bigint | null)[] = new Array(48).fill(null);
    const open = new Array<number>(48).fill(-1);
    puzzle.starting.forEach((v, i) => { regVal[i] = v; open[i] = 0; });
    const segs: { reg: number; from: number; to: number; value: bigint }[] = [];
    for (let k = 0; k < n; k++) {
      const ins = puzzle.instructions[k];
      if (regVal[ins.d] !== null && open[ins.d] >= 0) segs.push({ reg: ins.d, from: open[ins.d], to: k, value: regVal[ins.d]! });
      regVal[ins.d] = ins.value;
      open[ins.d] = k;
    }
    for (let r = 0; r < 48; r++) if (regVal[r] !== null && open[r] >= 0) segs.push({ reg: r, from: open[r], to: n, value: regVal[r]! });

    const rows = [...new Set(segs.map((s) => s.reg))].sort((a, b) => a - b);
    const targetSet = new Set(puzzle.targets.map(String));

    return {
      lifetimes, distinct, shared,
      maxLive: Math.max(...puzzle.pressure, 0),
      maxNeeded: Math.max(...puzzle.pressureNeeded, 0),
      peakStep: puzzle.pressure.indexOf(Math.max(...puzzle.pressure, 0)),
      meanLive: puzzle.pressure.reduce((a, b) => a + b, 0) / Math.max(1, n),
      avgLife: lifetimes.reduce((a, b) => a + b, 0) / Math.max(1, n),
      segs, rows, targetSet,
      topHelpers: puzzle.instructions
        .map((ins, k) => ({ ins, k, lifetime: lifetimes[k], targets: targetUse.get(k) ?? 0 }))
        .filter((h) => h.targets > 1),
    };
  }, [puzzle, n]);

  if (!n) return <div className="empty">No instructions.</div>;

  const H = 120;
  const padL = 34, padB = 16, padT = 8;
  const maxLive = 48; // scale to the register capacity, not to the peak
  const sx = (k: number) => padL + (k / Math.max(1, n - 1)) * (W - padL - 8);
  const sy = (v: number) => padT + (1 - v / maxLive) * (H - padT - padB);
  const line = puzzle.pressure.map((v, k) => `${k === 0 ? "M" : "L"}${sx(k).toFixed(1)},${sy(v).toFixed(1)}`).join(" ");

  const rowH = 12;
  const ganttH = Math.max(derived.rows.length, 1) * rowH + 22;

  return (
    <div className="stack">
      <div className="kpis">
        <div className="kpi"><div className="kpi-label">Helpers produced<button className="kpi-help" title="Distinct values the program computes." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{derived.distinct}</div><div className="kpi-sub">distinct values in the program</div></div>
        <div className="kpi"><div className="kpi-label">Peak live<button className="kpi-help" title="Most registers live at once, counting values kept because they are targets." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{derived.maxLive}</div><div className="kpi-sub">{derived.maxNeeded} strictly needed · of 48</div></div>
        <div className="kpi"><div className="kpi-label">Mean live<button className="kpi-help" title="Average live registers per instruction." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{derived.meanLive.toFixed(1)}</div><div className="kpi-sub">registers over the run</div></div>
        <div className="kpi"><div className="kpi-label">Mean lifetime<button className="kpi-help" title="Steps between producing a value and its last use." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{derived.avgLife.toFixed(1)}</div><div className="kpi-sub">steps a value stays needed</div></div>
        <div className="kpi"><div className="kpi-label">Shared helpers<button className="kpi-help" title="Intermediate values used by two or more targets." onClick={() => navigate("#/glossary")}>?</button></div><div className="kpi-value">{derived.shared}</div><div className="kpi-sub">used by 2+ targets</div></div>
      </div>

      <div className="split">
        <section className="panel">
          <div className="panel-head"><div className="panel-title">Register pressure</div><div className="panel-sub">live registers per instruction · peak {derived.maxLive} of 48</div></div>
          <div className="panel-body">
            <svg viewBox={`0 0 ${W} ${H}`} width="100%">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <g key={f}>
                  <line x1={padL} x2={W - 8} y1={padT + f * (H - padT - padB)} y2={padT + f * (H - padT - padB)} stroke="var(--border)" strokeDasharray="3 4" />
                  <text x={padL - 6} y={padT + f * (H - padT - padB) + 3} fontSize="9" textAnchor="end" fill="var(--muted)" fontFamily="var(--font-mono)">
                    {Math.round((1 - f) * maxLive)}
                  </text>
                </g>
              ))}
              <path d={`${line} L${sx(n - 1)},${sy(0)} L${sx(0)},${sy(0)} Z`} fill="var(--accent)" opacity={0.12} />
              <path d={line} fill="none" stroke="var(--accent)" strokeWidth={1.4} />
              <line x1={sx(derived.peakStep)} x2={sx(derived.peakStep)} y1={padT} y2={H - padB} stroke="var(--target)" strokeDasharray="2 3" opacity={0.7} />
              <text
                x={sx(derived.peakStep) + (derived.peakStep > n / 2 ? -4 : 4)}
                y={padT + 10}
                fontSize="9"
                textAnchor={derived.peakStep > n / 2 ? "end" : "start"}
                fill="var(--target)"
                fontFamily="var(--font-mono)"
              >peak {derived.maxLive} @ {derived.peakStep}</text>
              <line x1={padL} x2={W - 8} y1={padT} y2={padT} stroke="var(--target)" strokeDasharray="4 4" opacity={0.45} />
              <text x={W - 8} y={padT - 1} fontSize="9" textAnchor="end" fill="var(--target)" fontFamily="var(--font-mono)">48 capacity</text>
              {[0, 0.5, 1].map((f) => (
                <text key={f} x={padL + f * (W - padL - 8)} y={H - 4} fontSize="9" textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} fill="var(--muted)" fontFamily="var(--font-mono)">
                  {f === 1 ? `step ${n}` : `step ${Math.round(f * n)}`}
                </text>
              ))}
            </svg>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head"><div className="panel-title">Helper reuse</div><div className="panel-sub">top helpers by number of targets using them</div></div>
          <div className="panel-body flush">
            <table className="table">
              <thead>
                <tr>
                  <th>Value</th><th className="r">Step</th>
                  <th className="r" style={{ cursor: "pointer", color: sortKey === "lifetime" ? "var(--text)" : undefined }} onClick={() => setSortKey("lifetime")}>Lifetime {sortKey === "lifetime" ? "↓" : ""}</th>
                  <th className="r" style={{ cursor: "pointer", color: sortKey === "targets" ? "var(--text)" : undefined }} onClick={() => setSortKey("targets")}>Targets {sortKey === "targets" ? "↓" : ""}</th>
                </tr>
              </thead>
              <tbody>
                {[...derived.topHelpers]
                  .sort((a, b) => (sortKey === "targets" ? b.targets - a.targets || b.lifetime - a.lifetime : b.lifetime - a.lifetime || b.targets - a.targets))
                  .slice(0, 14)
                  .map((h) => (
                  <tr key={h.k} style={{ cursor: "default" }}>
                    <td className="mono" title={fmt(h.ins.value)}>{short(h.ins.value)}</td>
                    <td className="r num">{h.k}</td>
                    <td className="r num">{h.lifetime}</td>
                    <td className="r num" style={{ color: "var(--info)" }}>{h.targets}</td>
                  </tr>
                  ))}
                {!derived.topHelpers.length && <tr><td colSpan={4} className="faint">No helper is shared by more than one target.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">Register occupancy</div>
          <div className="panel-sub">each row is a register, each block a value living there</div>
        </div>
        <div className="panel-body">
          <svg viewBox={`0 0 ${W} ${ganttH}`} width="100%">
            {derived.rows.map((r, i) => (
              <g key={r}>
                <text x={padL - 8} y={14 + i * rowH + 3.5} fontSize="9" textAnchor="end" fill="var(--muted)" fontFamily="var(--font-mono)">r{r}</text>
                <line x1={padL} x2={W - 8} y1={14 + i * rowH + 3} y2={14 + i * rowH + 3} stroke="var(--border)" strokeDasharray="2 6" />
                {derived.segs.filter((s) => s.reg === r).map((s, k) => {
                  const x = padL + (s.from / n) * (W - padL - 8);
                  const w = Math.max(1.5, ((s.to - s.from) / n) * (W - padL - 8));
                  const isTarget = derived.targetSet.has(String(s.value));
                  return (
                    <rect key={k} x={x} y={14 + i * rowH} width={w} height={rowH - 5} rx={1.5}
                      fill={isTarget ? "var(--target)" : "var(--accent)"}
                      opacity={isTarget ? 0.55 : 0.28}>
                      <title>{`r${r} · steps ${s.from}–${s.to} · ${fmt(s.value)}${isTarget ? " (target)" : ""}`}</title>
                    </rect>
                  );
                })}
              </g>
            ))}
          </svg>
          <div className="legend" style={{ marginTop: 10 }}>
            <span><i style={{ background: "var(--accent)", opacity: 0.5 }} /> helper value</span>
            <span><i style={{ background: "var(--target)" }} /> target value</span>
            <span className="faint">· {derived.rows.length} registers ever used of 48</span>
          </div>
        </div>
      </section>

      <div className="callout info">
        <b>Reading this:</b> "helpers" are the intermediate values a program produces. A high peak live count means the program is
        register-hungry; a long lifetime for a value that few targets use is wasted occupancy. {OP_GLYPH["*"]} chains are the usual
        cause of both.{" "}
        {puzzle.stats.recomputed > 0
          ? `${puzzle.stats.recomputed} instructions rebuild a value that already exists.`
          : "No value is built twice in this program."}
      </div>
    </div>
  );
}
