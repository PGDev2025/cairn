import { useMemo, useState } from "react";
import type { PuzzleAnalysis } from "@cairn/core";
import { fmt, short } from "../lib/format";

export default function ReuseMatrix({ puzzle }: { puzzle: PuzzleAnalysis }) {
  const [onlyReused, setOnlyReused] = useState(false);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);

  const { values, cells, rowCount, colCount } = useMemo(() => {
    const byValue = new Map(puzzle.targetsAnalysis.map((t) => [t.value, t]));
    // topological order: a target comes after every target it uses
    const depth = new Map<bigint, number>();
    const depthOf = (v: bigint): number => {
      if (depth.has(v)) return depth.get(v)!;
      depth.set(v, 0);
      const t = byValue.get(v);
      const d = t && t.uses.length ? 1 + Math.max(...t.uses.map(depthOf)) : 0;
      depth.set(v, d);
      return d;
    };
    let values = [...puzzle.targets].sort((a, b) => depthOf(a) - depthOf(b) || (a < b ? -1 : a > b ? 1 : 0));
    if (onlyReused) {
      const live = new Set<bigint>();
      for (const v of values) {
        const t = byValue.get(v)!;
        if (t.uses.length) { live.add(v); t.uses.forEach((u) => live.add(u)); }
      }
      values = values.filter((v) => live.has(v));
    }
    const pos = new Map(values.map((v, i) => [v, i]));
    const cells = values.map((v) => new Set((byValue.get(v)?.uses ?? []).map((u) => pos.get(u)!).filter((x) => x !== undefined)));
    const rowCount = values.map((v) => byValue.get(v)?.uses.length ?? 0);
    const colCount = values.map((_, c) => cells.filter((s) => s.has(c)).length);
    return { values, cells, rowCount, colCount };
  }, [puzzle, onlyReused]);

  const maxCol = Math.max(...colCount, 1);

  return (
    <div>
      <div className="toolbar" style={{ marginBottom: 12 }}>
        <label className="pill" style={{ cursor: "pointer", gap: 6 }}>
          <input type="checkbox" checked={onlyReused} onChange={(e) => setOnlyReused(e.target.checked)} />
          only targets with reuse
        </label>
        <span className="hint">Hover a cell to trace its row and column.</span>
      </div>

      <div className="matrix-scroll">
        <table className="matrix" onMouseLeave={() => setHover(null)}>
          <thead>
            <tr>
              <th />
              {values.map((v, i) => (
                <th key={i} className={hover?.c === i ? "col hl" : ""} style={{ height: 58, verticalAlign: "bottom" }}>
                  <div style={{ transform: "rotate(-55deg)", transformOrigin: "bottom left", width: 12, whiteSpace: "nowrap", textAlign: "left" }}>
                    {short(v)}
                  </div>
                </th>
              ))}
              <th style={{ paddingLeft: 8 }} title="number of targets this build reuses">uses</th>
            </tr>
          </thead>
          <tbody>
            {values.map((v, r) => (
              <tr key={r}>
                <th className={"row" + (hover?.r === r ? " hl" : "")} title={fmt(v)}>{short(v)}</th>
                {values.map((_, c) => {
                  const hit = cells[r].has(c);
                  const cross = hover && (hover.r === r || hover.c === c);
                  return (
                    <td
                      key={c}
                      className={(r === c ? "self" : hit ? "hit" : "") + (cross ? " cross" : "") + (hover?.r === r && hover?.c === c ? " focus" : "")}
                      onMouseEnter={() => setHover({ r, c })}
                      title={r === c ? fmt(v) : `${short(values[r])} ${hit ? "uses" : "does not use"} ${short(values[c])}`}
                    />
                  );
                })}
                <td className="mono" style={{ paddingLeft: 8, fontSize: 10.5, color: rowCount[r] ? "var(--ink-2)" : "var(--faint)" }}>
                  {rowCount[r] || ""}
                </td>
              </tr>
            ))}
            <tr>
              <th className="row" style={{ color: "var(--muted)" }} title="number of builds that reuse this target">used by</th>
              {colCount.map((c, i) => (
                <td key={i} className={hover?.c === i ? "cross" : ""} style={{ background: "transparent", fontSize: 9.5, textAlign: "center", color: c ? "var(--target)" : "var(--faint)", fontFamily: "var(--font-mono)", width: 15 }}>
                  {c || ""}
                </td>
              ))}
              <td />
            </tr>
          </tbody>
        </table>
      </div>

      <div className="legend" style={{ marginTop: 12 }}>
        <span><i style={{ background: "var(--target)", borderRadius: 2 }} /> row's build contains the column target</span>
        <span><i style={{ background: "#f4f2ee", borderRadius: 2 }} /> same target</span>
        <span className="muted">sorted by dependency depth, top → bottom</span>
      </div>
      <div className="hint" style={{ marginTop: 8 }}>
        Strongest hub: <span className="mono" style={{ color: "var(--target)" }}>{short(values[colCount.indexOf(maxCol)])}</span> is
        reused by {maxCol} other target{maxCol === 1 ? "" : "s"}.
      </div>
    </div>
  );
}
