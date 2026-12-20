import { toTable } from "./csv";
import type { RawPuzzle } from "./types";

export interface ParseIssue {
  line: number;
  id?: string;
  message: string;
}

export interface ParsedSubmission {
  rows: { id: string; program: string }[];
  issues: ParseIssue[];
}

const toBig = (s: string): bigint => BigInt(s.trim());

function parseRegisters(s?: string): number {
  if (!s || !s.trim()) return 48;
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 1024) throw new Error(`registers must be a positive integer, got "${s}"`);
  return n;
}
/** Integers are extracted as text: JSON.parse would round values above 2^53. */
const jsonArray = (s: string): bigint[] => (s.match(/-?\d+/g) ?? []).map((d) => BigInt(d));

export function parseSubmission(text: string): ParsedSubmission {
  const { header, rows } = toTable(text);
  const issues: ParseIssue[] = [];
  if (!header.includes("id") || !header.includes("program")) {
    return { rows: [], issues: [{ line: 1, message: "submission needs columns id,program" }] };
  }
  const out: { id: string; program: string }[] = [];
  rows.forEach((r, k) => {
    if (!r.id) {
      issues.push({ line: k + 2, message: "missing id" });
      return;
    }
    out.push({ id: r.id.trim(), program: r.program ?? "" });
  });
  return { rows: out, issues };
}

export function parsePuzzles(text: string): { puzzles: RawPuzzle[]; issues: ParseIssue[] } {
  const { header, rows } = toTable(text);
  const issues: ParseIssue[] = [];
  const need = ["id", "starting_values", "targets", "value_limit"];
  const missing = need.filter((c) => !header.includes(c));
  if (missing.length) {
    return { puzzles: [], issues: [{ line: 1, message: `puzzles file missing columns: ${missing.join(", ")}` }] };
  }
  const puzzles: RawPuzzle[] = [];
  rows.forEach((r, k) => {
    try {
      puzzles.push({
        id: r.id.trim(),
        starting: jsonArray(r.starting_values),
        targets: jsonArray(r.targets),
        valueLimit: toBig(r.value_limit),
        registers: parseRegisters(r.registers),
        family: r.family || undefined,
        tier: r.design_tier || undefined,
        lowerBound: r.lower_bound ? Number(r.lower_bound) : undefined,
      });
    } catch (e) {
      issues.push({ line: k + 2, id: r.id, message: `bad row: ${(e as Error).message}` });
    }
  });
  return { puzzles, issues };
}
