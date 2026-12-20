import type { RawPuzzle } from "./types";

/**
 * Always-valid lower bounds (SPEC §6).
 *
 * LB_targets = |targets \ starting_values|: a target absent from the starting
 * registers can only become covered by an instruction that writes it, and one
 * instruction writes exactly one register.
 */
export function targetsLowerBound(p: RawPuzzle): bigint {
  const s = new Set(p.starting.map(String));
  return BigInt(p.targets.filter((t) => !s.has(String(t))).length);
}

export type ExactStatus = "solved" | "exhausted" | "budget";

export interface ExactBound {
  /**
   * solved   = no shorter relaxed program exists and `min` produces the target
   * exhausted = no relaxed program up to maxDepth
   * budget   = the node budget ran out, nothing can be claimed
   */
  status: ExactStatus;
  min?: bigint;
  explored: number;
}

/**
 * Lower bound on the instructions needed to produce `target` from the starting
 * values, by breadth-first search over *sets* of produced values.
 *
 * The search ignores the 48-register limit, so it is a relaxation of the real
 * puzzle: every real program is also a valid relaxed program. Therefore
 * "no relaxed program is shorter than d" proves "no real program is shorter
 * than d", which is exactly what a lower bound needs. The converse does not
 * hold: `min` is the relaxed minimum and may not be schedulable in 48 registers.
 */
export function exactTargetMinimum(
  p: RawPuzzle,
  target: bigint,
  opts: { maxDepth?: number; nodeBudget?: number } = {}
): ExactBound {
  const maxDepth = opts.maxDepth ?? 5;
  let budget = opts.nodeBudget ?? 200_000;
  let explored = 0;
  const limit = p.valueLimit;
  const start = [...new Set(p.starting.map(String))].map(BigInt);
  if (start.some((v) => v === target)) return { status: "solved", min: 0n, explored: 0 };

  const key = (vals: bigint[]) => vals.map(String).sort().join(",");

  const gen = (vals: bigint[]): bigint[] => {
    const out: bigint[] = [];
    const seen = new Set<string>(vals.map(String));
    for (let x = 0; x < vals.length; x++)
      for (let y = x; y < vals.length; y++) {
        const a = vals[x], b = vals[y];
        const cand = [
          a + b, a * b,
          a > b ? a - b : b - a,
          b !== 0n && a % b === 0n ? a / b : 0n,
          a !== 0n && b % a === 0n ? b / a : 0n,
        ];
        for (const c of cand) {
          if (c <= 0n || c > limit) continue;
          const k = String(c);
          if (!seen.has(k)) { seen.add(k); out.push(c); }
        }
      }
    return out;
  };

  const seen = new Set<string>([key(start)]);
  let frontier: bigint[][] = [start];
  for (let depth = 1; depth <= maxDepth; depth++) {
    const next: bigint[][] = [];
    for (const vals of frontier) {
      for (const v of gen(vals)) {
        explored++;
        if (budget-- <= 0) return { status: "budget", explored };
        // every shallower level was exhausted, so this depth is minimal
        if (v === target) return { status: "solved", min: BigInt(depth), explored };
        if (depth === maxDepth) continue;
        const set = [...vals, v];
        const k = key(set);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(set);
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return { status: "exhausted", explored };
}
