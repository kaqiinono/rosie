'use client'

import { useRef, useState } from 'react'
import { AppDialog, InlineHandwritingPad, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import CharWriter, { type WritingProgress } from '../components/chars/CharWriter'
import { WritingGrid, WritingLayers } from '../components/chars/WritingLayers'
import { useOptionalChineseContext } from '../context/ChineseContext'
import type { WritingAid } from '../types/chineseCharData'
import type { SpecialCell } from './types'

type Props = {
  cells: readonly SpecialCell[]
  syllables?: readonly string[]
  locked: boolean
  onInk: (index: number, strokes: readonly HandwritingStroke[]) => void
  onSkipChange: (index: number, skipped: boolean) => void
  onDrawingChange: (drawing: boolean) => void
  onAidShown: (index: number, aid: WritingAid) => void
  answer: string
  unlearned?: readonly number[]
  compact?: boolean
}

const canvasSize = { width: 1000, height: 1000 }

function padColumns(count: number, compact: boolean) {
  if (compact) {
    if (count === 5) return 'max-w-[60rem] grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5'
    if (count === 6) return 'max-w-[70rem] grid-cols-2 @xl:grid-cols-3 @5xl:grid-cols-6'
    if (count === 7) return 'grid-cols-2 @2xl:grid-cols-4 @6xl:grid-cols-7'
    if (count === 8) return 'grid-cols-2 @2xl:grid-cols-4 @min-[74rem]:grid-cols-8 @min-[74rem]:gap-2'
  }
  if (count === 1) return 'max-w-[420px] grid-cols-1'
  if (count === 2) return 'max-w-[min(856px,96dvh)] grid-cols-2'
  if (count === 3 || count === 6) return 'grid-cols-2 @xl:grid-cols-3'
  if (count === 5) return 'grid-cols-2 @xl:grid-cols-3 @4xl:grid-cols-5'
  return 'grid-cols-2 @2xl:grid-cols-4'
}

function CharacterLesson({ char, label, locked, hasInk, compact, onApply, onAidShown }: {
  char: string
  label: string
  locked: boolean
  hasInk: boolean
  compact: boolean
  onApply: (strokes: WritingProgress['strokes']) => void
  onAidShown: (aid: WritingAid) => void
}) {
  // Embedded dictation can run outside the Chinese routes. Stroke data is independent of the profile.
  const chinese = useOptionalChineseContext()
  const profile = chinese?.getCharProfile(chinese.charKeyForBook(char))
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<WritingProgress>()
  const [unavailable, setUnavailable] = useState(false)

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next) {
      setUnavailable(false)
      // The title reveals the character even when the animation cannot load.
      onAidShown('outline')
    }
  }

  const continuing = draft && !draft.complete
  const action = continuing ? '继续练写' : '学写这个字'
  return <AppDialog open={open} onOpenChange={changeOpen} mobileFullscreen
    title={`学写「${char}」${profile?.pinyinAlt.length ? '' : profile?.pinyin ?? ''}`}
    description="到这一单元，课本还没要求会写这个字。可以先看笔顺，再跟着写。"
    trigger={<Button type="button" size={compact ? '2' : '3'} color="orange" variant="soft" disabled={locked}
      className={compact ? 'min-h-11 min-w-11 px-2' : undefined} aria-label={`${label}，${action}`}>
      {compact ? (continuing ? '续练' : '学写') : action}
    </Button>}
    footer={<div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" color="gray" variant="soft" size="3" onClick={() => changeOpen(false)}>返回默写</Button>
      {!unavailable && <Button type="button" color="orange" size="3" disabled={locked || !draft?.complete}
        onClick={() => {
          if (!draft?.complete) return
          onApply(draft.strokes)
          changeOpen(false)
        }}>{hasInk ? '替换本格笔迹' : '写入这一格'}</Button>}
    </div>}>
    {open && <div className="mx-auto w-full max-w-[340px] space-y-2 text-center">
      {(profile?.radicalName || profile?.structure) &&
        <p className="text-sm font-bold text-text-secondary">{[profile.radicalName, profile.structure].filter(Boolean).join(' · ')}</p>}
      {unavailable ? <>
        <WritingGrid width="100%">
          <span className="absolute inset-0 grid place-items-center" style={{ fontSize: 'min(55vw, 15rem)' }}>{char}</span>
        </WritingGrid>
        <p role="status" className="text-sm">笔顺暂时加载不了，可以看范字后返回默写。</p>
      </> : <CharWriter char={char} mode="quiz" showModes edgeToEdge
        initialProgress={draft} onProgress={setDraft} onLoadError={() => setUnavailable(true)} onAidShown={onAidShown} />}
    </div>}
  </AppDialog>
}

export default function MultiWritingPads({ cells, syllables, locked, onInk, onSkipChange, onDrawingChange, onAidShown, answer, unlearned, compact = false }: Props) {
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
      <div className={`mx-auto grid items-start gap-3 @xl:gap-4 ${padColumns(cells.length, compact)}`}>
        {cells.map((cell, index) => {
          const label = `第 ${index + 1} 个字`
          const optional = unlearned?.includes(index)
          const hasInk = cell.strokes.length > 0
          const skipped = !!(optional && cell.skipped && !hasInk)
          const actions = optional && <>
            <CharacterLesson char={chars[index]} label={label} compact={compact}
              locked={locked} hasInk={hasInk} onApply={strokes => onInk(index, strokes)}
              onAidShown={aid => onAidShown(index, aid)} />
            {(compact ? !hasInk : !skipped) && <Button type="button" color="gray" variant="soft"
              size={compact ? '2' : '3'} className={compact ? 'min-h-11' : undefined}
              aria-label={`${skipped ? '继续写' : '跳过'}${label}`} disabled={locked || hasInk}
              onClick={() => {
                if (drawingPads.current.has(index)) return
                if (!skipped) onAidShown(index, 'outline')
                onSkipChange(index, !skipped)
              }}>{skipped ? '继续写' : '跳过'}</Button>}
          </>
          return (
            <div key={index} className="flex min-w-0 flex-col items-center gap-2">
              <p className="flex min-h-7 items-center justify-center gap-1.5 text-center text-lg font-bold text-orange-800">
                {syllables?.[index] ?? (compact ? `第 ${index + 1} 字` : label)}
                {(skipped || (compact && !!unlearned?.length)) && <Badge color={optional ? 'gray' : 'orange'} radius="full">
                  {skipped ? '已跳过' : optional ? '选写' : '必写'}
                </Badge>}
              </p>
              <div className="relative w-full">
                <InlineHandwritingPad label={label} fullWidth crossGuides canvasSize={canvasSize}
                  compactTools={compact} trailingAction={compact ? actions : undefined}
                  maxStrokes={64} readOnly={locked || skipped} strokes={cell.strokes}
                  onChange={strokes => onInk(index, strokes)}
                  onDrawingChange={drawing => drawingChanged(index, drawing)} />
                {skipped && <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
                  <WritingLayers char={chars[index]} strokes={[]} view="reference" label={`${label}，范字 ${chars[index]}`} />
                </div>}
              </div>
              {!compact && skipped && !locked && <Button type="button" size="4" color="gray" variant="soft"
                aria-label={`继续写${label}`} onClick={() => onSkipChange(index, false)}>继续写</Button>}
              {!compact && optional && <div className="flex w-full flex-wrap justify-center gap-2">{actions}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
