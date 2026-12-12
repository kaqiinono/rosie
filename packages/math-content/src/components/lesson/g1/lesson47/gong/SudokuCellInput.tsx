'use client'

import NumberPadField from '@rosie/math-kit/components/shared/NumberPadField'

interface SudokuCellInputProps {
  row: number
  col: number
  maxDigit: number
  value: string
  setCell: (row: number, col: number, raw: string) => void
  className?: string
}

export function SudokuCellInput({
  row,
  col,
  maxDigit,
  value,
  setCell,
  className = 'font-medium',
}: SudokuCellInputProps) {
  return (
    <NumberPadField
      value={value}
      onValueChange={(raw) => setCell(row, col, raw)}
      maxDigit={maxDigit}
      aria-label={`第 ${row + 1} 行第 ${col + 1} 列`}
    >
      <input // native-ok: 数独格子里的单字填空输入框，填满 cell 且透明底
        type="text"
        className={`h-full w-full border-none bg-transparent text-center outline-none ${className}`}
        style={{ color: 'var(--gong-blue)' }}
      />
    </NumberPadField>
  )
}
