'use client'

import { useRef, useState } from 'react'
import { InlineHandwritingPad, type HandwritingStroke } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { SpecialCell } from './types'

type Props = {
  cells: readonly SpecialCell[]
  syllables?: readonly string[]
  locked: boolean
  onInk: (index: number, strokes: readonly HandwritingStroke[]) => void
  onDrawingChange: (drawing: boolean) => void
  answer: string
  unlearned?: readonly number[]
}

const canvasSize = { width: 1000, height: 1000 }

function padColumns(count: number) {
  if (count === 1) return 'max-w-[420px] grid-cols-1'
  if (count === 2) return 'max-w-[min(856px,96dvh)] grid-cols-2'
  if (count === 3 || count === 6) return 'grid-cols-2 @xl:grid-cols-3'
  if (count === 5) return 'grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5'
  return 'grid-cols-2 @2xl:grid-cols-4'
}

function CharacterHint({ char, label, locked }: { char: string; label: string; locked: boolean }) {
  const [shown, setShown] = useState(false)
  return (
    <Button type="button" size="4" color="orange" variant="soft" disabled={locked}
      aria-label={`${label}，${shown ? `范字${char}，隐藏范字` : '看范字'}`}
      aria-expanded={shown} onClick={() => setShown(value => !value)}>
      {shown ? <><span className="text-4xl leading-none">{char}</span>收起</> : '看范字'}
    </Button>
  )
}

export default function MultiWritingPads({ cells, syllables, locked, onInk, onDrawingChange, answer, unlearned }: Props) {
  const chars = Array.from(answer)
  const drawingPads = useRef(new Set<number>())

  // Each pad also reports false on unmount. Only the last active pad can release submission.
  function drawingChanged(index: number, drawing: boolean) {
    const active = drawingPads.current
    const wasDrawing = active.size > 0
    if (drawing) active.add(index)
    else active.delete(index)
    if (wasDrawing !== (active.size > 0)) onDrawingChange(active.size > 0)
  }

  return (
    <div className="@container w-full">
      <div className={`mx-auto grid items-start gap-3 @xl:gap-4 ${padColumns(cells.length)}`}>
        {cells.map((cell, index) => {
          const label = `第 ${index + 1} 个字`
          return (
            <div key={index} className="flex min-w-0 flex-col items-center gap-2">
              <p className="min-h-7 text-center text-lg font-bold text-orange-800">
                {syllables?.[index] ?? label}
              </p>
              <InlineHandwritingPad label={label} fullWidth crossGuides canvasSize={canvasSize}
                maxStrokes={64} readOnly={locked} strokes={cell.strokes}
                onChange={strokes => onInk(index, strokes)}
                onDrawingChange={drawing => drawingChanged(index, drawing)} />
              {unlearned?.includes(index) && <CharacterHint char={chars[index]} label={label} locked={locked} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
