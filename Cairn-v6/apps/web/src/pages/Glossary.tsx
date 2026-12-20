const ENTRIES: [string, string][] = [
  ["Score", "Total number of instructions across all programs in the submission."],
  ["Build cost (cone)", "Number of instructions that must run before a target's value exists, i.e. the dependency closure of the instruction that first produces it."],
  ["Own / Shared", "A build's cone split by whether the instruction also belongs to the build of a target it reuses. Own + Shared = Build cost."],
  ["Target-to-target reuse", "1 − Σ own / Σ build cost over a puzzle's targets: how much of the build work comes from reusing another target's build. Helper sharing is not counted."],
  ["Reuse edge", "One target appearing inside another target's build. Edges point from the reused target to the build that uses it."],
  ["Serving 2+ targets", "Instructions that sit inside two or more target cones. The broad reuse measure: it counts sharing through helper values too, not only through targets."],
  ["Instr/target", "Program instructions divided by the number of targets. Comparable across puzzles of different size."],
  ["Depth", "Longest dependency chain inside a build, in instructions."],
  ["Dead instructions", "Instructions that are in no target's dependency cone: they produce nothing the score needs."],
  ["Repeated instructions", "Extra instructions spent rebuilding a value that already exists: a value built three times counts as two."],
  ["Lower bound ≥", "A value the optimal score cannot go below. The always-valid term is |targets − starting values| per puzzle: each new target needs at least one instruction that writes it. It is a floor, not an achievable score. Stronger terms appear only when proven."],
  ["Headroom", "Instructions minus a trivial lower bound. Because the floor is not reachable, this is a rough ceiling on possible improvement, not the real headroom."],
  ["Diagnostic (≈)", "An estimate, not a bound: cone sizes, sharing and depth describe the submitted program. A different program could do better or worse. The UI never labels diagnostics with ≥."],
];

export default function Glossary() {
  return (
    <div className="page" style={{ maxWidth: 860 }}>
      <div className="page-head">
        <div>
          <h1 className="h1">Glossary</h1>
          <p className="sub">Every metric in Cairn, in one place. Bounds are marked ≥, diagnostics are marked ≈.</p>
        </div>
      </div>
      <div className="gloss">
        {ENTRIES.map(([term, def]) => (
          <div className="gloss-row" key={term}>
            <div className="gloss-term">{term}</div>
            <div className="gloss-def">{def}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
