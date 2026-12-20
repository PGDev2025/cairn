import type { Analysis } from "@cairn/core";

export function fmt(v: bigint | number): string {
  return v.toLocaleString("en-US");
}

/** Compact label with 5 significant digits, computed on the digit string so
 *  values above 2^53 never collide or round to the wrong magnitude. */
export function short(v: bigint | number): string {
  const s = v.toString();
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  if (digits.length <= 4) return s;
  const units: [number, string][] = [[18, "E"], [15, "P"], [12, "T"], [9, "B"], [6, "M"], [3, "k"]];
  const [div, suffix] = units.find(([d]) => digits.length > d) ?? [3, "k"];
  const whole = digits.slice(0, digits.length - div);
  const rest = digits.slice(digits.length - div);
  const decimals = Math.max(0, Math.min(3, 5 - whole.length));
  const frac = decimals ? "." + (rest + "000").slice(0, decimals) : "";
  return (neg ? "-" : "") + whole + frac + suffix;
}

export const pct = (x: number): string => `${Math.round(x * 100)}%`;

export const OP_GLYPH: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷" };

export function puzzleNumber(id: string): number {
  const n = Number(id.split("_")[1]);
  return Number.isFinite(n) ? n : 0;
}

export function analysisSummary(a: Analysis) {
  return {
    score: a.global.totalScore,
    puzzles: a.global.puzzles,
    valid: a.global.valid,
    invalid: a.global.invalid,
    headroom: a.global.headroom,
    potential: BigInt(a.global.potential),
    sharing: a.global.sharing,
    waste: a.global.waste,
    reuseEdges: a.global.reuseEdges,
    targets: a.global.targets,
  };
}
