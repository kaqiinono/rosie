'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CharacterJson } from 'hanzi-writer'
import { StickerCard } from '@rosie/ui'
import { orderedCharacter } from '../../utils/strokeName'
import { glyphTransform, gridPoint } from '../../utils/strokePlacement'
import MovingStroke from './MovingStroke'

type Stroke = readonly { x: number; y: number }[]

export function WritingGrid({ width, reference, children }: {
  width?: number | string
  reference?: boolean
  children: ReactNode
}) {
  return (
    <StickerCard tone={reference ? 'peach' : 'white'} size="none" elevation="flat" radius="md"
      className="cn-writing-grid relative aspect-square max-w-full overflow-hidden" style={{ width }}>
      <svg aria-hidden="true" viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 size-full">
        <path d="M0 500H1000 M500 0V1000" stroke="var(--cn-grid-line)" strokeWidth="4" strokeDasharray="14 10" />
      </svg>
      {children}
    </StickerCard>
  )
}

interface WritingLayersProps {
  char: string
  strokes: readonly Stroke[]
  view: 'ink' | 'overlay' | 'reference'
  label?: string
  characterData?: CharacterJson
  onStrokeCount?: (count: number) => void
  focusStroke?: number
  visibleStrokes?: number
  outline?: boolean
  hintStroke?: number
  hintShift?: { x: number; y: number }
  replay?: { run: number; onEnd: () => void; drawWithinMs?: number }
  mistake?: Stroke
}

// Share the pending request between the practice grid and both comparison grids.
const characters = new Map<string, Promise<CharacterJson>>()

export function loadWritingCharacter(char: string): Promise<CharacterJson> {
  const cached = characters.get(char)
  if (cached) return cached
  const request = import('hanzi-writer').then(async ({ default: HanziWriter }) => {
    // The default CDN loader has no timeout. A stalled request must not lock this grid.
    let timer: ReturnType<typeof setTimeout>
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('笔顺数据加载超时')), 10000)
    })
    const data = await Promise.race([HanziWriter.loadCharacterData(char), timeout])
      .finally(() => clearTimeout(timer))
    if (!data || !data.strokes?.length || data.medians?.length !== data.strokes.length) {
      throw new Error('笔顺数据不完整')
    }
    return orderedCharacter(char, data)
  }).catch(error => {
    characters.delete(char)
    throw error
  })
  characters.set(char, request)
  return request
}

function InkStroke({ points }: { points: Stroke }) {
  if (!points.length) return null
  if (points.length === 1) return <circle cx={points[0].x} cy={points[0].y} r="8" fill="currentColor" />
  return <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none"
    stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
}

// Follow the initial segment, including for strokes that later turn or hook.
function StartHint({ median }: { median: number[][] }) {
  if (!median.length) return null
  const [x, y] = median[0]
  const [nextX, nextY] = median.find(([a, b]) => Math.hypot(a - x, b - y) >= 70) ?? median[median.length - 1]
  const angle = Math.atan2(nextY - y, nextX - x) * 180 / Math.PI
  const distance = Math.min(115, Math.hypot(nextX - x, nextY - y))
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`} className="text-orange-900">
      {distance > 35 && <path d={`M0 0 H${distance} m-20 -17 l20 17 -20 17`}
        stroke="currentColor" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />}
      <circle r="19" className="text-emerald-600" fill="currentColor" stroke="white" strokeWidth="6" />
    </g>
  )
}

// Only mention a clear offset from the model. This never changes the grade.
export function startOffset(data: CharacterJson, index: number, stroke?: Stroke) {
  const start = data.medians[index]?.[0]
  if (!start || !stroke?.length) return
  const origin = gridPoint({ x: start[0], y: start[1] })
  const dx = stroke[0].x - origin.x
  const dy = stroke[0].y - origin.y
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 65) return
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? '偏左' : '偏右'
  return dy < 0 ? '偏高' : '偏低'
}

export function WritingLayers({
  char, strokes, view, label, characterData, onStrokeCount, focusStroke, visibleStrokes,
  outline, hintStroke, hintShift, replay, mistake,
}: WritingLayersProps) {
  const [loaded, setLoaded] = useState<{ char: string; data: CharacterJson | null }>()
  const needsData = view !== 'ink' || hintStroke !== undefined || !!onStrokeCount
  const data = characterData ?? (loaded?.char === char ? loaded.data : undefined)
  const count = data === null ? 0 : data?.strokes.length
  const countCallback = useRef(onStrokeCount)

  useEffect(() => {
    if (!needsData || characterData) return
    let active = true
    loadWritingCharacter(char).then(
      result => { if (active) setLoaded({ char, data: result }) },
      () => { if (active) setLoaded({ char, data: null }) },
    )
    return () => { active = false }
  }, [char, characterData, needsData])

  useEffect(() => { countCallback.current = onStrokeCount }, [onStrokeCount])
  useEffect(() => {
    if (count !== undefined) countCallback.current?.(count)
  }, [char, count])

  const reference = view === 'reference'
  const showGlyph = view !== 'ink'
  const focused = data === null ? undefined : focusStroke
  const hint = hintStroke !== undefined && data?.strokes[hintStroke]
  const hintTransform = hintShift ? `translate(${hintShift.x} ${hintShift.y}) ${glyphTransform}` : glyphTransform
  return (
    <svg viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 size-full"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={!label}>
      {reference && data == null && visibleStrokes === undefined && (
        <text x="500" y="500" textAnchor="middle" dominantBaseline="central"
          className="text-orange-900" fill="currentColor"
          fontFamily="KaiTi, STKaiti, 'Kaiti SC', serif" fontSize="730">{char}</text>
      )}
      {data && <g transform={glyphTransform}>
        {showGlyph && data.strokes.map((path, i) => {
          if (i === hintStroke) return null
          if (visibleStrokes !== undefined && i >= visibleStrokes) {
            return outline ? <path key={i} d={path} fill="var(--gray-5)" /> : null
          }
          if (i === focused) return null
          return <path key={i} d={path} fill="currentColor" className={focused !== undefined ? 'text-orange-100'
            : reference ? 'text-orange-900' : 'text-orange-300'} />
        })}
        {showGlyph && focused !== undefined && focused !== hintStroke && data.strokes[focused] &&
          (visibleStrokes === undefined || focused < visibleStrokes) &&
          <path d={data.strokes[focused]} fill="currentColor" className={reference ? 'text-orange-700' : 'text-orange-400'} />}
      </g>}
      {hint && <path transform={hintTransform} d={hint} fill="currentColor"
        className={replay ? 'text-orange-200' : 'text-orange-400'} />}
      {!reference && <>
        <g className={focused === undefined ? 'text-blue-800' : 'text-blue-200'}>
          {strokes.map((points, i) => i !== focused && <InkStroke key={i} points={points} />)}
        </g>
        {focused !== undefined && strokes[focused] &&
          <g className="text-blue-800"><InkStroke points={strokes[focused]} /></g>}
        {mistake && <g className="text-rose-600"><InkStroke points={mistake} /></g>}
      </>}
      {hint && hintStroke !== undefined && (
        <g transform={hintTransform}>
          {replay && <MovingStroke key={`${hintStroke}-${replay.run}`} path={hint}
            median={data.medians[hintStroke]} paused={false} slow drawWithinMs={replay.drawWithinMs} onEnd={replay.onEnd} />}
          <StartHint median={data.medians[hintStroke]} />
        </g>
      )}
    </svg>
  )
}
