import { FORMULAS_VERSION, TOOL_VERSION, analysePuzzle, makeAnalysis, parsePuzzles, parseSubmission, summarise } from "@cairn/core";
import type { Analysis, PuzzleAnalysis } from "@cairn/core";

const post = (msg: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(msg);

type Req =
  | { kind: "analyse"; submissionText: string; puzzlesText: string; names: { submission: string; puzzles: string } }
  | { kind: "puzzle"; id: string }
  | { kind: "export" }
  | { kind: "clear" };

let analysis: Analysis | null = null;
const cache = new Map<string, PuzzleAnalysis>();

(self as unknown as { onmessage: ((e: MessageEvent<Req>) => void) | null }).onmessage = (e) => {
  const msg = e.data;
  try {
    if (msg.kind === "analyse") {
      const { submissionText, puzzlesText, names } = msg;
      const sub = parseSubmission(submissionText);
      const puz = parsePuzzles(puzzlesText);
      const byId = new Map(puz.puzzles.map((p) => [p.id, p]));
      const issues = [
        ...sub.issues.map((i) => `submission line ${i.line}: ${i.message}`),
        ...puz.issues.map((i) => `puzzles line ${i.line}: ${i.message}`),
      ];
      const out: PuzzleAnalysis[] = [];
      const unknownIds: string[] = [];
      const total = sub.rows.length;
      const seenIds = new Set<string>();
      sub.rows.forEach((row, k) => {
        if (seenIds.has(row.id)) {
          issues.push(`${row.id}: duplicate id in the submission, later row ignored`);
          return;
        }
        seenIds.add(row.id);
        const p = byId.get(row.id);
        if (!p) {
          unknownIds.push(row.id);
        } else {
          const a = analysePuzzle(p, row.program);
          out.push(a);
          cache.set(a.id, a);
        }
        if (k % 20 === 0) post({ type: "progress", done: k, total });
      });
      post({ type: "progress", done: total, total });
      if (unknownIds.length)
        issues.push(
          `${unknownIds.length} submission row${unknownIds.length === 1 ? " has" : "s have"} no matching puzzle in the puzzles file` +
            ` (${unknownIds.slice(0, 3).join(", ")}${unknownIds.length > 3 ? ", …" : ""})`
        );
      const submittedIds = new Set(sub.rows.map((r) => r.id));
      const coverage = {
        puzzleSetSize: puz.puzzles.length,
        submissionRows: sub.rows.length,
        analysed: out.length,
        invalid: out.filter((p) => !p.valid).length,
        unknownCount: unknownIds.length,
        unknownIds: unknownIds.slice(0, 10),
        missingIds: puz.puzzles.filter((p) => !submittedIds.has(p.id)).length,
      };
      analysis = makeAnalysis(out, {
        toolVersion: TOOL_VERSION,
        formulasVersion: FORMULAS_VERSION,
        submissionName: names.submission,
        puzzleSetName: names.puzzles,
        createdAt: new Date().toISOString(),
      });
      post({ type: "summary", summary: summarise(analysis, coverage), issues });
    } else if (msg.kind === "puzzle") {
      const p = cache.get(msg.id);
      if (p) post({ type: "puzzle", id: msg.id, puzzle: p });
    } else if (msg.kind === "export") {
      if (analysis) {
        const report = {
          meta: analysis.meta,
          global: analysis.global,
          puzzles: analysis.puzzles.map((p) => ({
            id: p.id,
            valid: p.valid,
            error: p.error,
            programLength: p.programLength,
            lb: p.lb.toString(),
            headroom: p.headroom,
            stats: p.stats,
            targets: p.targetsAnalysis.map((t) => ({
              value: t.value.toString(), step: t.step, cost: t.cost, own: t.own,
              shared: t.shared, depth: t.depth,
              uses: t.uses.map(String), usedBy: t.usedBy.map(String),
            })),
          })),
        };
        const json = JSON.stringify(report, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
        post({ type: "export", json, name: analysis.meta.submissionName });
      }
    } else if (msg.kind === "clear") {
      analysis = null;
      cache.clear();
    }
  } catch (err) {
    post({ type: "error", message: (err as Error).message });
  }
};
