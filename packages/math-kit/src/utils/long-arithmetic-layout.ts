import type { VerticalDigitPuzzleSpec } from '@rosie/core'

/** One shared column grid for editable cells, scratch paper and worksheet figures. */
export function longArithmeticRows(spec: VerticalDigitPuzzleSpec) {
  const rows = [...spec.operands, spec.result]
  const width = Math.max(...rows.map(row => row.length))
  const division = spec.op === '÷'
  const dividendStart = width - (spec.dividendDigits ?? width)
  return rows.map((cells, i) => {
    const last = i === rows.length - 1
    const hasRule = division ? i === 1 || (i >= 3 && i % 2 === 1) || last : i === 2 || last
    const prev = rows[Math.max(0, i - 1)]
    const ruleStart = !division ? 0 : i === 1 ? dividendStart :
      Math.max(dividendStart, width - Math.max(cells.length, prev.length))
    return {
      cells, key: last ? 'result' : 'op' + i, width,
      sign: !division && i === 1 ? '×' : '',
      divisionAt: division && i === 1 ? dividendStart - 1 : -1,
      ruleStart: hasRule ? ruleStart : undefined,
    }
  })
}
