import { useRef, useState } from "react";
import { useStore } from "../store";
import { navigate } from "../App";

function Slot({
  label,
  hint,
  file,
  onFile,
  compact,
}: {
  label: string;
  hint: string;
  file?: File;
  onFile: (f: File) => void;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      className={"drop" + (over ? " over" : "") + (file ? " filled" : "") + (compact ? " compact" : "")}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
      onClick={() => input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" style={{ margin: "0 auto 4px" }} aria-hidden>
        <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" stroke="var(--muted)" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <div className="drop-label">{label}</div>
      <div className="drop-hint">{file ? file.name : hint}</div>
      <input ref={input} type="file" accept=".csv,.txt" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </div>
  );
}

export default function FileDrop() {
  const { state, loadFiles, loadText } = useStore();
  const [sub, setSub] = useState<File | undefined>();
  const [puz, setPuz] = useState<File | undefined>();
  const [cmp, setCmp] = useState<File | undefined>();
  const [rows, setRows] = useState<number | null>(null);
  const [demo, setDemo] = useState(false);

  const emptySub = rows !== null && rows <= 0;
  const ready = !!sub && !!puz && !emptySub;
  const loadDemo = async () => {
    setDemo(true);
    try {
      const [s, p] = await Promise.all([
        fetch(new URL("demo/submission.csv", document.baseURI)).then((r) => r.text()),
        fetch(new URL("demo/puzzles.csv", document.baseURI)).then((r) => r.text()),
      ]);
      loadText(s, p, { submission: "demo_submission.csv", puzzles: "demo_puzzles.csv" });
      navigate("#/analysis");
    } finally {
      setDemo(false);
    }
  };

  return (
    <div className="drop-wrap">
      <div className="drop-grid">
        <Slot
          label="submission.csv"
          hint={rows === null ? "drop or click · id,program" : rows > 0 ? `${rows.toLocaleString("en-US")} rows · id,program` : "no rows in this file"}
          file={sub}
          onFile={(f) => {
            setSub(f);
            setRows(null);
            f.text().then((t) => setRows(t.split(/\r?\n/).filter((l) => l.trim()).length - 1));
          }}
        />
        <Slot label="puzzles.csv" hint="drop or click · id,starting_values,targets,…" file={puz} onFile={setPuz} />
      </div>
      <div style={{ marginTop: 10 }}>
        <Slot compact label="compare submission.csv · optional" hint="a second submission to diff against the first" file={cmp} onFile={setCmp} />
      </div>
      <div className="drop-actions">
        <button className={"btn" + (ready ? " primary" : "")} disabled={!ready || state.status === "loading"} onClick={() => { if (ready) { loadFiles(sub!, puz!, cmp); navigate("#/analysis"); } }}>
          {state.status === "loading" ? `analysing ${state.done}/${state.total}…` : "Analyse"}
        </button>
        {emptySub ? (
          <span className="hint" style={{ color: "var(--danger)" }}>the submission has no rows</span>
        ) : (
          !ready && <span className="hint">add both files to analyse</span>
        )}
        <button className={"btn" + (ready ? "" : " primary")} onClick={loadDemo} disabled={demo}>
          {demo ? "loading demo…" : "Try the demo dataset"}
        </button>
        <span className="hint">Files are read in your browser. Nothing is uploaded.</span>
      </div>
    </div>
  );
}
