import FileDrop from "../components/FileDrop";
import { useStore } from "../store";
import { navigate } from "../App";

export default function Land() {
  const { state } = useStore();
  const lostSession = state.status === "idle" && /analysis|compare/.test(window.location.hash);
  return (
    <div className="page land">
      <div className="land-head">
        <div className="eyebrow">cairn · by one person</div>
        <h1 className="land-title">A lens on your Elf Calculator submission.</h1>
        <p className="land-sub">
          Drop in a submission and the puzzle file. Cairn replays every program, traces each target back through the
          instruction graph, and shows you where the instructions actually go.
        </p>
      </div>

      {lostSession && (
        <div className="callout info" style={{ marginBottom: 18 }}>
          <b>Session reset.</b> Cairn keeps your files in memory only, so reloading the page clears them - including when you
          reopen a puzzle or compare link. Load the submission and puzzles again to continue.
        </div>
      )}

      {state.status === "error" ? (
        <div className="callout warn" style={{ marginBottom: 20 }}>
          <b>Could not read those files.</b> {state.error}
        </div>
      ) : null}

      <FileDrop />

      <div className="land-preview">
        <span className="micro">What you get</span>
        {["Overview", "Per-target build graphs", "Reuse matrix", "Program replay", "Helper structure"].map((x) => (
          <span className="pill" key={x}>{x}</span>
        ))}
      </div>

      <div className="land-points">
        <div>
          <div className="point-title">Every instruction accounted for</div>
          <p>Score, per-puzzle cones, own vs shared work, dead instructions.</p>
        </div>
        <div>
          <div className="point-title">Headroom you can defend</div>
          <p>Lower bounds are labelled ≥ and only counted when proven. Diagnostics stay separate.</p>
        </div>
        <div>
          <div className="point-title">Nothing leaves the tab</div>
          <p>No account, no upload, no storage. Close the browser and it is gone.</p>
        </div>
      </div>

      <div className="land-foot">
        <button className="link-btn" onClick={() => navigate("#/glossary")}>Glossary</button>
        <span className="faint">·</span>
        <button className="link-btn" onClick={() => navigate("#/privacy")}>Privacy</button>
        <span className="faint">·</span>
        <span className="faint">open source, MIT</span>
      </div>
    </div>
  );
}
