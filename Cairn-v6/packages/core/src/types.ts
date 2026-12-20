/** Cairn core data model. All values are bigint: 64-bit products overflow Number. */

export type Op = "+" | "-" | "*" | "/";

export interface RawPuzzle {
  id: string;
  starting: bigint[];
  targets: bigint[];
  valueLimit: bigint;
  registers: number;
  family?: string;
  tier?: string;
  lowerBound?: number;
}

export interface Instruction {
  step: number;
  op: Op;
  i: number;
  j: number;
  d: number;
  av: bigint;
  bv: bigint;
  value: bigint;
  /** producing instruction of operand i, -1 when it is a starting register */
  pa: number;
  pb: number;
  isTarget: boolean;
}

export interface TargetAnalysis {
  value: bigint;
  /** step that first produces it; -1 when it is a starting value */
  step: number;
  cone: number[];
  cost: number;
  own: number;
  shared: number;
  depth: number;
  uses: bigint[];
  usedBy: bigint[];
}

export interface OpMix {
  "+": number;
  "-": number;
  "*": number;
  "/": number;
}

export interface PuzzleStats {
  targets: number;
  coneSum: number;
  ownSum: number;
  sharing: number;
  reuseEdges: number;
  reusedTargets: number;
  maxCost: number;
  maxDepth: number;
  /** instructions that feed no target */
  waste: number;
  /** instructions that sit in two or more target cones */
  multiTarget: number;
  /** longest dependency chain in the program */
  depth: number;
  /** max instructions at one depth level */
  width: number;
  opMix: OpMix;
  /** extra instructions spent rebuilding values that already exist */
  recomputed: number;
}

export interface PuzzleAnalysis {
  id: string;
  valid: boolean;
  error?: { step: number; message: string };
  starting: bigint[];
  targets: bigint[];
  valueLimit: bigint;
  programLength: number;
  instructions: Instruction[];
  targetsAnalysis: TargetAnalysis[];
  lb: bigint;
  lbTerms: { targets: bigint; exact?: bigint };
  headroom: number;
  /** held: registers worth keeping (needed later or holding a target) */
  pressure: number[];
  /** needed: registers whose value is read again later */
  pressureNeeded: number[];
  stats: PuzzleStats;
  family?: string;
  tier?: string;
}

export interface AnalysisMeta {
  toolVersion: string;
  formulasVersion: string;
  submissionName: string;
  puzzleSetName: string;
  createdAt: string;
}

export interface GlobalStats {
  puzzles: number;
  valid: number;
  invalid: number;
  totalScore: number;
  potential: bigint;
  headroom: number;
  waste: number;
  targets: number;
  reuseEdges: number;
  sharing: number;
  multiTarget: number;
}

export interface Analysis {
  meta: AnalysisMeta;
  global: GlobalStats;
  puzzles: PuzzleAnalysis[];
}

/** Light, clone-cheap view of an analysis: everything the overview needs. */
export interface PuzzleSummary {
  id: string;
  valid: boolean;
  error?: { step: number; message: string };
  programLength: number;
  targets: number;
  lb: string;
  headroom: number;
  sharing: number;
  reuseEdges: number;
  coneSum: number;
}

export interface Coverage {
  /** puzzles in the puzzle set file */
  puzzleSetSize: number;
  /** rows in the submission */
  submissionRows: number;
  /** rows that matched a puzzle and were analysed */
  analysed: number;
  /** analysed puzzles that failed replay */
  invalid: number;
  /** how many submission ids do not exist in the puzzle set */
  unknownCount: number;
  /** first few of those ids, for the message */
  unknownIds: string[];
  /** puzzle ids the submission never mentions */
  missingIds: number;
}

export interface AnalysisSummary {
  meta: AnalysisMeta;
  global: GlobalStats;
  rows: PuzzleSummary[];
  coverage: Coverage;
}
