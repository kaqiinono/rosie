import type { VerticalDigitPuzzleSpec } from '@rosie/core'
import { longArithmeticRows } from '@rosie/math-kit/utils/long-arithmetic-layout'
import type { WorksheetFigure } from './model'

export function longArithmeticFigure(spec: VerticalDigitPuzzleSpec, showAnswer = false): WorksheetFigure {
  const rows = longArithmeticRows(spec)
  let blank = 0
  const paths: { d: string }[] = []
  const labels: { x: number; y: number; text: string }[] = []
  const gridWidth = 20 * rows[0].width + 20
  const gridRows = spec.operands.length + 1
  rows.forEach(({ cells, width, divisionAt, ruleStart, sign, copy }, i) => {
    const offset = copy * (gridWidth + 14)
    const y = 16 + 24 * (i % gridRows)
    if (ruleStart !== undefined) {
      paths.push({ d: `M${offset + 18 + 20 * ruleStart} ${y - 16}H${offset + 18 + 20 * width}` })
    }
    if (sign) labels.push({ x: offset + 8, y, text: sign })
    cells.forEach((cell, j) => {
      const col = width - cells.length + j
      const x = offset + 28 + 20 * col
      if (divisionAt === col) {
        paths.push({ d: `M${x + 10} ${y - 16}q0 12 -5 19` })
      } else if (cell !== 'spacer') {
        const editable = cell === null || (typeof cell === 'object' && cell.fixed === undefined)
        const id = editable ? 'b' + blank++ : ''
        const digit = showAnswer && editable ? spec.solutionFills?.[id] : undefined
        labels.push({ x, y, text: digit !== undefined ? String(digit) :
          cell === null ? '□' : typeof cell === 'number' ? String(cell) : String(cell.fixed ?? cell.label ?? cell.sym) })
      }
    })
  })
  const count = spec.requiredSolutionCount ?? 1
  return { kind: 'svg', viewBox: `0 -2 ${gridWidth * count + 14 * (count - 1)} ${24 * gridRows + 2}`, paths, labels }
}
