import type { VerticalDigitPuzzleSpec } from '@rosie/core'
import { longArithmeticRows } from '@rosie/math-kit/utils/long-arithmetic-layout'
import type { WorksheetFigure } from './model'

export function longArithmeticFigure(spec: VerticalDigitPuzzleSpec): WorksheetFigure {
  const rows = longArithmeticRows(spec)
  const paths: { d: string }[] = []
  const labels: { x: number; y: number; text: string }[] = []
  rows.forEach(({ cells, width, divisionAt, ruleStart, sign }, i) => {
    const y = 16 + 24 * i
    if (ruleStart !== undefined) {
      paths.push({ d: `M${18 + 20 * ruleStart} ${y - 16}H${18 + 20 * width}` })
    }
    if (sign) labels.push({ x: 8, y, text: sign })
    cells.forEach((cell, j) => {
      const col = width - cells.length + j
      const x = 28 + 20 * col
      if (divisionAt === col) {
        paths.push({ d: `M${x + 10} ${y - 16}q0 12 -5 19` })
      } else if (cell !== 'spacer') {
        labels.push({ x, y, text: cell === null ? '□' : typeof cell === 'number' ? String(cell) : cell.label ?? cell.sym })
      }
    })
  })
  return { kind: 'svg', viewBox: `0 -2 ${20 * rows[0].width + 20} ${24 * rows.length + 2}`, paths, labels }
}
