import { useMemo } from "react";

const W = 520;

export function Histogram({
  values,
  bins = 22,
  height = 150,
  color = "var(--accent)",
  xLabel,
  marker,
}: {
  values: number[];
  bins?: number;
  height?: number;
  color?: string;
  xLabel?: (v: number) => string;
  marker?: { value: number; label: string };
}) {
  const H = height;
  const { counts, edges, maxC } = useMemo(() => {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const step = (hi - lo) / bins || 1;
    const counts = new Array(bins).fill(0);
    for (const v of values) {
      const k = Math.min(bins - 1, Math.floor((v - lo) / step));
      counts[k]++;
    }
    const edges = Array.from({ length: bins + 1 }, (_, i) => lo + i * step);
    const raw = Math.max(...counts, 1);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p <= 1 ? 1 : raw / p <= 2 ? 2 : raw / p <= 5 ? 5 : 10;
    return { counts, edges, maxC: Math.max(m * p, raw) };
  }, [values, bins]);

  const padL = 30, padB = 22, padT = 8;
  const bw = (W - padL - 8) / bins;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line
            x1={padL}
            x2={W - 8}
            y1={padT + (1 - f) * (H - padT - padB)}
            y2={padT + (1 - f) * (H - padT - padB)}
            stroke="var(--line)"
            strokeDasharray={f === 0 ? "0" : "3 4"}
          />
          <text x={padL - 6} y={padT + (1 - f) * (H - padT - padB) + 3} fontSize="10" fill="var(--muted)" textAnchor="end" fontFamily="var(--font-mono)">
            {Math.round(f * maxC)}
          </text>
        </g>
      ))}
      {counts.map((c, i) => {
        const h = (c / maxC) * (H - padT - padB);
        return (
          <g key={i}>
            <rect x={padL + i * bw + 0.5} y={H - padB - h} width={Math.max(1, bw - 1)} height={h} fill={color} opacity={0.5 + 0.45 * (c / maxC)}>
              <title>{`${xLabel ? xLabel(edges[i]) : edges[i].toFixed(2)} – ${xLabel ? xLabel(edges[i + 1]) : edges[i + 1].toFixed(2)}: ${c}`}</title>
            </rect>
          </g>
        );
      })}
      {marker && marker.value >= edges[0] && marker.value <= edges[bins] && (
        <g>
          <line
            x1={padL + ((marker.value - edges[0]) / (edges[bins] - edges[0] || 1)) * (W - padL - 8)}
            x2={padL + ((marker.value - edges[0]) / (edges[bins] - edges[0] || 1)) * (W - padL - 8)}
            y1={padT} y2={H - padB}
            stroke="var(--ink-2)" strokeDasharray="3 4" strokeWidth={1}
          />
          <text
            x={padL + ((marker.value - edges[0]) / (edges[bins] - edges[0] || 1)) * (W - padL - 8) + 4}
            y={padT + 10} fontSize="9.5" fill="var(--ink-2)" fontFamily="var(--font-mono)"
          >{marker.label}</text>
        </g>
      )}
      <text x={padL} y={H - 6} fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">{xLabel ? xLabel(edges[0]) : edges[0].toFixed(2)}</text>
      <text x={W - 8} y={H - 6} fontSize="10" fill="var(--muted)" textAnchor="end" fontFamily="var(--font-mono)">{xLabel ? xLabel(edges[bins]) : edges[bins].toFixed(2)}</text>
    </svg>
  );
}

export type Pt = { x: number; y: number; label?: string; color?: string; r?: number };

export function DotPlot({
  points,
  height = 190,
  xLabel,
  yLabel,
}: {
  points: Pt[];
  height?: number;
  xLabel: string;
  yLabel: string;
}) {
  const H = height;
  const padL = 44, padB = 26, padR = 10, padT = 10;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sx = (v: number) => padL + ((v - x0) / (x1 - x0 || 1)) * (W - padL - padR);
  const sy = (v: number) => padT + (1 - (v - y0) / (y1 - y0 || 1)) * (H - padT - padB);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={padL} x2={W - padR} y1={padT + f * (H - padT - padB)} y2={padT + f * (H - padT - padB)} stroke="var(--line)" strokeDasharray="3 4" />
      ))}
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={p.r ?? 2.6} fill={p.color ?? "var(--accent)"} opacity={0.4}>
          {p.label && <title>{p.label}</title>}
        </circle>
      ))}
      <text x={(padL + W - padR) / 2} y={H - 4} fontSize="10" fill="var(--muted)" textAnchor="middle">{xLabel}</text>
      <text transform={`translate(10 ${(H - padB) / 2}) rotate(-90)`} fontSize="10" fill="var(--muted)" textAnchor="middle">{yLabel}</text>
      {[0, 0.5, 1].map((f) => (
        <text key={f} x={padL - 6} y={padT + (1 - f) * (H - padT - padB) + 3} fontSize="10" fill="var(--muted)" textAnchor="end" fontFamily="var(--font-mono)">
          {(y0 + f * (y1 - y0)).toFixed(0)}
        </text>
      ))}
      <text x={padL} y={H - padB + 12} fontSize="10" fill="var(--muted)" fontFamily="var(--font-mono)">{x0.toFixed(0)}</text>
      <text x={W - padR} y={H - padB + 12} fontSize="10" fill="var(--muted)" textAnchor="end" fontFamily="var(--font-mono)">{x1.toFixed(0)}</text>
    </svg>
  );
}

export function CostBars({
  items,
  max,
  bare,
  onHover,
}: {
  items: { label: string; a: number; b?: number }[];
  max?: number;
  bare?: boolean;
  onHover?: (label: string | null) => void;
}) {
  const m = max ?? Math.max(...items.map((i) => i.a + (i.b ?? 0)), 1);
  return (
    <div>
      {items.map((it) => (
        <div className="bar-row" key={it.label} onMouseEnter={() => onHover?.(it.label)} onMouseLeave={() => onHover?.(null)}>
          <div className="bar-label" title={it.label}>{it.label}</div>
          <div className={"bar-track" + (bare ? " bare" : "")} title={`${it.label}: ${it.a}${it.b ? ` own + ${it.b} shared` : ""}`}>
            <div className="bar-fill" style={{ width: `${(it.a / m) * 100}%` }} />
            {!!it.b && <div className="bar-fill borrowed" style={{ width: `${(it.b / m) * 100}%` }} />}
          </div>
          <div className="bar-value">{it.a + (it.b ?? 0)}</div>
        </div>
      ))}
    </div>
  );
}
