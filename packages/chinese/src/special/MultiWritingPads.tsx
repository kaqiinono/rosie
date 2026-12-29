'use client'

import { useRef, useState } from 'react'
import { AppDialog, InlineHandwritingPad, Play, X, type HandwritingStroke } from '@rosie/ui'
import { Badge, Box, Button } from '@rosie/ui/themes'
import CharWriter, { type WritingProgress } from '../components/chars/CharWriter'
import { WritingGrid, WritingLayers } from '../components/chars/WritingLayers'
import { useOptionalChineseContext } from '../context/ChineseContext'
import type { WritingAid } from '../types/chineseCharData'
import { writingOrigin } from '../final-review/dailyScope'
import { optionalWritingReading } from '../utils/optional-writing-reading'
import { OptionalWritingHint } from '../writing-options'
import type { SpecialCell } from './types'
import { InkStatus, type InkFeedback } from './InkFeedback'
import type { LessonProgress } from './writingDraft'

export type PadOptions = { showMarks: boolean; allowChallenge: boolean; preview?: boolean }

type Props = {
  feedback: InkFeedback
  options?: PadOptions
  lessons?: (LessonProgress | null)[]
  onLessonChange?: (index: number, progress: LessonProgress) => void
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

function SkippedCharacter({ char, label, locked, active, onActiveChange, onDemo }: {
  char: string
  label: string
  locked: boolean
  active: boolean
  onActiveChange: (active: boolean) => void
  onDemo: () => void
}) {
  const [count, setCount] = useState<number>()
  const [retry, setRetry] = useState(0)
  const [stroke, setStroke] = useState(0)
  const playing = active && !!count
  const failed = active && count === 0
  const action = failed ? '重试播放' : active ? '停止播放' : '播放'

  function toggle() {
    if (active && !failed) {
      onActiveChange(false)
      return
    }
    setStroke(0)
    if (count === 0) {
      setCount(undefined)
      setRetry(value => value + 1)
    } else if (count) {
      onDemo()
    }
    onActiveChange(true)
  }

  function advance() {
    if (count && stroke + 1 < count) setStroke(stroke + 1)
    else onActiveChange(false)
  }

  return <div className="absolute inset-x-0 top-0 aspect-square">
    <Box asChild position="relative" width="100%" height="100%">
      <Button type="button" variant="ghost" color="orange" m="0" disabled={locked}
        aria-label={`${label}，${action}「${char}」的笔顺`} onClick={toggle}>
        <WritingLayers key={retry} char={char} strokes={[]} view="reference" outline
          onStrokeCount={value => {
            setCount(value)
            if (active && value > 0) onDemo()
          }}
          visibleStrokes={playing ? stroke : undefined} hintStroke={playing ? stroke : undefined}
          replay={playing ? { run: stroke, drawWithinMs: 1100, onEnd: advance } : undefined} />
        <span className="absolute right-1.5 top-1.5" aria-hidden="true">
          {active && !failed ? <X size={16} /> : <Play size={16} />}
        </span>
      </Button>
    </Box>
    {active && !count && <span role="status" className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center">
      <Badge color="gray" variant="solid" radius="full">
        {failed ? '加载失败，点字重试' : '正在加载笔顺…'}
      </Badge>
    </span>}
  </div>
}

function CharacterLesson({ char, pinyin, description, label, locked, hasInk, compact, onApply, onAidShown, initial, onChange }: {
  initial?: LessonProgress | null
  onChange?: (progress: LessonProgress) => void
  char: string
  pinyin?: string
  description: string
  label: string
  locked: boolean
  hasInk: boolean
  compact: boolean
  onApply?: (strokes: WritingProgress['strokes']) => void
  onAidShown: (aid: WritingAid) => void
}) {
  // Embedded dictation can run outside the Chinese routes. Stroke data is independent of the profile.
  const chinese = useOptionalChineseContext()
  const profile = chinese?.getCharProfile(chinese.charKeyForBook(char))
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<WritingProgress | undefined>(initial ?? undefined)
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
    title={`学写「${char}」${pinyin ?? (profile?.pinyinAlt.length ? '' : profile?.pinyin ?? '')}`}
    description={description}
    trigger={<Button type="button" size={compact ? '2' : '3'} color="orange" variant="soft" disabled={locked}
      className={compact ? 'min-h-11 min-w-11 px-2' : undefined} aria-label={`${label}，${action}`}>
      {compact ? (continuing ? '续练' : '学写') : action}
    </Button>}
    footer={<div className="flex flex-wrap items-center justify-end gap-2">
      <Button type="button" color="gray" variant="soft" size="3" onClick={() => changeOpen(false)}>返回默写</Button>
      {!unavailable && onApply && <Button type="button" color="orange" size="3" disabled={locked || !draft?.complete}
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
        initialProgress={draft} onProgress={next => { setDraft(next); onChange?.(next) }} onLoadError={() => setUnavailable(true)} onAidShown={onAidShown} />}
    </div>}
  </AppDialog>
}

export default function MultiWritingPads({ feedback, cells, syllables, locked, onInk, onSkipChange, onDrawingChange, lessons, onLessonChange, onAidShown, answer, unlearned, compact = false, options }: Props) {
  const chars = Array.from(answer)
  const g2a = !!options
  const markScope = options?.showMarks && !!unlearned?.length
  const drawingPads = useRef(new Set<number>())
  const [demoIndex, setDemoIndex] = useState<number | null>(null)
  if (demoIndex !== null && !cells[demoIndex]?.skipped) setDemoIndex(null)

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
          const showStatus = !g2a && (skipped || (compact && !!unlearned?.length))
          const canWrite = !optional || options?.allowChallenge !== false
          // 旧稿中已开始的跟写可以接着练。恢复成必写字后不再提供跳过。
          const resumeLesson = g2a && !optional && !!lessons?.[index] && !!cell.writingAids?.length
          const pinyin = g2a && (optional || resumeLesson) ? syllables?.[index] || optionalWritingReading(chars[index], answer, index) : undefined
          const actions = (optional || resumeLesson) && <>
            <CharacterLesson char={chars[index]} pinyin={pinyin} label={label} compact={compact}
              description={resumeLesson ? '这个字本册要求会写。可以接着上次跟写，这次不计分。'
                : g2a ? '这个字本册未要求会写。可以先看笔顺，再跟着写。'
                  : '到这一单元，课本还没要求会写这个字。可以先看笔顺，再跟着写。'}
              initial={lessons?.[index]} onChange={next => onLessonChange?.(index, next)}
              locked={locked} hasInk={hasInk} onApply={canWrite ? strokes => onInk(index, strokes) : undefined}
              onAidShown={aid => onAidShown(index, aid)} />
            {optional && (compact ? !hasInk && (!skipped || canWrite) : !skipped) && <Button type="button" color="gray" variant="soft"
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
                {showStatus && <Badge color={optional ? 'gray' : 'orange'} radius="full">
                  {skipped ? '已跳过' : optional ? '选写' : '必写'}
                </Badge>}
              </p>
              {markScope && <Badge color={optional ? 'teal' : 'orange'} radius="full">
                {optional ? (skipped ? '选写 · 已给出' : '选写 · 不计分') : '必写'}
              </Badge>}
              <div className="relative w-full">
                <InlineHandwritingPad label={label} fullWidth crossGuides canvasSize={canvasSize}
                  compactTools={compact} trailingAction={compact ? actions : undefined}
                  maxStrokes={64} readOnly={locked || skipped || !canWrite} strokes={cell.strokes}
                  onChange={strokes => onInk(index, strokes)}
                  onDrawingChange={drawing => drawingChanged(index, drawing)} />
                {skipped && <SkippedCharacter char={chars[index]} label={label} locked={locked}
                  active={demoIndex === index} onDemo={() => onAidShown(index, 'demo')}
                  onActiveChange={active => setDemoIndex(current => active ? index : current === index ? null : current)} />}
              </div>
              {!optional && !cell.writingAids?.length && <InkStatus feedback={feedback} index={index}
                hasInk={hasInk} onClear={() => onInk(index, [])} />}
              {markScope && skipped && <span className="text-center text-xs text-text-secondary">{writingOrigin(chars[index])}</span>}
              {!compact && skipped && canWrite && !locked && <Button type="button" size="4" color="gray" variant="soft"
                aria-label={`继续写${label}`} onClick={() => onSkipChange(index, false)}>继续写</Button>}
              {!compact && actions && <div className="flex w-full flex-wrap justify-center gap-2">{actions}</div>}
              {optional && options?.allowChallenge && !options.preview && <OptionalWritingHint challengeOnly
                char={chars[index]} word={answer} position={index} pinyin={pinyin} disabled={locked}
                onReveal={() => onAidShown(index, 'outline')} />}
              {g2a && !optional && !!cell.writingAids?.length &&
                <p className="text-center text-sm text-text-secondary">看过范字，写完不计分。</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
