'use client'

import { useCallback, useEffect, useState } from 'react'
import clsx from 'clsx'
import { parseBlankDisplay } from '../../utils/chinese-blank-display'

type QuizBlankSize = 'lg' | 'md'
type QuizBlankAlign = 'center' | 'start'

interface QuizBlankSentenceProps {
  display: string
  selection?: string
  size?: QuizBlankSize
  align?: QuizBlankAlign
  className?: string
}

export function BlankSlot({ charCount, value, label }: { charCount: number; value?: string; label?: string }) {
  return (
    <span
      className="mx-[0.12em] inline-block max-w-full border-b-2 border-dashed border-orange-500 text-center align-baseline font-bold leading-tight text-orange-800"
      style={{ minWidth: `min(100%, ${charCount * 1.15 + 0.45}em)` }}
      aria-label={value ? undefined : label ?? `${charCount}字空格`}
      role={value ? undefined : 'img'}
    >
      {value || '\u00a0'}
    </span>
  )
}

export function QuizBlankText({ display, selection }: Pick<QuizBlankSentenceProps, 'display' | 'selection'>) {
  if (!display.includes('□')) return <>{display}</>
  const segments = parseBlankDisplay(display)
  const count = segments.filter(seg => seg.kind === 'blank').length
  const values = count === 1 ? [selection] : selection?.split(/[、　]/u)
  let slot = 0
  return <span className="whitespace-pre-wrap" aria-live="polite">
    {segments.map((seg, index) => seg.kind === 'text'
      ? seg.text
      : <BlankSlot key={index} charCount={seg.charCount} value={values?.length === count ? values[slot++] : undefined} />)}
  </span>
}

/** Let a completed word remain visible briefly in quizzes that advance automatically. */
export function useBlankPreview(questionId?: string) {
  const [preview, setPreview] = useState<{ id?: string; value: string; advance: () => void }>()
  const show = useCallback((value: string, advance: () => void) => {
    setPreview({ id: questionId, value, advance })
  }, [questionId])
  useEffect(() => {
    if (!preview || preview.id !== questionId) return
    const timer = window.setTimeout(() => {
      setPreview(undefined)
      preview.advance()
    }, 400)
    return () => window.clearTimeout(timer)
  }, [preview, questionId])
  return { value: preview?.id === questionId ? preview?.value : undefined, show }
}

export default function QuizBlankSentence({
  display,
  selection,
  size = 'lg',
  align = 'center',
  className,
}: QuizBlankSentenceProps) {
  return (
    <p
      className={clsx(
        'cn-blank-sentence text-text-primary',
        align === 'start' ? 'text-left' : 'text-center',
        size === 'lg' ? 'cn-blank-sentence--lg' : 'cn-blank-sentence--md',
        className,
      )}
    >
      <QuizBlankText display={display} selection={selection} />
    </p>
  )
}
