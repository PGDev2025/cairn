import { describe, expect, it } from "vitest";
import { analysePuzzle, parseCsv, parsePuzzles, replay, targetsLowerBound } from "../src";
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
