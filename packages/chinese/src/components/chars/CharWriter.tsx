'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { CharacterJson } from 'hanzi-writer'
import { Eraser, Play, Undo2 } from '@rosie/ui'
import { Button, IconButton, SegmentedControl } from '@rosie/ui/themes'
import type { WritingAid } from '../../types/chineseCharData'
import { orderedCharacter, strokeNames } from '../../utils/strokeName'
import { strokePlacement } from '../../utils/strokePlacement'
import { loadWritingCharacter, startOffset, WritingGrid, WritingLayers } from './WritingLayers'
import { useWritingQuiz } from './useWritingQuiz'
import StrokeDemo from './StrokeDemo'
import StrokeNavigator from './StrokeNavigator'

type Stroke = { x: number; y: number }[]
export type WritingMode = 'animate' | 'trace' | 'independent'
type View = 'ink' | 'overlay' | 'reference'

export type WritingSummary = { totalMistakes: number; assisted: boolean; answeredAt?: string }

export type WritingProgress = {
  strokes: Stroke[]
  mistakes: number
  complete: boolean
  answeredAt?: string
}

export interface CharWriterProps {
  char: string
  mode: 'animate' | 'quiz'
  size?: number
  onQuizComplete?: (summary: WritingSummary) => void
  onQuizStroke?: (index: number, points: Stroke, mistakes: number) => void
  onLoadError?: () => void
  onAidShown?: (aid: WritingAid) => void
  startStroke?: number
  showOutline?: boolean
  edgeToEdge?: boolean
  characterData?: CharacterJson
  /** Offer demonstration, tracing and recall on the same draft. */
  showModes?: boolean
  initialProgress?: WritingProgress
  /** A parent with its own submit button receives edits, including undo. */
  onProgress?: (value: WritingProgress) => void
  /** Use the practice toolbar with the parent's submit button and post-writing comparison. */
  completionAction?: ReactElement
}

export default function CharWriter(props: CharWriterProps) {
  return <Character key={props.char} {...props} />
}

function Character(props: CharWriterProps) {
  const { char, characterData } = props
  const [loaded, setData] = useState<CharacterJson>()
  const data = useMemo(() => characterData ? orderedCharacter(char, characterData) : loaded,
    [char, characterData, loaded])
  const [failed, setFailed] = useState(false)
  const onError = useRef(props.onLoadError)
  useLayoutEffect(() => { onError.current = props.onLoadError }, [props.onLoadError])

  useEffect(() => {
    if (characterData || failed) return
    let active = true
    loadWritingCharacter(char).then(value => {
      if (active) setData(value)
    }).catch(() => {
      if (active) {
        setFailed(true)
        onError.current?.()
      }
    })
    return () => { active = false }
  }, [char, characterData, failed])

  if (failed) return <div role="status" className="space-y-2 text-center text-sm">
    <p>笔顺暂时加载不了。</p>
    <Button type="button" variant="soft" onClick={() => setFailed(false)}>再试一次</Button>
  </div>
  if (!data) return <p role="status" className="py-6 text-center text-sm text-text-secondary">正在准备田字格…</p>
  return <WritingSession {...props} data={data} onLoadError={() => {
    setFailed(true)
    onError.current?.()
  }} />
}

const modes = [['animate', '看笔顺'], ['trace', '跟着写'], ['independent', '独立写']] as const
const views = [['ink', '我的笔迹'], ['overlay', '叠加对照'], ['reference', '标准范字']] as const

export function WritingModePicker({ current, onChange, disabled }: {
  current: WritingMode
  onChange: (mode: WritingMode) => void
  disabled?: boolean
}) {
  return <SegmentedControl.Root aria-label="学习方式" size="3" radius="full" className="w-full"
    disabled={disabled} value={current} onValueChange={value => {
      if (value === 'animate' || value === 'trace' || value === 'independent') onChange(value)
    }}>
    {modes.map(([value, label]) => (
      <SegmentedControl.Item key={value} value={value}>
        <span className={current === value ? 'font-black text-orange-800' : undefined}>{label}</span>
      </SegmentedControl.Item>
    ))}
  </SegmentedControl.Root>
}

function WritingSession({
  char, data, mode, size = 220, showOutline = true, edgeToEdge = false, showModes,
  onQuizComplete, onQuizStroke, onAidShown, onLoadError, onProgress, completionAction, initialProgress, startStroke = 0,
}: CharWriterProps & { data: CharacterJson; onLoadError: () => void }) {
  const initialMode = mode === 'animate' ? 'animate' : showOutline ? 'trace' : 'independent'
  const [selected, setSelected] = useState<WritingMode>(initialMode)
  const current = showModes ? selected : initialMode
  const demo = current === 'animate'
  const trace = current === 'trace'
  const count = data.strokes.length
  const names = strokeNames(char, data)
  const [progress, setProgress] = useState<WritingProgress>(() => initialProgress ?? {
    strokes: Array.from({ length: startStroke }, () => []), mistakes: 0, complete: false,
  })
  const latest = useRef(progress)
  const { strokes, mistakes, complete } = progress
  const index = strokes.length
  const [view, setView] = useState<View>(complete || trace ? 'overlay' : 'ink')
  const [hint, setHint] = useState<{ run: number; playing: boolean }>()
  const [mistake, setMistake] = useState<{ points: Stroke; missed?: number }>()
  const [confirmed, setConfirmed] = useState(false)
  const [focus, setFocus] = useState<number>()
  const aidCallback = useRef(onAidShown)
  useLayoutEffect(() => { aidCallback.current = onAidShown }, [onAidShown])
  const assisted = useRef(false)
  const recordAid = useCallback((aid: WritingAid) => {
    assisted.current = true
    aidCallback.current?.(aid)
  }, [])
  const reference = view === 'reference'
  const overlay = view === 'overlay'
  const guided = trace && overlay
  const showHint = !complete && !reference && !demo && (guided || !!hint)
  const compact = !edgeToEdge && size < 220
  const name = names[index]
  const placement = useMemo(() => strokePlacement(data, strokes, name), [data, strokes, name])
  const compared = focus ?? (mistake ? index : index - 1)
  const offset = useMemo(() => {
    if (compared < 0 || !(overlay || showHint)) return
    const model = mistake ? placement : strokePlacement(data, strokes.slice(0, compared), names[compared])
    return startOffset(model?.data ?? data, compared, mistake?.points ?? strokes[compared])
  }, [compared, data, mistake, names, overlay, placement, showHint, strokes])

  useEffect(() => {
    // Looking back at a finished answer doesn't change how it was written.
    if (complete) return
    if (demo) recordAid('demo')
    else if (overlay || reference) recordAid('outline')
  }, [demo, complete, overlay, reference, recordAid])

  function update(next: WritingProgress) {
    latest.current = next
    setProgress(next)
    onProgress?.(next)
  }

  function demonstrate(automatic = false) {
    const playing = !automatic || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setHint(previous => ({ run: (previous?.run ?? 0) + 1, playing }))
    recordAid('strokeHint')
  }

  const stopReplay = useCallback(() => {
    setHint(previous => previous?.playing ? { ...previous, playing: false } : previous)
  }, [])

  const { target, restart } = useWritingQuiz({
    char, data, placement, enabled: !demo && !complete && !reference, outline: overlay, nextStroke: index,
    onError: onLoadError,
    onCorrect(at, points) {
      const { strokes, mistakes } = latest.current
      const done = at + 1 === count
      if (guided) recordAid('trace')
      setMistake(undefined)
      setHint(undefined)
      if (done) setView('overlay')
      update({ strokes: [...strokes.slice(0, at), points], complete: done, mistakes,
        ...(done && { answeredAt: new Date().toISOString() }) })
      onQuizStroke?.(at, points, mistakes)
    },
    onMistake(points, missed) {
      if (guided) recordAid('trace')
      setMistake({ points, missed })
      demonstrate(true)
      update({ ...latest.current, mistakes: latest.current.mistakes + 1 })
    },
  })

  function changeMode(next: WritingMode) {
    setSelected(next)
    setFocus(undefined)
    setHint(undefined)
    setView(next === 'independent' && !complete ? 'ink' : 'overlay')
  }

  function rewind(length: number) {
    setFocus(undefined)
    setMistake(undefined)
    setHint(undefined)
    if (reference || complete) setView(trace ? 'overlay' : 'ink')
    update({ strokes: strokes.slice(0, length), mistakes, complete: false })
    restart()
  }

  const canUndo = !!mistake || index > 0
  function undo() {
    if (mistake) {
      setMistake(undefined)
      setHint(undefined)
    } else if (index) rewind(index - 1)
  }

  return <div className="flex max-w-full flex-col items-center gap-2" style={{ width: edgeToEdge ? '100%' : undefined }}>
    {showModes && (completionAction ? (
      <WritingModePicker current={current} onChange={changeMode} />
    ) : <div role="group" aria-label="学习方式" className="flex flex-wrap justify-center gap-1.5">
      {modes.map(([value, label]) => <Button key={value} type="button" color="orange" size="3"
        variant={current === value ? 'solid' : 'soft'} aria-pressed={current === value}
        onClick={() => changeMode(value)}>{label}</Button>)}
    </div>)}
    {demo && <StrokeDemo char={char} data={data} size={size} edgeToEdge={edgeToEdge}
      startIndex={complete ? 0 : Math.min(index, count - 1)} />}
    {demo && complete && completionAction}
    <div className={demo ? 'hidden' : 'flex w-full flex-col items-center gap-2'}>
      <WritingGrid width={edgeToEdge ? '100%' : size + 24}>
        <WritingLayers char={char} characterData={data} view={view} strokes={strokes}
          visibleStrokes={reference ? undefined : index} outline={overlay} focusStroke={focus}
          hintStroke={showHint ? index : undefined} hintShift={placement} mistake={mistake?.points}
          replay={hint?.playing ? { run: hint.run, onEnd: stopReplay } : undefined}
          label={reference ? '标准范字' : '田字格和我的笔迹'} />
        <div ref={target} className="absolute inset-0 touch-none select-none"
          style={{ pointerEvents: reference || complete ? 'none' : 'auto' }}
          onPointerDown={() => { stopReplay(); setMistake(undefined) }} />
      </WritingGrid>
      <p role="status" className="text-center text-sm text-text-secondary">
        {complete ? '写好了' : <span className={completionAction ? 'text-base font-bold tabular-nums text-text-primary' : undefined}>
          第 {index + 1} / {count} 笔
        </span>}
        {(showHint || (!complete && reference)) && name && (
          <strong className={completionAction ? 'text-base font-black text-orange-800' : 'text-orange-800'}> · {name}</strong>
        )}
        {!compact && (reference ? (complete ? ' · 标准范字' : ' · 切回笔迹或对照可继续')
          : mistake?.missed !== undefined ? ` · 要穿过第 ${mistake.missed + 1} 笔`
          : offset ? ` · 第 ${compared + 1} 笔起笔${offset}${mistake ? '，再试试' : ''}`
          : mistake ? ' · 红色这一笔再试试' : showHint ? ' · 从绿点起笔，顺着箭头写'
          : overlay && index > 0 ? ' · 橙色是范字，深蓝是你的笔迹' : null)}
      </p>
      {(!completionAction || complete) && <SegmentedControl.Root aria-label="对照方式"
        size={compact ? '1' : completionAction ? '3' : '2'} className={completionAction ? 'w-full' : undefined}
        value={view} onValueChange={value => { stopReplay(); setView(value as View) }}>
        {views.map(([value, label]) => <SegmentedControl.Item value={value} key={value}>
          {compact ? label.slice(-2) : label}
        </SegmentedControl.Item>)}
      </SegmentedControl.Root>}
      {complete && !compact && !completionAction && <StrokeNavigator count={count} focus={focus} names={names}
        onChange={next => { setFocus(next); setView('overlay') }} />}
      {completionAction ? (
        <div role="group" aria-label="书写操作" className="grid w-full grid-cols-[auto_auto_1fr] items-center gap-2">
          <IconButton type="button" size="4" variant="soft" radius="full" color="gray" title="撤销最后一笔"
            aria-label="撤销最后一笔" disabled={!canUndo} onClick={undo}>
            <Undo2 size={22} aria-hidden="true" />
          </IconButton>
          <IconButton type="button" size="4" variant="soft" radius="full" color="gray" title="清空重写"
            aria-label="清空重写" disabled={!canUndo} onClick={() => rewind(0)}>
            <Eraser size={22} aria-hidden="true" />
          </IconButton>
          {complete ? !demo && completionAction : (
            <Button type="button" size="4" radius="full" variant="soft" color="orange" onClick={() => demonstrate()}>
              <Play size={18} aria-hidden="true" />{hint ? '重播这一笔' : '提示这一笔'}
            </Button>
          )}
        </div>
      ) : !confirmed && <div className="flex flex-wrap items-center justify-center gap-1.5">
        {focus === undefined ? (
          <Button type="button" size={compact ? '1' : '2'} variant="soft" color="gray"
            disabled={!canUndo} onClick={undo}>撤销</Button>
        ) : <Button type="button" variant="soft" color="orange"
          onClick={() => rewind(focus)}>从第 {focus + 1} 笔重写</Button>}
        {!compact && <Button type="button" variant="soft" color="gray" disabled={!canUndo}
          onClick={() => rewind(0)}>重写</Button>}
        {!complete && <Button type="button" size={compact ? '1' : '2'} variant="soft" color="orange"
          disabled={reference} onClick={() => demonstrate()}>{compact ? (hint ? '重播' : '提示') : hint ? '重播这一笔' : '提示这一笔'}</Button>}
        {complete && onQuizComplete && <Button type="button" color="orange" onClick={() => {
          setConfirmed(true)
          onQuizComplete({ totalMistakes: mistakes, assisted: assisted.current, answeredAt: progress.answeredAt })
        }}>写好了</Button>}
      </div>}
    </div>
  </div>
}
