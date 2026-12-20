import type { Instruction, Op, RawPuzzle } from "./types";

export type ReplayResult =
  | { ok: true; instructions: Instruction[]; missing: bigint[] }
  | { ok: false; step: number; message: string; instructions: Instruction[] };

const OPS = new Set(["+", "-", "*", "/"]);

/** Official per-program limits. */
export const MAX_INSTRUCTIONS = 4096;

/** Rule-exact simulator. Returns the first violation with its step, keeping
 *  the instructions that ran before it so the UI can show where it broke. */
export function replay(p: RawPuzzle, program: unknown): ReplayResult {
  const regs: (bigint | null)[] = new Array(p.registers).fill(null);
  const origin: number[] = new Array(p.registers).fill(-1);
  p.starting.forEach((v, i) => {
    regs[i] = v;
  });
  const targetSet = new Set(p.targets.map(String));
  const seen = new Set<string>(p.starting.map(String));
  const instructions: Instruction[] = [];

  if (!Array.isArray(program)) return { ok: false, step: -1, message: "program is not a JSON array", instructions };
  if (program.length > MAX_INSTRUCTIONS)
    return { ok: false, step: MAX_INSTRUCTIONS, message: `${program.length} instructions exceeds the ${MAX_INSTRUCTIONS}-instruction limit`, instructions };
  if (p.starting.length > p.registers)
    return { ok: false, step: -1, message: `${p.starting.length} starting values do not fit in ${p.registers} registers`, instructions };

  for (let step = 0; step < program.length; step++) {
    const ins = program[step];
    if (!Array.isArray(ins) || ins.length !== 4)
      return { ok: false, step, message: `malformed instruction ${JSON.stringify(ins)}`, instructions };
    const [rawOp, i, j, d] = ins as [unknown, unknown, unknown, unknown];
    const op = String(rawOp) as Op;
    if (!OPS.has(op)) return { ok: false, step, message: `unknown operator ${JSON.stringify(rawOp)}`, instructions };
    for (const r of [i, j, d]) {
      if (!Number.isInteger(r) || (r as number) < 0 || (r as number) >= p.registers)
        return { ok: false, step, message: `register ${String(r)} out of range 0..${p.registers - 1}`, instructions };
    }
    const a = regs[i as number];
    const b = regs[j as number];
    if (a === null) return { ok: false, step, message: `source register r${i} is undefined`, instructions };
    if (b === null) return { ok: false, step, message: `source register r${j} is undefined`, instructions };
    let v: bigint;
    switch (op) {
      case "+":
        v = a + b;
        break;
      case "*":
        v = a * b;
        break;
      case "-":
        if (a <= b) return { ok: false, step, message: `subtraction ${a} - ${b} is not positive`, instructions };
        v = a - b;
        break;
      default:
        if (b === 0n) return { ok: false, step, message: `division by zero`, instructions };
        if (a % b !== 0n) return { ok: false, step, message: `division ${a} / ${b} is not exact`, instructions };
        v = a / b;
    }
    if (v <= 0n) return { ok: false, step, message: `result ${v} is not positive`, instructions };
    if (v > p.valueLimit) return { ok: false, step, message: `result ${v} exceeds value_limit ${p.valueLimit}`, instructions };
    instructions.push({
      step, op, i: i as number, j: j as number, d: d as number,
      av: a, bv: b, value: v,
      pa: origin[i as number], pb: origin[j as number],
      isTarget: targetSet.has(String(v)),
    });
    regs[d as number] = v;
    origin[d as number] = step;
    seen.add(String(v));
  }
  const missing = p.targets.filter((t) => !seen.has(String(t)));
  return { ok: true, instructions, missing };
}
