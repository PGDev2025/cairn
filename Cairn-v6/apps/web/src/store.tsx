import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { AnalysisSummary, PuzzleAnalysis } from "@cairn/core";

type Status = "idle" | "loading" | "ready" | "error";

export interface StoreState {
  status: Status;
  done: number;
  total: number;
  summary?: AnalysisSummary;
  compare?: AnalysisSummary;
  compareName?: string;
  error?: string;
  issues: string[];
  notice?: string;
  submissionName?: string;
  puzzlesName?: string;
}

interface Names {
  submission: string;
  puzzles: string;
}

interface Store {
  state: StoreState;
  puzzles: Record<string, PuzzleAnalysis>;
  comparePuzzles: Record<string, PuzzleAnalysis>;
  loadText: (sub: string, puz: string, names: Names, compareSub?: string, compareName?: string) => void;
  loadFiles: (sub: File, puz: File, compareSub?: File) => void;
  requestPuzzle: (id: string) => void;
  requestComparePuzzle: (id: string) => void;
  exportAnalysis: () => void;
  clear: () => void;
}

const initial: StoreState = { status: "idle", done: 0, total: 0, issues: [] };

const Ctx = createContext<Store | null>(null);

function download(name: string, json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StoreState>(initial);
  const [puzzles, setPuzzles] = useState<Record<string, PuzzleAnalysis>>({});
  const [comparePuzzles, setComparePuzzles] = useState<Record<string, PuzzleAnalysis>>({});
  const worker = useRef<Worker | null>(null);
  const compareWorker = useRef<Worker | null>(null);
  const pendingCompare = useRef<{ submissionText: string; puzzlesText: string; names: Names } | null>(null);

  const spawn = useCallback(
    (kind: "main" | "compare", onMainSummary?: () => void) => {
      const w = new Worker(new URL("./worker/analysis.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent) => {
        const msg = e.data;
        if (msg.type === "progress") {
          if (kind === "main") setState((s) => ({ ...s, done: msg.done, total: msg.total }));
        } else if (msg.type === "summary") {
          if (kind === "main") {
            setState((s) => ({ ...s, status: "ready", summary: msg.summary, issues: msg.issues }));
            onMainSummary?.();
          } else setState((s) => ({ ...s, compare: msg.summary }));
        } else if (msg.type === "puzzle") {
          if (kind === "main") setPuzzles((m) => ({ ...m, [msg.id]: msg.puzzle }));
          else setComparePuzzles((m) => ({ ...m, [msg.id]: msg.puzzle }));
        } else if (msg.type === "export") {
          const base = String(msg.name ?? "analysis").replace(/\.[a-z]+$/i, "");
          download(`cairn_${base}.json`, msg.json);
          setState((s) => ({ ...s, notice: `Exported cairn_${base}.json · ${(msg.json.length / 1048576).toFixed(1)} MB` }));
          setTimeout(() => setState((s) => ({ ...s, notice: undefined })), 4000);
        } else if (msg.type === "error") {
          setState((s) => ({ ...s, status: "error", error: msg.message }));
        }
      };
      w.onerror = (e) => setState((s) => ({ ...s, status: "error", error: e.message || "worker failed" }));
      return w;
    },
    []
  );

  const loadText = useCallback(
    (sub: string, puz: string, names: Names, compareSub?: string, compareName?: string) => {
      worker.current?.terminate();
      compareWorker.current?.terminate();
      setPuzzles({});
      setComparePuzzles({});
      pendingCompare.current = compareSub
        ? { submissionText: compareSub, puzzlesText: puz, names: { submission: compareName ?? "compare_submission.csv", puzzles: names.puzzles } }
        : null;
      const w = spawn("main", () => {
        const pc = pendingCompare.current;
        if (!pc) return;
        pendingCompare.current = null;
        const w2 = spawn("compare");
        compareWorker.current = w2;
        w2.postMessage({ kind: "analyse", ...pc });
      });
      worker.current = w;
      setState({
        status: "loading", done: 0, total: 0, issues: [],
        submissionName: names.submission, puzzlesName: names.puzzles,
        compareName: compareSub ? compareName ?? "compare_submission.csv" : undefined,
      });
      w.postMessage({ kind: "analyse", submissionText: sub, puzzlesText: puz, names });
    },
    [spawn]
  );

  const loadFiles = useCallback(
    (sub: File, puz: File, compareSub?: File) => {
      Promise.all([sub.text(), puz.text(), compareSub ? compareSub.text() : Promise.resolve(undefined)]).then(([s, p, c]) =>
        loadText(s, p, { submission: sub.name, puzzles: puz.name }, c, compareSub?.name)
      );
    },
    [loadText]
  );

  const requestPuzzle = useCallback(
    (id: string) => {
      if (puzzles[id]) return;
      worker.current?.postMessage({ kind: "puzzle", id });
    },
    [puzzles]
  );

  const requestComparePuzzle = useCallback(
    (id: string) => {
      if (comparePuzzles[id]) return;
      compareWorker.current?.postMessage({ kind: "puzzle", id });
    },
    [comparePuzzles]
  );

  const exportAnalysis = useCallback(() => {
    worker.current?.postMessage({ kind: "export" });
  }, []);

  const clear = useCallback(() => {
    worker.current?.terminate();
    compareWorker.current?.terminate();
    worker.current = null;
    compareWorker.current = null;
    setPuzzles({});
    setComparePuzzles({});
    setState(initial);
  }, []);

  return (
    <Ctx.Provider value={{ state, puzzles, comparePuzzles, loadText, loadFiles, requestPuzzle, requestComparePuzzle, exportAnalysis, clear }}>
      {children}
    </Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside provider");
  return s;
}

/** Lazily fetches one puzzle's heavy analysis from the worker. */
export function usePuzzle(id: string | undefined): PuzzleAnalysis | undefined {
  const { puzzles, requestPuzzle, state } = useStore();
  const known = !!id && !!state.summary?.rows.some((r) => r.id === id);
  useEffect(() => {
    if (id && known && !puzzles[id] && state.status === "ready") requestPuzzle(id);
  }, [id, known, puzzles, requestPuzzle, state.status]);
  return id ? puzzles[id] : undefined;
}

export function useComparePuzzle(id: string | undefined): PuzzleAnalysis | undefined {
  const { comparePuzzles, requestComparePuzzle, state } = useStore();
  const known = !!id && !!state.compare?.rows.some((r) => r.id === id);
  useEffect(() => {
    if (id && known && !comparePuzzles[id] && state.compare) requestComparePuzzle(id);
  }, [id, known, comparePuzzles, requestComparePuzzle, state.compare]);
  return id ? comparePuzzles[id] : undefined;
}
