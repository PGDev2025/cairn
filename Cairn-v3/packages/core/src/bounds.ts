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
  /** solved = a program of `min` exists and every shorter depth was exhausted;
   *  exhausted = no program up to maxDepth; budget = nothing can be claimed. */
  status: ExactStatus;
  min?: bigint;
  explored: number;
}

/**
 * Opt-in exact minimum for one target by iterative deepening over sets of
 * produced values, with a visited-set memo. Only "solved" carries a bound.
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

  const visited = new Set<string>();
  const key = (vals: bigint[]) => [...vals.map(String)].sort().join(",");

  for (let depth = 1; depth <= maxDepth; depth++) {
    let frontier: bigint[][] = [start];
    const seenHere = new Set<string>([key(start)]);
    for (let d = 0; d < depth; d++) {
      const next: bigint[][] = [];
      for (const vals of frontier) {
        for (const v of gen(vals)) {
          explored++;
          if (budget-- <= 0) return { status: "budget", explored };
          if (v === target) return { status: "solved", min: BigInt(depth), explored };
          const set = [...vals, v];
          const k = key(set);
          if (seenHere.has(k) || visited.has(k)) continue;
          seenHere.add(k);
          next.push(set);
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    for (const k of seenHere) visited.add(k);
  }
  return { status: "exhausted", explored };
}
