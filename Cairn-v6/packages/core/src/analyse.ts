import { replay } from "./replay";
import { exactTargetMinimum, targetsLowerBound } from "./bounds";
import type {
  Analysis, AnalysisSummary, GlobalStats, Instruction, OpMix, PuzzleAnalysis, RawPuzzle, TargetAnalysis,
} from "./types";

export const TOOL_VERSION = "0.1.0";
export const FORMULAS_VERSION = "0.1";

export interface AnalyseOptions {
  exact?: boolean;
  exactNodeBudget?: number;
}

const emptyMix = (): OpMix => ({ "+": 0, "-": 0, "*": 0, "/": 0 });

function invalid(p: RawPuzzle, step: number, message: string, instructions: Instruction[] = []): PuzzleAnalysis {
  const lb = targetsLowerBound(p);
  return {
    id: p.id, valid: false, error: { step, message },
    starting: p.starting, targets: p.targets, valueLimit: p.valueLimit,
    programLength: instructions.length, instructions, targetsAnalysis: [],
    lb, lbTerms: { targets: lb }, headroom: 0, pressure: [], pressureNeeded: [],
    stats: {
      targets: p.targets.length, coneSum: 0, ownSum: 0, sharing: 0, reuseEdges: 0,
      reusedTargets: 0, maxCost: 0, maxDepth: 0, waste: 0, multiTarget: 0,
      depth: 0, width: 0, opMix: emptyMix(), recomputed: 0,
    },
    family: p.family, tier: p.tier,
  };
}

export function analysePuzzle(p: RawPuzzle, programText: string, opts: AnalyseOptions = {}): PuzzleAnalysis {
  const bytes = new TextEncoder().encode(programText).length;
  if (bytes > 131072) return invalid(p, -1, `cell is ${bytes} bytes, over the 131,072-byte limit`);
  let program: unknown;
  try {
    program = JSON.parse(programText);
  } catch (e) {
    return invalid(p, -1, `program is not valid JSON: ${(e as Error).message}`);
  }
  const res = replay(p, program);
  if (!res.ok) return invalid(p, res.step, res.message, res.instructions);
  if (res.missing.length)
    return invalid(p, res.instructions.length, `target ${res.missing[0]} was never produced`, res.instructions);

  const instructions = res.instructions;
  const n = instructions.length;

  // ---- dependency cones (parents always precede their children)
  const coneMemo = new Map<number, number[]>();
  const cone = (step: number): number[] => {
    if (step < 0) return [];
    const hit = coneMemo.get(step);
    if (hit) return hit;
    const seen = new Set<number>();
    const stack = [step];
    while (stack.length) {
      const s = stack.pop()!;
      if (seen.has(s)) continue;
      seen.add(s);
      const ins = instructions[s];
      if (ins.pa >= 0) stack.push(ins.pa);
      if (ins.pb >= 0) stack.push(ins.pb);
    }
    const out = [...seen];
    coneMemo.set(step, out);
    return out;
  };

  // ---- node depth + width
  const nodeDepth = new Array<number>(n).fill(0);
  const widthAt = new Map<number, number>();
  let programDepth = 0;
  for (let k = 0; k < n; k++) {
    const ins = instructions[k];
    const d = 1 + Math.max(ins.pa >= 0 ? nodeDepth[ins.pa] : 0, ins.pb >= 0 ? nodeDepth[ins.pb] : 0);
    nodeDepth[k] = d;
    programDepth = Math.max(programDepth, d);
    widthAt.set(d, (widthAt.get(d) ?? 0) + 1);
  }
  const width = Math.max(...widthAt.values(), 0);

  // ---- per target analysis
  const firstProduced = new Map<string, number>();
  p.starting.forEach((v) => firstProduced.set(String(v), -1));
  instructions.forEach((ins) => {
    if (!firstProduced.has(String(ins.value))) firstProduced.set(String(ins.value), ins.step);
  });
  const targetStrings = new Set(p.targets.map(String));

  const targetsAnalysis: TargetAnalysis[] = p.targets.map((t) => {
    const step = firstProduced.get(String(t)) ?? -2;
    const c = step >= 0 ? cone(step) : [];
    const uses = [...new Set(c.map((s) => instructions[s].value).filter((v) => targetStrings.has(String(v)) && v !== t))];
    const sharedSet = new Set<number>();
    for (const u of uses) {
      const us = firstProduced.get(String(u)) ?? -1;
      if (us >= 0) for (const s of cone(us)) sharedSet.add(s);
    }
    return {
      value: t, step, cone: c,
      cost: c.length,
      own: c.length - sharedSet.size,
      shared: sharedSet.size,
      depth: step >= 0 ? nodeDepth[step] : 0,
      uses,
      usedBy: [],
    };
  });
  const byValue = new Map(targetsAnalysis.map((t) => [String(t.value), t]));
  for (const t of targetsAnalysis)
    for (const u of t.uses) byValue.get(String(u))?.usedBy.push(t.value);

  // ---- pressure
  //  Live VALUES, not registers: a register can hold a dead value, be
  //  overwritten and only then be read again, so the last read is tracked per
  //  produced instruction (and per starting register), never per register.
  //  held   = needed values plus registers kept because they hold a target
  //  needed = values that are read again later
  const lastUseStep = new Array<number>(n).fill(-1);
  const lastUseSeed = new Array<number>(p.registers).fill(-1);
  for (const ins of instructions)
    for (const [r, prod] of [[ins.i, ins.pa], [ins.j, ins.pb]] as const) {
      if (prod >= 0) lastUseStep[prod] = Math.max(lastUseStep[prod], ins.step);
      else lastUseSeed[r] = Math.max(lastUseSeed[r], ins.step);
    }
  const regs: (bigint | null)[] = new Array(p.registers).fill(null);
  const holder: number[] = new Array(p.registers).fill(-2); // -2 undefined, -1 seed, >=0 producing step
  p.starting.forEach((v, i) => { regs[i] = v; holder[i] = -1; });
  const pressure: number[] = [];
  const pressureNeeded: number[] = [];
  const targetSet = new Set(p.targets.map(String));
  for (let k = 0; k < n; k++) {
    const ins = instructions[k];
    regs[ins.d] = ins.value;
    holder[ins.d] = k;
    let held = 0, needed = 0;
    for (let r = 0; r < p.registers; r++) {
      const h = holder[r];
      if (h === -2) continue;
      const future = (h === -1 ? lastUseSeed[r] : lastUseStep[h]) > k;
      if (future) needed++;
      if (future || targetSet.has(String(regs[r]))) held++;
    }
    pressure.push(held);
    pressureNeeded.push(needed);
  }

  // ---- aggregates
  const union = new Set<number>();
  for (const t of targetsAnalysis) for (const s of t.cone) union.add(s);
  const opMix = emptyMix();
  instructions.forEach((i) => opMix[i.op]++);
  const valueCount = new Map<string, number>();
  instructions.forEach((i) => valueCount.set(String(i.value), (valueCount.get(String(i.value)) ?? 0) + 1));
  // extra instructions spent rebuilding values that already exist
  const recomputed = [...valueCount.values()].reduce((s, c) => s + Math.max(0, c - 1), 0);

  const targetHits = new Array<number>(n).fill(0);
  for (const t of targetsAnalysis) for (const s of t.cone) targetHits[s]++;
  const multiTarget = targetHits.filter((c) => c >= 2).length;

  const coneSum = targetsAnalysis.reduce((s, t) => s + t.cost, 0);
  const ownSum = targetsAnalysis.reduce((s, t) => s + t.own, 0);

  // ---- lower bound: only proven terms
  const lbTerms: { targets: bigint; exact?: bigint } = { targets: targetsLowerBound(p) };
  if (opts.exact) {
    let best = 0n;
    for (const t of p.targets) {
      const bound = exactTargetMinimum(p, t, { nodeBudget: opts.exactNodeBudget });
      if (bound.status === "solved" && bound.min !== undefined && bound.min > best) best = bound.min;
    }
    if (best > 0n) lbTerms.exact = best;
  }
  const lb = [lbTerms.targets, lbTerms.exact ?? 0n].reduce((a, b) => (b > a ? b : a), 0n);

  return {
    id: p.id, valid: true,
    starting: p.starting, targets: p.targets, valueLimit: p.valueLimit,
    programLength: n, instructions, targetsAnalysis,
    lb, lbTerms, headroom: n - Number(lb), pressure, pressureNeeded,
    stats: {
      targets: p.targets.length, coneSum, ownSum,
      sharing: coneSum ? 1 - ownSum / coneSum : 0,
      reuseEdges: targetsAnalysis.reduce((s, t) => s + t.uses.length, 0),
      reusedTargets: targetsAnalysis.filter((t) => t.uses.length).length,
      maxCost: Math.max(...targetsAnalysis.map((t) => t.cost), 0),
      maxDepth: Math.max(...targetsAnalysis.map((t) => t.depth), 0),
      waste: n - union.size,
      multiTarget,
      depth: programDepth, width, opMix, recomputed,
    },
    family: p.family, tier: p.tier,
  };
}

export function globalStats(puzzles: PuzzleAnalysis[]): GlobalStats {
  const valid = puzzles.filter((p) => p.valid);
  const totalScore = valid.reduce((s, p) => s + p.programLength, 0);
  const potential = valid.reduce((s, p) => s + p.lb, 0n);
  const targets = valid.reduce((s, p) => s + p.stats.targets, 0);
  const reuseEdges = valid.reduce((s, p) => s + p.stats.reuseEdges, 0);
  const coneSum = valid.reduce((s, p) => s + p.stats.coneSum, 0);
  const ownSum = valid.reduce((s, p) => s + p.stats.ownSum, 0);
  return {
    puzzles: puzzles.length, valid: valid.length, invalid: puzzles.length - valid.length,
    totalScore, potential,
    headroom: totalScore - Number(potential),
    waste: valid.reduce((s, p) => s + p.stats.waste, 0),
    targets, reuseEdges,
    sharing: coneSum ? 1 - ownSum / coneSum : 0,
    multiTarget: valid.reduce((s, p) => s + p.stats.multiTarget, 0),
  };
}

export function makeAnalysis(puzzles: PuzzleAnalysis[], meta: Analysis["meta"]): Analysis {
  return { meta, global: globalStats(puzzles), puzzles };
}

/** Clone-cheap summary: the UI gets this, the worker keeps the heavy analysis. */
export function summarise(a: Analysis, coverage: AnalysisSummary["coverage"]): AnalysisSummary {
  return {
    meta: a.meta,
    global: a.global,
    coverage,
    rows: a.puzzles.map((p) => ({
      id: p.id,
      valid: p.valid,
      error: p.error,
      programLength: p.programLength,
      targets: p.stats.targets,
      lb: p.lb.toString(),
      headroom: p.headroom,
      sharing: p.stats.sharing,
      reuseEdges: p.stats.reuseEdges,
      coneSum: p.stats.coneSum,
    })),
  };
}

/** JSON-safe export: bigints become decimal strings. */
export function toExportObject(a: Analysis): unknown {
  return JSON.parse(JSON.stringify(a, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}
