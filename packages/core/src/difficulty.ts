/** 题目难度：1（入门）～ 5（挑战） */
export type ProblemDifficulty = 1 | 2 | 3 | 4 | 5

/** Symbol / 汉字 / 字母格：`sym` 相同则填入数字必须相同；`fixed` 为已知数字。 */
export type VerticalPuzzleSymbolCell = {
  sym: string
  label?: string
  fixed?: number
}

/** Fixed digit; `null` = blank方格; `'spacer'` = 列对齐占位（不可填、不参与组成数值）。 */
export type VerticalPuzzleCell = number | null | 'spacer' | VerticalPuzzleSymbolCell

export interface VerticalPuzzleBlock {
  op: '+' | '-'
  operands: VerticalPuzzleCell[][]
  result: VerticalPuzzleCell[]
}

/** Structured竖式数字谜 — rendered interactively in the answer area. */
export interface VerticalDigitPuzzleSpec {
  op: '+' | '-' | '×' | '÷'
  /** Written multiplication/division uses operands as the displayed work rows, then result.
   * For division row 0 is the quotient and row 1 is divisor, spacer, dividend. */
  dividendDigits?: number
  /** Operand rows above the divider (one row for subtraction minuend, etc.). */
  operands: VerticalPuzzleCell[][]
  /** Result row below the divider. */
  result: VerticalPuzzleCell[]
  /** Reference digits in reading order, including every copy in an all-solutions exercise. */
  solutionFills?: Record<string, number>
  /** One grid may match any of these consecutive reference grids in solutionFills. */
  acceptedSolutionCount?: number
  /** For written ×/÷, show this many identical grids and require all solutions in any order. */
  requiredSolutionCount?: number
  /** After the addition `result`, subtract this row to get `chainResult` (e.g. L18). */
  chainSubtract?: VerticalPuzzleCell[]
  chainResult?: VerticalPuzzleCell[]
  /** Side-by-side extra equations sharing symbol constraints (e.g. 例题10). */
  blocks?: VerticalPuzzleBlock[]
  /** Pre-known symbol → digit (e.g. A=9, E=5). */
  knownSymbols?: Record<string, number>
  /** Display-only grid (no fill-in); use with numeric final answer. */
  readonly?: boolean
}

export const DIFFICULTY_LABELS: Record<ProblemDifficulty, string> = {
  1: '入门',
  2: '基础',
  3: '中等',
  4: '较难',
  5: '挑战',
}

export function clampDifficulty(n: number): ProblemDifficulty {
  if (n <= 1) return 1
  if (n >= 5) return 5
  return Math.round(n) as ProblemDifficulty
}

export const ALL_DIFFICULTY_LEVELS: ProblemDifficulty[] = [1, 2, 3, 4, 5]

export const DIFFICULTY_FILTER_BTNS: { key: ProblemDifficulty; label: string }[] =
  ALL_DIFFICULTY_LEVELS.map(level => ({
    key: level,
    label: `${'★'.repeat(level)}${'☆'.repeat(5 - level)} ${DIFFICULTY_LABELS[level]}`,
  }))

export function allDifficultiesSelected(selected: Set<ProblemDifficulty>): boolean {
  return ALL_DIFFICULTY_LEVELS.every(d => selected.has(d))
}
