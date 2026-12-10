'use client'

import { useEffect, useRef } from 'react'
import type HanziWriter from 'hanzi-writer'
import type { WritingAid } from '../../types/chineseCharData'

const HINT_AFTER_MISSES = 3

export interface CharWriterProps {
  char: string
  /** animate = demo stroke order; quiz = trace practice */
  mode: 'animate' | 'quiz'
  size?: number
  onQuizComplete?: (summary: { totalMistakes: number }) => void
  onQuizStroke?: (index: number, points: { x: number; y: number }[], mistakes: number) => void
  onLoadError?: () => void
  onAidShown?: (aid: WritingAid) => void
  startStroke?: number
  showOutline?: boolean
  edgeToEdge?: boolean
  /** Optional offline fixture; omitted for the existing character loader. */
  characterData?: { strokes: string[]; medians: number[][][]; radStrokes?: number[] }
}

export default function CharWriter({
  char,
  mode,
  size = 220,
  onQuizComplete,
  onQuizStroke,
  onLoadError,
  onAidShown,
  startStroke = 0,
  showOutline = true,
  edgeToEdge = false,
  characterData,
}: CharWriterProps) {
  const targetRef = useRef<HTMLDivElement>(null)
  const writerRef = useRef<HanziWriter | null>(null)
  const onCompleteRef = useRef(onQuizComplete)
  onCompleteRef.current = onQuizComplete
  const strokeRef = useRef({ onQuizStroke, onLoadError, onAidShown, startStroke })
  strokeRef.current = { onQuizStroke, onLoadError, onAidShown, startStroke }

  useEffect(() => {
    const el = targetRef.current
    if (!el) return

    let cancelled = false
    el.innerHTML = ''

    void import('hanzi-writer').then(({ default: HanziWriterLib }) => {
      if (cancelled || !targetRef.current) return

      const writer = HanziWriterLib.create(targetRef.current, char, {
        width: size,
        height: size,
        padding: 14,
        showCharacter: mode === 'animate' || showOutline,
        showOutline,
        outlineColor: '#cbd5e1',
        strokeColor: '#c2410c',
        radicalColor: '#059669',
        drawingColor: '#1e40af',
        drawingWidth: 5,
        showHintAfterMisses: HINT_AFTER_MISSES,
        highlightOnComplete: true,
        onLoadCharDataSuccess: () => {
          if (cancelled) return
          if (mode === 'animate') strokeRef.current.onAidShown?.('demo')
          else if (showOutline) strokeRef.current.onAidShown?.('outline')
        },
        ...(onLoadError ? { onLoadCharDataError: () => { if (!cancelled) strokeRef.current.onLoadError?.() } } : {}),
        ...(characterData ? { charDataLoader: () => characterData } : {}),
      })
      writerRef.current = writer

      if (mode === 'animate') {
        writer.animateCharacter()
      } else {
        writer.quiz({
          quizStartStrokeNum: strokeRef.current.startStroke,
          onMistake: ({ mistakesOnStroke }) => {
            if (!cancelled && mistakesOnStroke === HINT_AFTER_MISSES) strokeRef.current.onAidShown?.('strokeHint')
          },
          onCorrectStroke: ({ strokeNum, drawnPath, totalMistakes }) => {
            if (!cancelled && strokeRef.current.onQuizStroke) {
              // Hanzi Writer supplies points in its 1024-square character space, y-up.
              const coordinate = (value: number) => Math.max(0, Math.min(1000, Math.round(value * 1000 / 1024)))
              strokeRef.current.onQuizStroke(strokeNum, drawnPath.points.map(point => ({
                x: coordinate(point.x), y: coordinate(900 - point.y),
              })), totalMistakes)
            }
          },
          onComplete: (summary) =>
            !cancelled && onCompleteRef.current?.({ totalMistakes: summary.totalMistakes }),
        })
      }
    }).catch(() => { if (!cancelled) strokeRef.current.onLoadError?.() })

    return () => {
      cancelled = true
      writerRef.current?.cancelQuiz()
      writerRef.current?.hideCharacter()
      writerRef.current = null
      el.innerHTML = ''
    }
  }, [char, mode, size, characterData, showOutline, onLoadError])

  return (
    <div className="flex justify-center">
      <div
        className={edgeToEdge ? 'cn-grid-cell relative overflow-hidden' : 'cn-grid-cell relative overflow-hidden !h-auto !w-auto p-2'}
        style={{ width: edgeToEdge ? size : size + 24, height: edgeToEdge ? size : size + 24 }}
      >
        <div ref={targetRef} className="mx-auto" />
      </div>
    </div>
  )
}
