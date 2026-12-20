import { useEffect, useMemo, useRef, useState } from "react";
import type { PuzzleAnalysis } from "@cairn/core";
import { OP_GLYPH, fmt } from "../lib/format";

export default function ProgramStream({ puzzle }: { puzzle: PuzzleAnalysis }) {
  const [step, setStep] = useState(puzzle.programLength);
  const [playing, setPlaying] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => setStep(puzzle.programLength), [puzzle.id]);

  useEffect(() => {
    if (!playing) return;
    if (step >= puzzle.programLength) { setPlaying(false); return; }
        const t = setTimeout(() => setStep((s) => Math.min(puzzle.programLength, s + 1)), 220);
        return () => clearTimeout(t);
      }, [playing, step, puzzle.programLength]);

  const regs = useMemo(() => {
    const r: (bigint | null)[] = new Array(48).fill(null);
    puzzle.starting.forEach((v, i) => (r[i] = v));
    for (let k = 0; k < step; k++) {
      const ins = puzzle.instructions[k];
      r[ins.d] = ins.value;
    }
    return r;
  }, [puzzle, step]);

  const targetSet = useMemo(() => new Set(puzzle.targets), [puzzle]);
  const last = step > 0 ? puzzle.instructions[step - 1] : null;

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(".prog-line.on");
    el?.scrollIntoView({ block: "nearest" });
  }, [step]);

  return (
    <div className="split">
      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">Instruction stream</div>
          <div className="panel-sub mono">{step} of {puzzle.programLength} applied</div>
        </div>
        <div className="panel-body" style={{ paddingBottom: 10 }}>
          <div className="toolbar" style={{ marginBottom: 10 }}>
            <button className="seg" style={{ padding: "5px 12px" }} onClick={() => setPlaying((p) => !p)}>
              {playing ? "❚❚ pause" : "▶ play"}
            </button>
            <button className="seg" style={{ padding: "5px 10px" }} onClick={() => setStep(0)}>⏮</button>
            <button className="seg" style={{ padding: "5px 10px" }} onClick={() => setStep((s) => Math.max(0, s - 1))}>‹</button>
            <button className="seg" style={{ padding: "5px 10px" }} onClick={() => setStep((s) => Math.min(puzzle.programLength, s + 1))}>›</button>
            <button className="seg" style={{ padding: "5px 10px" }} onClick={() => setStep(puzzle.programLength)}>⏭</button>
            <button
              className="seg"
              style={{ padding: "5px 10px" }}
              title="Jump to the next target"
              onClick={() => {
                const steps = puzzle.targetsAnalysis.map((t) => t.step).filter((s) => s >= 0).sort((a, b) => a - b);
                const next = steps.find((s) => s + 1 > step);
                if (next !== undefined) { setPlaying(false); setStep(next + 1); }
              }}
            >◆ next</button>
          </div>
          <div className="slider-wrap">
            <input
              type="range"
              min={0}
              max={puzzle.programLength}
              value={step}
              onChange={(e) => { setPlaying(false); setStep(Number(e.target.value)); }}
            />
            <div className="slider-ticks">
              {puzzle.targetsAnalysis.filter((t) => t.step >= 0).map((t) => (
                <span
                  key={String(t.value)}
                  className={"slider-tick" + (step > t.step ? " done" : "")}
                  style={{ left: `${((t.step + 1) / Math.max(1, puzzle.programLength)) * 100}%` }}
                  title={`target ${t.value}`}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="panel-body flush">
          <div className="prog-list" ref={listRef}>
            <div className="prog-line prog-head">
              <span>step</span><span>instruction</span><span>evaluation</span>
            </div>
            {puzzle.instructions.map((ins, k) => (
              <div key={k} className={"prog-line" + (k === step - 1 ? " on" : "")} onClick={() => { setPlaying(false); setStep(k + 1); }} style={{ cursor: "pointer" }}>
                <span className="prog-step">{String(k).padStart(3, "0")}</span>
                <span className="prog-op">
                  {OP_GLYPH[ins.op]} r{ins.i}, r{ins.j} → r{ins.d}
                </span>
                <span className="prog-val">
                  {fmt(ins.av)} {OP_GLYPH[ins.op]} {fmt(ins.bv)} = {fmt(ins.value)}
                  {targetSet.has(ins.value) && <span className="tg"> ◆</span>}
                </span>
              </div>
            ))}
            {puzzle.error && (
              <div className="prog-line err">
                <span className="prog-step">{puzzle.programLength}</span>
                <span className="prog-op" style={{ color: "var(--danger)" }}>✕ invalid</span>
                <span className="prog-val">{puzzle.error.message}</span>
              </div>
            )}
          </div>
          <div className="legend" style={{ padding: "8px 14px", borderTop: "1px solid var(--line)" }}>
            <span><i style={{ background: "var(--target)" }} /> ◆ marks an instruction that produces a target</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div className="panel-title">Register file</div>
          <div className="panel-sub">48 registers</div>
        </div>
        <div className="panel-body">
          {last && (
            <div className="callout" style={{ marginBottom: 12 }}>
              <span className="mono" style={{ fontSize: 12 }}>
                step {step - 1}: {fmt(last.av)} {OP_GLYPH[last.op]} {fmt(last.bv)} = {fmt(last.value)} → r{last.d}
              </span>
            </div>
          )}
          <div className="regbank">
            {regs.map((v, i) => {
              const isStart = i < puzzle.starting.length;
              const isWrite = last?.d === i;
              const isSrc = !!last && (last.i === i || last.j === i);
              return (
                <div
                  key={i}
                  title={v == null ? `r${i}: undefined` : `r${i}: ${fmt(v)}`}
                  className={"reg" + (v == null ? " undefined" : "") + (isStart ? " start" : "") + (isWrite ? " write" : isSrc ? " src" : v != null ? " live" : "")}
                >
                  <span className="ri">r{i}</span>
                  <span className="rv">{v == null ? "–" : fmt(v)}</span>
                </div>
              );
            })}
          </div>
          <div className="legend" style={{ marginTop: 12 }}>
            <span><i style={{ background: "var(--accent)" }} /> starting</span>
            <span><i style={{ background: "var(--target)" }} /> just written</span>
            <span><i style={{ background: "var(--info)" }} /> operand</span>
            <span><i style={{ background: "var(--line-2)" }} /> live</span>
          </div>
        </div>
      </section>
    </div>
  );
}
