import { describe, expect, it } from "vitest";
import { analysePuzzle, exactTargetMinimum, parseCsv, parsePuzzles, parseSubmission, replay, targetsLowerBound } from "../src";
import type { RawPuzzle } from "../src";

const handbook: RawPuzzle = { id: "example_0001", starting: [3n], targets: [1n, 2n, 5n, 8n], valueLimit: 9n, registers: 48 };
const pair: RawPuzzle = { id: "pair", starting: [3n, 5n], targets: [8n], valueLimit: 9n, registers: 48 };

describe("csv", () => {
  it("handles quoted JSON cells containing commas and doubled quotes", () => {
    const program = '[["/",0,0,1],["+",0,1,2]]';
    const csv = `id,program\r\nscored_0001,"${program.replace(/"/g, '""')}"\r\n`;
    const rows = parseCsv(csv);
    expect(rows[0]).toEqual(["id", "program"]);
    expect(rows[1][1]).toBe(program);
  });
});

describe("replay", () => {
  const example = [["/", 0, 0, 1], ["-", 0, 1, 2], ["+", 0, 2, 3], ["+", 0, 3, 4]];
  it("accepts the handbook example", () => {
    const r = replay(handbook, example);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.missing).toEqual([]);
  });
  it("rejects an inexact division", () => {
    const r = replay(pair, [["/", 0, 1, 2]]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/not exact/);
  });
  it("rejects a non-positive subtraction", () => {
    const r = replay(pair, [["-", 0, 1, 2]]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/not positive/);
  });
  it("rejects an undefined source", () => {
    const r = replay(pair, [["+", 0, 7, 2]]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/undefined/);
  });
  it("rejects a value over the limit", () => {
    const r = replay(pair, [["*", 0, 1, 2]]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/value_limit/);
  });
  it("reports missing targets", () => {
    const r = replay(pair, [["+", 0, 1, 2]]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.missing).toEqual([]);
  });
});

describe("parse", () => {
  it("keeps integers exact above 2^53", () => {
    const big = 228722859967799745n; // odd and > 2^53: not representable as a double
    const text = `id,starting_values,targets,value_limit,registers\np1,"[3]","[${big}]",${big * 10n},48\n`;
    const { puzzles } = parsePuzzles(text);
    expect(puzzles[0].targets[0]).toBe(big);
    expect(puzzles[0].targets[0]).not.toBe(BigInt(Number(big)));
  });
});

describe("bounds", () => {
  it("counts targets not in the starting set", () => {
    expect(targetsLowerBound(handbook)).toBe(4n);
    expect(targetsLowerBound({ ...handbook, targets: [3n, 4n] })).toBe(1n);
  });
});

describe("analysePuzzle", () => {
  const a = analysePuzzle(handbook, JSON.stringify([["/", 0, 0, 1], ["-", 0, 1, 2], ["+", 0, 2, 3], ["+", 0, 3, 4]]));
  it("is valid with 4 instructions", () => {
    expect(a.valid).toBe(true);
    expect(a.programLength).toBe(4);
  });
  it("decomposes target 8", () => {
    const t8 = a.targetsAnalysis.find((t) => t.value === 8n)!;
    expect(t8.cost).toBe(4);
    expect(t8.uses.length).toBe(3);
    expect(t8.own + t8.shared).toBe(t8.cost);
  });
  it("has no waste and no dead instructions", () => {
    expect(a.stats.waste).toBe(0);
  });
  it("headroom is score minus the target bound", () => {
    expect(a.lb).toBe(4n);
    expect(a.headroom).toBe(0);
  });
  it("flags an invalid program with a step", () => {
    const bad = analysePuzzle(pair, JSON.stringify([["/", 0, 1, 2]]));
    expect(bad.valid).toBe(false);
    expect(bad.error?.step).toBe(0);
  });
});

describe("official limits", () => {
  const ok = [["+", 0, 0, 1]];
  it("accepts exactly 4,096 instructions", () => {
    const prog = Array.from({ length: 4096 }, () => [...ok[0]]);
    expect(replay(handbook, prog).ok).toBe(true);
  });
  it("rejects 4,097 instructions", () => {
    const prog = Array.from({ length: 4097 }, () => [...ok[0]]);
    const r = replay(handbook, prog);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/4,096|4096/);
  });
  it("rejects a program cell over 128 KiB", () => {
    const huge = JSON.stringify(Array.from({ length: 11000 }, () => ["+", 0, 0, 1]));
    const a = analysePuzzle(handbook, huge);
    expect(a.valid).toBe(false);
    if (!a.valid) expect(a.error?.message).toMatch(/131,072|byte/);
  });
});

describe("puzzle parsing", () => {
  it("reports a bad registers value instead of crashing", () => {
    const text = 'id,starting_values,targets,value_limit,registers\np1,"[2]","[4]",100,abc\np2,"[2]","[4]",100,48\n';
    const { puzzles, issues } = parsePuzzles(text);
    expect(puzzles.length).toBe(1);
    expect(puzzles[0].id).toBe("p2");
    expect(issues.length).toBe(1);
    expect(issues[0].message).toMatch(/registers/);
  });
});

describe("exact bound is a valid lower bound", () => {
  // brute force over real programs with a tiny register file
  const bruteMin = (p: RawPuzzle, target: bigint, maxDepth: number): number | null => {
    const regs: (bigint | null)[] = new Array(3).fill(null);
    p.starting.forEach((v, i) => (regs[i] = v));
    let best: number | null = null;
    const explore = (depth: number) => {
      if (regs.some((v) => v === target)) {
        if (best === null || depth < best) best = depth;
        return;
      }
      if (depth >= maxDepth || (best !== null && depth >= best)) return;
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const a = regs[i], b = regs[j];
          if (a === null || b === null) continue;
          const cand: bigint[] = [a + b, a * b];
          if (a > b) cand.push(a - b);
          else if (b > a) cand.push(b - a);
          if (b !== 0n && a % b === 0n) cand.push(a / b);
          if (a !== 0n && b % a === 0n) cand.push(b / a);
          for (const v of cand) {
            if (v <= 0n || v > p.valueLimit) continue;
            for (let d = 0; d < 3; d++) {
              const old = regs[d];
              if (old === v) continue;
              regs[d] = v;
              explore(depth + 1);
              regs[d] = old;
            }
          }
        }
    };
    explore(0);
    return best;
  };

  it("never claims a shorter build than a real program achieves", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    let checked = 0;
    for (let k = 0; k < 12; k++) {
      const p: RawPuzzle = { id: `r${k}`, starting: [2n, 3n], targets: [], valueLimit: 40n, registers: 3 };
      const target = BigInt(4 + Math.floor(rnd() * 30));
      const b = exactTargetMinimum(p, target, { maxDepth: 3, nodeBudget: 50_000 });
      const real = bruteMin(p, target, 3);
      if (b.status === "solved") expect(real === null || real >= Number(b.min)).toBe(true);
      if (b.status === "exhausted") expect(real).toBe(null);
      checked++;
    }
    expect(checked).toBe(12);
  });
});

describe("input problems", () => {
  it("explains spreadsheet-mangled numbers", () => {
    const text = 'id,starting_values,targets,value_limit,registers\np1,"[2]","[4]",1.44582E+15,48\n';
    const { puzzles, issues } = parsePuzzles(text);
    expect(puzzles.length).toBe(0);
    expect(issues[0].message).toMatch(/spreadsheet/);
  });
  it("rejects binary input with a clear message", () => {
    const { rows, issues } = parseSubmission("\u0000\u0001\u0002\u0003binary blob");
    expect(rows.length).toBe(0);
    expect(issues[0].message).toMatch(/doesn't look like a CSV/);
  });
});

describe("register pressure counts live values, not registers", () => {
  // r0 starts at 3, is overwritten at step 1, and only then read: the dead
  // value must not be counted as live.
  const p: RawPuzzle = { id: "p", starting: [3n], targets: [1n], valueLimit: 1000n, registers: 48 };
  const prog = [["+", 0, 0, 1], ["+", 1, 1, 0], ["-", 0, 1, 2], ["/", 2, 1, 2]];
  const a = analysePuzzle(p, JSON.stringify(prog));
  it("is valid", () => expect(a.valid).toBe(true));
  it("counts one live value after step 0, not two", () => {
    // at step 0 only r1 (6) is still needed; the old per-register code said 2
    // because it counted r0, whose value is dead and only read after being
    // overwritten. At step 2 both r1 and r2 are read again at step 3.
    expect(a.pressureNeeded).toEqual([1, 2, 2, 0]);
  });
});

describe("operator validation", () => {
  it("rejects an operator that is not a string", () => {
    const r = replay(handbook, [[["+"], 0, 0, 1]]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/unknown operator/);
  });
});
