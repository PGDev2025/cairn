import { useEffect, useMemo, useRef, useState } from "react";
import type { Instruction, PuzzleAnalysis, TargetAnalysis } from "@cairn/core";
import { OP_GLYPH, fmt, short } from "../lib/format";

type Kind = "start" | "root" | "target" | "mid";

type GNode = {
  key: string;
  kind: Kind;
  value: bigint;
  instr?: Instruction;
  step?: number;
  depth: number;
  parents: string[];
  x: number;
  y: number;
  w: number;
  /** how many original instructions this node stands for when chains are collapsed */
  chain?: number;
};

const CHIP_W = 126;
const CHIP_H = 26;
const LEAF_W = 82;
const DX = 150;
const DY = 34;

function coneOf(p: PuzzleAnalysis, step: number): Set<number> {
  const seen = new Set<number>();
  if (step < 0) return seen;
  const stack = [step];
  while (stack.length) {
    const s = stack.pop()!;
    if (seen.has(s)) continue;
    seen.add(s);
    const ins = p.instructions[s];
    if (ins.pa >= 0) stack.push(ins.pa);
    if (ins.pb >= 0) stack.push(ins.pb);
  }
  return seen;
}

export function buildGraph(p: PuzzleAnalysis, rootStep: number, hideBorrowed: boolean, borrowed: Set<number>, collapse = true) {
  const targetSet = new Set(p.targets.map(String));
  const fullCone = coneOf(p, rootStep);
  const sliceSet = new Set([...fullCone].filter((s) => !hideBorrowed || !borrowed.has(s) || s === rootStep));
  const nodes = new Map<string, GNode>();
  const order = [...sliceSet].sort((a, b) => a - b);

  const leaf = (v: bigint): string => {
    const key = `L${v}`;
    if (!nodes.has(key)) nodes.set(key, { key, kind: "start", value: v, depth: 0, parents: [], x: 0, y: 0, w: LEAF_W });
    return key;
  };

  for (const idx of order) {
    const ins = p.instructions[idx];
    const key = `I${idx}`;
    const parents = [
      ins.pa >= 0 && sliceSet.has(ins.pa) ? `I${ins.pa}` : leaf(ins.av),
      ins.pb >= 0 && sliceSet.has(ins.pb) ? `I${ins.pb}` : leaf(ins.bv),
    ];
    const kind: Kind = idx === rootStep ? "root" : targetSet.has(String(ins.value)) ? "target" : "mid";
    nodes.set(key, {
      key, kind, value: ins.value, instr: ins, step: idx, depth: 0,
      parents: [...new Set(parents)], x: 0, y: 0, w: CHIP_W,
    });
  }

  const depthMemo = new Map<string, number>();
  const depthOf = (k: string): number => {
    if (depthMemo.has(k)) return depthMemo.get(k)!;
    const n = nodes.get(k)!;
    const d = n.parents.length ? 1 + Math.max(...n.parents.map(depthOf)) : 0;
    depthMemo.set(k, d);
    return d;
  };
  nodes.forEach((n) => (n.depth = depthOf(n.key)));

  // ---- collapse linear chains (singleton layers joined 1 -> 1) so deep DAGs stay readable
  if (collapse) {
    const pre: string[][] = [];
    nodes.forEach((n) => (pre[n.depth] ||= []).push(n.key));
    for (let i = 0; i < pre.length; i++) pre[i] ||= [];
    const childCount = new Map<string, number>();
    nodes.forEach((n) => n.parents.forEach((q) => childCount.set(q, (childCount.get(q) ?? 0) + 1)));
    const next = new Map<string, string>();
    const chainLen = new Map<string, number>();
    const find = (k: string): string => {
      let r = k;
      while (next.has(r)) r = next.get(r)!;
      return r;
    };
    for (let d = 0; d < pre.length - 1; d++) {
      if (pre[d].length !== 1 || pre[d + 1].length !== 1) continue;
      const q = pre[d][0], c = pre[d + 1][0];
      if (find(q) !== q) continue;
      const cn = nodes.get(c)!;
      if (cn.parents.length === 1 && cn.parents[0] === q && childCount.get(q) === 1) {
        next.set(q, c);
        chainLen.set(c, (chainLen.get(q) ?? 1) + 1);
      }
    }
    if (next.size) {
      const kept = new Map<string, GNode>();
      for (const n of nodes.values()) {
        const r = find(n.key);
        if (kept.has(r)) continue;
        const parents = [...new Set(n.parents.map(find))].filter((x) => x !== r);
        kept.set(r, { ...n, key: r, parents, chain: chainLen.get(r) ?? 1 });
      }
      nodes.clear();
      kept.forEach((v, k) => nodes.set(k, v));
      depthMemo.clear();
      nodes.forEach((n) => (n.depth = depthOf(n.key)));
    }
  }

  const layers: string[][] = [];
  nodes.forEach((n) => {
    (layers[n.depth] ||= []).push(n.key);
  });
  for (let i = 0; i < layers.length; i++) layers[i] ||= [];
  layers.forEach((l) => l.sort((a, b) => (nodes.get(a)!.value < nodes.get(b)!.value ? -1 : 1)));
  const posInLayer = new Map<string, number>();
  const reindex = () => layers.forEach((l) => l.forEach((k, i) => posInLayer.set(k, i)));
  reindex();
  for (let pass = 0; pass < 4; pass++) {
    for (let d = 1; d < layers.length; d++) {
      const score = (k: string) => {
        const ps = nodes.get(k)!.parents.map((q) => posInLayer.get(q) ?? 0);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
      };
      layers[d].sort((a, b) => score(a) - score(b));
      reindex();
    }
  }

  const maxLayer = Math.max(...layers.map((l) => l.length), 1);
  const H = Math.max(240, maxLayer * DY + 70);
  layers.forEach((l, d) => {
    const span = (l.length - 1) * DY;
    l.forEach((k, i) => {
      const n = nodes.get(k)!;
      n.x = 32 + d * DX;
      n.y = (H - span) / 2 + i * DY;
    });
  });
  const W = 32 + (layers.length - 1) * DX + CHIP_W + 240;
  return { nodes: [...nodes.values()], layers, W, H };
}

const KIND_COLOR: Record<Kind, string> = {
  start: "var(--accent)",
  root: "var(--target)",
  target: "var(--info)",
  mid: "#8a847b",
};

const place = (extent: number, viewSize: number, focus: number, frac: number) => {
  if (viewSize >= extent) return (extent - viewSize) / 2;
  return Math.max(0, Math.min(extent - viewSize, focus - viewSize * frac));
};

type View = { x: number; y: number; w: number; h: number };

export default function TargetGraph({
  puzzle,
  target,
  height = 460,
}: {
  puzzle: PuzzleAnalysis;
  target: TargetAnalysis;
  height?: number;
}) {
  const [path, setPath] = useState<{ step: number; value: bigint }[]>([{ step: target.step, value: target.value }]);
  const [hideBorrowed, setHideBorrowed] = useState(false);
  const [collapse, setCollapse] = useState(true);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [vb, setVb] = useState<View | null>(null);
  const [box, setBox] = useState({ w: 900, h: height });
  const shellRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const drag = useRef<{ x: number; y: number; vb: View } | null>(null);
  const [dragging, setDragging] = useState(false);
  const miniRef = useRef<SVGSVGElement | null>(null);
  const miniDrag = useRef(false);

  useEffect(() => {
    setPath([{ step: target.step, value: target.value }]);
    setSelected(null);
  }, [target.value, target.step]);

  const borrowed = useMemo(() => {
    const s = new Set<number>();
    for (const u of target.uses) {
      const t = puzzle.targetsAnalysis.find((x) => x.value === u);
      if (t && t.step >= 0) for (const c of coneOf(puzzle, t.step)) s.add(c);
    }
    return s;
  }, [puzzle, target]);

  const root = path[path.length - 1];
  const graph = useMemo(() => buildGraph(puzzle, root.step, hideBorrowed, borrowed, collapse), [puzzle, root.step, hideBorrowed, borrowed, collapse]);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth || 900, h: height }));
    ro.observe(el);
    setBox({ w: el.clientWidth || 900, h: height });
    return () => ro.disconnect();
  }, [height]);

  useEffect(() => setVb(null), [root.step, hideBorrowed, collapse]);

  const elementH = Math.min(height, graph.H + 16);

  const defaultView: View = useMemo(() => {
    // always open fitted to the whole graph; 1:1 is one click away
    const fit = Math.min(box.w / graph.W, elementH / graph.H);
    const k = Math.max(0.04, Math.min(1.25, fit));
    const w = box.w / k;
    const h = elementH / k;
    return { x: (graph.W - w) / 2, y: (graph.H - h) / 2, w, h };
  }, [graph, box, elementH]);

  const view = vb ?? defaultView;

  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cur = view;
      const mx = cur.x + ((e.clientX - rect.left) / rect.width) * cur.w;
      const my = cur.y + ((e.clientY - rect.top) / rect.height) * cur.h;
      const k = e.deltaY < 0 ? 0.88 : 1.14;
      const w = Math.min(graph.W * 2.5, Math.max(160, cur.w * k));
      const s = w / cur.w;
      setVb({ x: mx - (mx - cur.x) * s, y: my - (my - cur.y) * s, w, h: cur.h * s });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [view, graph.W]);

  const zoom = (k: number) => {
    const cur = view;
    const cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2;
    const w = Math.min(graph.W * 2.5, Math.max(160, cur.w * k));
    const s = w / cur.w;
    setVb({ x: cx - (cx - cur.x) * s, y: cy - (cy - cur.y) * s, w, h: cur.h * s });
  };

  const moveTo = (clientX: number, clientY: number) => {
    const el = miniRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const gx = ((clientX - r.left) / r.width) * graph.W;
    const gy = ((clientY - r.top) / r.height) * graph.H;
    setVb({ x: gx - view.w / 2, y: gy - view.h / 2, w: view.w, h: view.h });
  };

  const hot = useMemo(() => {
    if (!selected) return null;
    const byKey = new Map(graph.nodes.map((n) => [n.key, n]));
    const set = new Set<string>();
    const stack = [selected];
    while (stack.length) {
      const k = stack.pop()!;
      if (set.has(k)) continue;
      set.add(k);
      byKey.get(k)?.parents.forEach((q) => stack.push(q));
    }
    return set;
  }, [selected, graph.nodes]);

  const sel = selected ? graph.nodes.find((n) => n.key === selected) : null;
  const deep = graph.layers.length > 26;

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap", fontSize: 12.5 }}>
        <button className="crumb-btn" onClick={() => setPath(path.slice(0, 1))}>target {short(path[0].value)}</button>
        {path.slice(1).map((n, k) => (
          <span key={k} style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
            <span style={{ color: "var(--faint)" }}>›</span>
            <button className="crumb-btn" onClick={() => setPath(path.slice(0, k + 2))}>{short(n.value)}</button>
          </span>
        ))}
        {path.length > 1 && <span className="pill info" style={{ marginLeft: 6 }}>{path.length - 1} level{path.length > 2 ? "s" : ""} deep</span>}
      </div>

      <div className="graph-shell" ref={shellRef}>
        <div className="graph-tools">
          <button
            className="icon-btn"
            title="Actual size (1:1)"
            onClick={() => {
              const w = box.w, h = elementH;
              const rootNode = graph.nodes.find((n) => n.kind === "root") ?? graph.nodes[0];
              setVb({
                x: Math.max(0, Math.min(Math.max(0, graph.W - w), rootNode.x + CHIP_W - w * 0.72)),
                y: Math.max(0, Math.min(Math.max(0, graph.H - h), rootNode.y - h / 2)),
                w, h,
              });
            }}
          >1:1</button>
          <button className="icon-btn" onClick={() => zoom(0.8)} title="Zoom in">+</button>
          <button className="icon-btn" onClick={() => zoom(1.25)} title="Zoom out">−</button>
          <button
            className="icon-btn"
            onClick={() => {
              const k = Math.min(box.w / graph.W, elementH / graph.H);
              const w = box.w / k, h = elementH / k;
              setVb({ x: (graph.W - w) / 2, y: (graph.H - h) / 2, w, h });
            }}
            title="Fit to view"
          >⤢</button>
        </div>
        <svg
          ref={svgRef}
          className={"graph-svg" + (dragging ? " dragging" : "")}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          style={{ height: elementH }}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={(e) => {
            (e.target as Element).setPointerCapture?.(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY, vb: { ...view } };
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            const rect = svgRef.current!.getBoundingClientRect();
            setVb({
              x: drag.current.vb.x - (e.clientX - drag.current.x) * (drag.current.vb.w / rect.width),
              y: drag.current.vb.y - (e.clientY - drag.current.y) * (drag.current.vb.h / rect.height),
              w: drag.current.vb.w,
              h: drag.current.vb.h,
            });
          }}
          onPointerUp={() => { drag.current = null; setDragging(false); }}
          onPointerLeave={() => { drag.current = null; setDragging(false); }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="9" markerHeight="9" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" fill="#b8b2a8" />
            </marker>
            <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
              <circle cx="1.2" cy="1.2" r="0.9" fill="#e7e3dc" />
            </pattern>
          </defs>
          <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="url(#dots)" />

          {!deep &&
            graph.layers.map((_, d) => (
              <g key={d}>
                <line x1={32 + d * DX - 26} x2={32 + d * DX - 26} y1={0} y2={graph.H} stroke="var(--border)" strokeDasharray="2 6" opacity={0.8} />
                <text x={32 + d * DX - 26} y={graph.H - 10} fontSize="9" fill="var(--faint)" textAnchor="middle" fontFamily="var(--font-mono)">{d}</text>
              </g>
            ))}

          {graph.nodes.map((n) =>
            n.parents.map((pk) => {
              const p = graph.nodes.find((x) => x.key === pk)!;
              const x1 = p.x + p.w, y1 = p.y + CHIP_H / 2;
              const x2 = n.x, y2 = n.y + CHIP_H / 2;
              const mx = (x1 + x2) / 2;
              const hov = hovered && (pk === hovered || n.key === hovered);
              const lit = (!hot || (hot.has(n.key) && hot.has(pk))) && (!hovered || hov);
              return (
                <path
                  key={`${pk}-${n.key}`}
                  d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2 - 2},${y2}`}
                  fill="none"
                  stroke={hov ? "var(--accent)" : lit && hot ? "rgba(154,91,6,0.6)" : n.kind === "root" ? "rgba(154,91,6,0.4)" : "#c9c4bb"}
                  strokeWidth={hov ? 1.8 : lit && hot ? 1.6 : 1.2}
                  opacity={lit ? 1 : 0.15}
                  markerEnd="url(#arrow)"
                />
              );
            })
          )}

          {graph.nodes.map((n) => {
            const c = KIND_COLOR[n.kind];
            const isSel = selected === n.key;
            const lit = !hot || hot.has(n.key);
            const canDrill = n.instr !== undefined && n.step !== undefined && n.step !== root.step;
            return (
              <g
                key={n.key}
                transform={`translate(${n.x},${n.y})`}
                style={{ cursor: canDrill ? "zoom-in" : "pointer" }}
                opacity={lit ? 1 : 0.22}
                onMouseEnter={() => setHovered(n.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(isSel ? null : n.key);
                  if (canDrill) setPath([...path, { step: n.step!, value: n.value }]);
                }}
              >
                <title>{`${n.instr ? `[${n.instr.op}] ` : ""}${fmt(n.value)}${n.step != null ? ` · step ${n.step}` : " · starting value"}${canDrill ? " · click to drill in" : ""}`}</title>
                <rect
                  width={n.w}
                  height={CHIP_H}
                  rx={n.kind === "start" ? CHIP_H / 2 : 6}
                  fill={n.kind === "start" ? "var(--accent-soft)" : n.kind === "root" ? "var(--target-soft)" : "var(--surface)"}
                  stroke={isSel ? "var(--text)" : hovered === n.key ? "var(--accent)" : c}
                  strokeOpacity={n.kind === "mid" ? 0.4 : 0.9}
                  strokeWidth={isSel || hovered === n.key ? 1.8 : 1}
                />
                {n.instr && (
                  <g>
                    <rect x={5} y={5} width={16} height={16} rx={3} fill={c} opacity={0.18} />
                    <text x={13} y={17} fontSize="11" textAnchor="middle" fill={c} fontFamily="var(--font-mono)">
                      {OP_GLYPH[n.instr.op]}
                    </text>
                  </g>
                )}
                <text
                  x={n.instr ? 27 : n.w / 2}
                  y={17}
                  fontSize="11"
                  textAnchor={n.instr ? "start" : "middle"}
                  fill={n.kind === "start" ? "var(--accent)" : "var(--text)"}
                  fontFamily="var(--font-mono)"
                >
                  {short(n.value)}
                </text>
                {!!n.chain && n.chain > 1 && (
                  <text x={n.w - 6} y={17} fontSize="9" textAnchor="end" fill="var(--muted)" fontFamily="var(--font-mono)">
                    ×{n.chain}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <svg
          ref={miniRef}
          className="minimap"
          viewBox={`0 0 ${graph.W} ${graph.H}`}
          preserveAspectRatio="none"
          onPointerDown={(e) => { miniDrag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); moveTo(e.clientX, e.clientY); }}
          onPointerMove={(e) => { if (miniDrag.current) moveTo(e.clientX, e.clientY); }}
          onPointerUp={() => { miniDrag.current = false; }}
          onPointerLeave={() => { miniDrag.current = false; }}
        >
          {graph.nodes.map((n) => (
            <rect key={n.key} x={n.x} y={n.y} width={n.w} height={CHIP_H} rx={3} fill={KIND_COLOR[n.kind]} opacity={0.5} />
          ))}
          <rect x={view.x} y={view.y} width={view.w} height={view.h} fill="rgba(15,122,79,0.07)" stroke="var(--accent)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 16, flexWrap: "wrap" }}>
        <div className="legend">
          <button className={"pill" + (hideBorrowed ? " accent" : "")} style={{ cursor: "pointer" }} onClick={() => setHideBorrowed((v) => !v)}>
            {hideBorrowed ? "reused subtrees hidden" : "hide reused subtrees"}
          </button>
          <button className={"pill" + (collapse ? " accent" : "")} style={{ cursor: "pointer" }} onClick={() => setCollapse((v) => !v)} title="Compress runs of single-instruction layers into one node">
            {collapse ? "chains collapsed" : "chains expanded"}
          </button>
          <span><i style={{ background: "var(--accent)" }} /> starting value</span>
          <span><i style={{ background: "var(--target)" }} /> this node</span>
          <span><i style={{ background: "var(--info)" }} /> other target</span>
          <span><i style={{ background: "#8a847b" }} /> intermediate</span>
        </div>
        <div className="muted" style={{ fontSize: 11.5 }}>
          click a node to drill in · drag to pan · scroll to zoom · {graph.layers.length} layers · {graph.nodes.length} nodes
        </div>
      </div>

      {sel && (
        <div className="panel" style={{ marginTop: 12 }}>
          <div className="panel-head">
            <div className="panel-title">{sel.kind === "start" ? "Starting value" : `Instruction #${sel.step}`}</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <div className="panel-sub mono">{fmt(sel.value)}</div>
              {sel.instr && (
                <button className="btn" style={{ padding: "2px 8px", fontSize: 11.5 }} onClick={() => navigator.clipboard?.writeText(expression(puzzle, sel.step!, 0, 64))}>
                  copy expression
                </button>
              )}
            </div>
          </div>
          <div className="panel-body" style={{ display: "grid", gap: 10 }}>
            {sel.instr ? (
              <>
                <div className="mono" style={{ fontSize: 12.5, color: "var(--text-2)" }}>
                  [{JSON.stringify(sel.instr.op)}, {sel.instr.i}, {sel.instr.j}, {sel.instr.d}] · {fmt(sel.instr.av)} {OP_GLYPH[sel.instr.op]} {fmt(sel.instr.bv)} = {fmt(sel.instr.value)} → r{sel.instr.d}
                </div>
                <div className="mono" style={{ fontSize: 12, color: "var(--muted)", overflowWrap: "anywhere" }}>
                  {expression(puzzle, sel.step!, 0)}
                </div>
              </>
            ) : (
              <div className="mono" style={{ fontSize: 12.5, color: "var(--accent)" }}>{fmt(sel.value)} sits in a starting register</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function expression(p: PuzzleAnalysis, idx: number, depth: number, max = 5): string {
  if (idx < 0) return "?";
  const n = p.instructions[idx];
  if (depth > max) return "…";
  const a = n.pa >= 0 ? expression(p, n.pa, depth + 1, max) : fmt(n.av);
  const b = n.pb >= 0 ? expression(p, n.pb, depth + 1, max) : fmt(n.bv);
  return `(${a} ${OP_GLYPH[n.op]} ${b})`;
}
