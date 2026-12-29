'use client'

import { FavoriteButton } from '../favorites/FavoriteButton'
import { specialFavorite } from '../favorites/questions'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { ArrowIcon, LoadingOverlay, PracticeScore, StickerCard } from '@rosie/ui'
import { Button, Progress } from '@rosie/ui/themes'
import type { ChineseBookSlug } from '../utils/chinese-books'
import type { PoemEntry } from '../utils/g1b/types'
import PracticeBoard from './PracticeBoard'
import type { SpecialScope } from './selection'
import type { GradedCell, RecitationTarget, SpecialAttempt, SpecialCell } from './types'
import { canAdvanceWriting, readAutoAdvance, useSpecialRequests } from './useSpecialRequests'

type Props = {
  book: ChineseBookSlug
  unit: number
  target: RecitationTarget
  poem?: PoemEntry
  onComplete?: (score: number | null) => void
  nextLabel?: string
}

export default function RecitationPractice({ book, unit, target, ...props }: Props) {
  const { user, loading } = useAuth()
  if (!user) return <p role="status">{loading ? '正在读取账号…' : '请登录后再练习。'}</p>
  const scope: SpecialScope = {
    book, units: [unit], kinds: ['poemId' in target ? 'poem' : 'accumulation'],
    recitation: target, order: 'lesson', skipPracticed: false,
  }
  return <RecitationSession key={JSON.stringify([user.id, scope])} owner={user.id} scope={scope} {...props} />
}

type Outcome = GradedCell['outcome']

// A roadmap phase still counts one poem or one textbook item, regardless of its number of blanks.
function itemScore(outcomes: Outcome[]) {
  if (outcomes.includes('pending')) return null
  const correct = outcomes.filter(value => value === 'correct').length
  const total = correct + outcomes.filter(value => value === 'incorrect').length
  return total ? Math.round(correct / total * 100) : null
}

function RecitationSession({ owner, scope, poem, onComplete, nextLabel = '完成' }:
  Pick<Props, 'poem' | 'onComplete' | 'nextLabel'> & { owner: string; scope: SpecialScope }) {
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const { reserve, save } = useSpecialRequests(owner, scope, attempt)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refiningId, setRefiningId] = useState<string>()
  const [paused, setPaused] = useState(false)
  const [finished, setFinished] = useState(false)
  const [gradesById, setGrades] = useState<Record<string, Outcome[]>>({})
  const outcomes = Object.values(gradesById).flat()
  const started = useRef(false)
  const locked = useRef(false)
  const submitted = useRef<string | null>(null)
  const top = useRef<HTMLDivElement>(null)

  const open = useCallback(async (restart = false) => {
    if (locked.current) return
    locked.current = true
    submitted.current = null
    setPaused(false)
    setBusy(true)
    setError('')
    try {
      const next = await reserve(restart)
      if (next.attempt) {
        if (restart) setGrades({})
        setFinished(false)
        setAttempt(next.attempt)
      } else if (next.exhausted && attempt?.cells) {
        setFinished(true)
      } else {
        setError('这组内容暂时无法练习。')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '暂时无法读取题目，请重试。')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }, [attempt, reserve])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void open()
  }, [open])

  useEffect(() => {
    const board = top.current
    if (board && board.getBoundingClientRect().top < 0) board.scrollIntoView({ block: 'start' })
  }, [attempt?.id])

  async function submit(prepareCells: () => Promise<SpecialCell[]>) {
    if (!attempt || locked.current) return
    locked.current = true
    setBusy(true)
    try {
      const { attempt: saved, grading } = await save(attempt, prepareCells)
      const grades = saved.cells?.map(cell => cell.outcome) ?? []
      setGrades(previous => ({ ...previous, [saved.id]: grades }))
      if (grades.includes('pending')) setRefiningId(saved.id)
      void grading.then(cells => {
        setRefiningId(id => id === saved.id ? undefined : id)
        if (!cells) return
        setGrades(previous => previous[saved.id] ? { ...previous, [saved.id]: cells.map(cell => cell.outcome) } : previous)
        setAttempt(previous => previous?.id === saved.id ? { ...previous, cells } : previous)
      })
      submitted.current = saved.id
      setAttempt(saved)
      setFinished(!!saved.progress && saved.progress.total > 0 && saved.progress.completed === saved.progress.total)
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    if (paused || !attempt || submitted.current !== attempt.id || busy || error || finished ||
        !readAutoAdvance(owner) || !canAdvanceWriting(attempt.cells)) return
    const timer = window.setTimeout(() => {
      if (submitted.current === attempt.id) void open()
    }, 500)
    return () => window.clearTimeout(timer)
  }, [attempt, busy, error, finished, open, owner, paused])

  function advance() {
    if (locked.current || !attempt?.cells) return
    if (finished && onComplete) {
      locked.current = true
      onComplete(itemScore(outcomes))
    } else {
      void open(finished)
    }
  }

  if (!attempt) {
    return error ? (
      <StickerCard role="alert" tone="warning" className="space-y-3">
        <p>{error}</p>
        <Button color="orange" variant="soft" onClick={() => void open()}>重试</Button>
      </StickerCard>
    ) : <div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div>
  }

  const { progress, cells } = attempt
  const refining = refiningId === attempt.id
  const pending = !refining && !poem && (finished ? outcomes : cells?.map(cell => cell.outcome) ?? []).includes('pending')
  const status = error || (!cells ? '正在保存笔迹…' : refining ? '正在核对笔迹…' : finished ? '本次默写完成' : '')
  const measure = poem ? '行' : '题'
  const next = finished ? onComplete ? nextLabel : '再练一次' : poem ? '下一行' : '下一题'
  const writingPoem = poem && !cells
  return (
    <div ref={top} className={`mx-auto w-full scroll-mt-24 space-y-3 ${writingPoem ? '' : 'max-w-5xl'}`}>
      {finished && <PracticeScore unit="字" correct={outcomes.filter(value => value === 'correct').length}
        graded={outcomes.filter(value => value === 'correct' || value === 'incorrect').length}
        pending={outcomes.filter(value => value === 'pending').length} />}
      {!writingPoem && progress && progress.total > 1 && (
        <div className="mx-auto flex max-w-3xl items-center gap-3 text-sm font-bold text-text-secondary">
          <span className="shrink-0 tabular-nums" role="status">
            已完成 {progress.completed} / {progress.total} {measure}
          </span>
          <Progress color={poem ? 'violet' : 'teal'} size="2" radius="full" value={progress.completed}
            max={progress.total} aria-label="默写进度" className="flex-1" />
        </div>
      )}
      <div className="mb-2 flex justify-end"><FavoriteButton question={specialFavorite(scope.book, attempt)} /></div>
      <PracticeBoard target={{ owner, id: attempt.id, draft: attempt.draft }} question={attempt.question} poem={poem} graded={cells ? attempt : undefined}
        refining={refining} onCompare={() => setPaused(true)} disabled={busy} onSubmit={submit}
        reviewFooter={(
          <div className={poem ? 'ml-auto flex flex-wrap items-center gap-3' : 'flex flex-wrap items-center gap-3 border-t border-kid-line pt-3'}>
            {(status || pending) && <div className="text-sm font-bold text-text-secondary" role="status">
              {status}
              {pending && <p>有字待批，可在「专项 → 家长批改」中查看。</p>}
            </div>}
            <Button color="orange" size="3" className="ml-auto min-h-11 shrink-0" disabled={!cells || busy || (!!onComplete && refining)}
              loading={busy} onClick={advance}>
              {error ? '重试' : next} <ArrowIcon size={18} />
            </Button>
          </div>
        )} />
    </div>
  )
}
