# Cairn

A local-first lens for Elf Calculator submissions: drop in a submission CSV and
the puzzle file, and see exactly where every instruction goes.

![Cairn overview](assets/overview.png)

Everything runs in the browser. No account, no upload, no storage, no server.

## What it does

- **Replays every program** against the official rules (48 registers, `+ - * /`,
  positive integers, exact division, legal subtraction, value limit, defined
  sources) and reports the first violation with its step number.
- **Traces each target** back through the instruction graph: build cost, own vs.
  shared instructions, depth, and which other targets it reuses.
- **Draws the build graph** as a hypergraph you can drill into: click any node to
  re-root it, follow the breadcrumb back, focus a path, pan and zoom with a minimap.
- **Shows helper structure**: intermediate values, lifetimes, register pressure
  against the real 48-register capacity, and a register-occupancy timeline.
- **Separates bounds from estimates**: the lower bound is always valid and marked
  `≥`; cone sizes and sharing are diagnostics and never labelled as bounds.
- **Compares two submissions** of any length by their common puzzles, with
  explicit coverage reporting.
- **Exports** the full analysis as JSON and per-target metrics as CSV.


## How it works

`packages/core` is a pure TypeScript engine with bigint arithmetic and no DOM
code: CSV parsing, rule-exact replay, instruction DAG, per-target cones, lower
bounds. `apps/web` is the React shell; the analysis runs in a Web Worker that
keeps the heavy result, and the UI receives a light summary and requests one
puzzle at a time. That split matters: structured-cloning millions of bigints
costs more than computing them.

## Metrics

| Term | Meaning |
| --- | --- |
| Build cost | instructions needed before a target exists |
| Own / Shared | that build split by whether it belongs to a reused target's build |
| Sharing | `1 − Σ own / Σ cost` over a puzzle's targets |
| Reuse edge | one target appearing inside another target's build |
| Lower bound `≥` | a value the optimal score cannot go below |
| Headroom | instructions − lower bound |

Every term is defined in the app's Glossary page.

## Privacy

Files are read with the File API into memory and are gone when the tab closes.
No localStorage, no IndexedDB, no cookies, no telemetry. Fonts and assets are
bundled, so the app makes no network requests after loading. The in-app Privacy
page shows a live outbound-request counter as proof.

## License

MIT
