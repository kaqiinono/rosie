'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Problem } from '@rosie/core'
import { useAuth } from '@rosie/core'
import type { ScratchObject } from './scratch-pad-types'
import type { ScratchSessionMode } from '@rosie/math-kit/hooks/math-scratch-types'
import {
  ensureInProgressAttempt,
  fetchAttemptCanvas,
  fetchPracticeAttempt,
  updateAttemptProgress,
} from '@rosie/math-kit/utils/math-scratch-db'
import { submitPracticeAttempt } from '@rosie/math-kit/utils/submitPracticeAttempt'
import ScratchPadOverlay from './ScratchPadOverlay'

type ScratchItem = {
  problem: Problem
  section: string
}

type ScratchPadSessionProps = {
  problems?: Problem[]
  items?: ScratchItem[]
  initialIndex?: number
  controlledIndex?: number
  section?: string
  mode?: ScratchSessionMode
  paperId?: string | null
  /** Controlled in-progress attempt id (practice/quiz write). */
  attemptId?: string | null
  onAttemptId?: (id: string) => void
  /** Readonly historical attempt (replaces legacy view-draft paths). */
  viewAttemptId?: string | null
  showCanvas?: boolean
  blankCanvasOnLoad?: boolean
  disableEdgeNav?: boolean
  embedded?: boolean
  planPractice?: boolean
  closeRef?: React.RefObject<(() => void) | null>
  onDontKnow?: () => void
  /** When true, toolbar shows「结束」instead of「完成」(caller owns onClose meaning). */
  closeEndsSession?: boolean
  onClose: () => void
  onSolve?: (problemId: string, attemptId?: string) => void | Promise<void>
  onWrong?: (problemId: string) => void
  onResolved?: (problemId: string) => void | Promise<void>
  onAnswerCorrect?: () => void
}

function resolveItems(
  problems: Problem[] | undefined,
  items: ScratchItem[] | undefined,
  section: string,
): ScratchItem[] {
  if (items && items.length > 0) return items
  return (problems ?? []).map((problem) => ({ problem, section }))
}

export default function ScratchPadSession(props: ScratchPadSessionProps) {
  const { user } = useAuth()
  const items = resolveItems(props.problems, props.items, props.section ?? 'lesson')
  const [internalIndex, setIndex] = useState(props.initialIndex ?? 0)
  const index = props.controlledIndex ?? internalIndex
  const item = items[index]
  const key = JSON.stringify([user?.id, item?.problem.id, item?.section, props.paperId,
    props.viewAttemptId, props.mode, props.blankCanvasOnLoad])
  return <ScratchPadItem key={key} {...props} items={items} index={index} setIndex={setIndex} />
}

function ScratchPadItem({
  items,
  index,
  setIndex,
  controlledIndex,
  section = 'lesson',
  mode = 'practice',
  paperId = null,
  attemptId: attemptIdProp = null,
  onAttemptId,
  viewAttemptId = null,
  showCanvas: showCanvasInitial = true,
  blankCanvasOnLoad = false,
  disableEdgeNav = false,
  embedded = false,
  planPractice = false,
  closeRef,
  onDontKnow,
  closeEndsSession = false,
  onClose,
  onSolve,
  onWrong,
  onResolved,
  onAnswerCorrect,
}: ScratchPadSessionProps & { items: ScratchItem[]; index: number; setIndex: (index: number) => void }) {
  const { user } = useAuth()
  const queueControlled = controlledIndex !== undefined
  const [objects, setObjects] = useState<ScratchObject[]>([])
  const [answerDraft, setAnswerDraft] = useState<unknown>(null)
  const [showCanvas, setShowCanvas] = useState(showCanvasInitial)
  const [attemptRefresh, setAttemptRefresh] = useState(0)
  const [loadedAttempt, setLoadedAttempt] = useState<string | null>()
  const persistTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const submitting = useRef(false)
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const objectsRef = useRef<ScratchObject[]>([])
  const activeAttemptIdRef = useRef<string | null>(attemptIdProp)
  const answerDraftRef = useRef<unknown>(null)

  const item = items[index]
  const problem = item?.problem
  const itemSection = item?.section ?? section
  const readOnly = mode === 'readonly'

  const userId = user?.id
  const problemId = problem?.id
  const activeQuestion = useRef(0)
  useEffect(() => {
    activeQuestion.current++
  }, [problemId, index])
  const needsLoad = !!problemId && !!userId && !blankCanvasOnLoad && (!readOnly || !!viewAttemptId || !!attemptIdProp)
  const loading = needsLoad && loadedAttempt !== attemptIdProp

  useEffect(() => {
    if (attemptIdProp) activeAttemptIdRef.current = attemptIdProp
  }, [attemptIdProp])

  useEffect(() => {
    if (!needsLoad || !userId || !problemId) return
    let cancelled = false
    void (async () => {
      if (viewAttemptId && readOnly) {
        const [loaded, attempt] = await Promise.all([
          fetchAttemptCanvas(viewAttemptId),
          fetchPracticeAttempt(viewAttemptId),
        ])
        if (cancelled) return
        objectsRef.current = loaded
        setObjects(loaded)
        setAnswerDraft(attempt?.answerSnapshot ?? null)
        answerDraftRef.current = attempt?.answerSnapshot ?? null
        setShowCanvas(loaded.length > 0)
        setLoadedAttempt(attemptIdProp)
        return
      }

      const controlledId = attemptIdProp ?? activeAttemptIdRef.current
      if (controlledId) {
        const attempt = await fetchPracticeAttempt(controlledId)
        if (cancelled) return
        if (attempt && attempt.problemId === problemId && (attempt.status === 'in_progress' || readOnly)) {
          const loaded = attempt.objects.length > 0 ? attempt.objects : await fetchAttemptCanvas(controlledId)
          if (cancelled) return
          objectsRef.current = loaded
          setObjects(loaded)
          setAnswerDraft(attempt.answerSnapshot)
          answerDraftRef.current = attempt.answerSnapshot
          setShowCanvas(true)
          setLoadedAttempt(attemptIdProp)
          return
        }
        if (attempt && attempt.problemId !== problemId) {
          activeAttemptIdRef.current = null
        }
      }

      if (readOnly) {
        objectsRef.current = []
        answerDraftRef.current = null
        setObjects([])
        setAnswerDraft(null)
        setShowCanvas(showCanvasInitial)
        setLoadedAttempt(attemptIdProp)
        return
      }

      const attempt = await ensureInProgressAttempt(userId, problemId, itemSection, paperId)
      if (cancelled) return
      activeAttemptIdRef.current = attempt.id
      onAttemptId?.(attempt.id)
      const loaded = attempt.objects.length > 0 ? attempt.objects : []
      objectsRef.current = loaded
      setObjects(loaded)
      setAnswerDraft(attempt.answerSnapshot)
      answerDraftRef.current = attempt.answerSnapshot
      setShowCanvas(true)
      setLoadedAttempt(attemptIdProp)
    })()
    return () => { cancelled = true }
  }, [
    problemId,
    userId,
    paperId,
    needsLoad,
    viewAttemptId,
    readOnly,
    itemSection,
    attemptIdProp,
    showCanvasInitial,
    onAttemptId,
  ])

  const ensureAttemptId = useCallback(async (): Promise<string | null> => {
    if (!userId || !problemId || readOnly) return null
    if (activeAttemptIdRef.current) return activeAttemptIdRef.current
    const attempt = await ensureInProgressAttempt(userId, problemId, itemSection, paperId)
    activeAttemptIdRef.current = attempt.id
    onAttemptId?.(attempt.id)
    return attempt.id
  }, [userId, problemId, readOnly, itemSection, paperId, onAttemptId])

  const cancelPendingSave = useCallback(() => {
    if (persistTimer.current !== null) clearTimeout(persistTimer.current)
    persistTimer.current = null
  }, [])

  const flushCurrent = useCallback((objects = objectsRef.current) => {
    if (readOnly || (!activeAttemptIdRef.current && persistTimer.current === null)) return
    cancelPendingSave()
    const answer = answerDraftRef.current
    void ensureAttemptId()
      .then((id) => id ? updateAttemptProgress(id, objects, answer) : undefined)
      .catch(() => {})
  }, [readOnly, cancelPendingSave, ensureAttemptId])

  const scheduleSave = useCallback(() => {
    if (!userId || !problemId || readOnly) return
    cancelPendingSave()
    persistTimer.current = setTimeout(() => flushCurrent(), 500)
  }, [userId, problemId, readOnly, cancelPendingSave, flushCurrent])

  // The enclosing practice queue can also close the canvas via its own header.
  useEffect(() => () => {
    if (persistTimer.current !== null) flushCurrent()
  }, [flushCurrent])

  const flushAndGo = useCallback(
    (nextIndex: number) => {
      flushCurrent()
      if (!queueControlled) setIndex(nextIndex)
    },
    [flushCurrent, queueControlled, setIndex],
  )

  const handleObjectsChange = useCallback(
    (next: ScratchObject[]) => {
      objectsRef.current = next
      setObjects(next)
      scheduleSave()
    },
    [scheduleSave],
  )

  const handleAnswerDraftChange = useCallback(
    (snapshot: unknown) => {
      setAnswerDraft(snapshot)
      answerDraftRef.current = snapshot
      scheduleSave()
    },
    [scheduleSave],
  )

  const handleSubmitResult = useCallback(
    async (correct: boolean | 'dont_know', snapshot: unknown, canvasObjects?: ScratchObject[]) => {
      if (!user || !problem || mode !== 'practice' || submitting.current) return
      const question = activeQuestion.current
      const started = Date.now()
      submitting.current = true
      // The submission includes the current draft. A delayed save could open a new attempt.
      cancelPendingSave()
      const snapshotObjects = canvasObjects ?? objectsRef.current
      let savedAttemptId: string
      try {
        const attemptId = await ensureAttemptId()
        const saved = await submitPracticeAttempt({
          userId: user.id,
          problem,
          section: itemSection,
          result: correct === 'dont_know' ? 'dont_know' : correct ? 'correct' : 'wrong',
          objects: snapshotObjects,
          answerSnapshot: snapshot,
          paperId,
          attemptId,
        })
        savedAttemptId = saved.attemptId
        if (correct === true && (onAnswerCorrect || (!queueControlled && index < items.length - 1))) {
          const remaining = 500 - (Date.now() - started)
          if (remaining > 0) await new Promise(resolve => window.setTimeout(resolve, remaining))
        }
      } catch (error) {
        scheduleSave()
        throw error
      } finally {
        submitting.current = false
      }
      if (question !== activeQuestion.current || !mounted.current) return
      activeAttemptIdRef.current = null
      if (correct === 'dont_know') {
        onDontKnow?.()
        return
      }
      setAttemptRefresh((n) => n + 1)
      if (correct) {
        await onSolve?.(problem.id, paperId ? undefined : savedAttemptId)
        await onResolved?.(problem.id)
        objectsRef.current = []
        setObjects([])
        setAnswerDraft(null)
        answerDraftRef.current = null
        if (onAnswerCorrect) {
          await onAnswerCorrect()
        } else if (!queueControlled && index < items.length - 1) {
          flushAndGo(index + 1)
        }
      } else {
        onWrong?.(problem.id)
      }
    },
    [
      user,
      problem,
      mode,
      itemSection,
      paperId,
      index,
      items.length,
      onSolve,
      onWrong,
      onDontKnow,
      onResolved,
      onAnswerCorrect,
      queueControlled,
      flushAndGo,
      ensureAttemptId,
      cancelPendingSave,
      scheduleSave,
    ],
  )

  const handleClose = useCallback(
    (canvasObjects?: ScratchObject[]) => {
      flushCurrent(canvasObjects)
      onClose()
    },
    [flushCurrent, onClose],
  )

  if (!problem || items.length === 0) return null

  if (loading) {
    return (
      <div
        className={
          embedded
            ? 'absolute inset-0 flex items-center justify-center bg-[#fafafa]'
            : 'fixed inset-0 z-[100] flex items-center justify-center bg-[#fafafa]'
        }
      >
        <span className="text-sm text-slate-400">加载草稿…</span>
      </div>
    )
  }

  const showEdgeNav =
    !disableEdgeNav &&
    !queueControlled &&
    items.length > 1 &&
    !onAnswerCorrect

  return (
    <ScratchPadOverlay
      problem={problem}
      initialObjects={objects}
      showCanvas={showCanvas}
      questionExpandedDefault
      mode={mode}
      section={itemSection}
      attemptRefreshKey={attemptRefresh}
      answerDraft={answerDraft}
      embedded={embedded}
      planPractice={planPractice}
      closeRef={closeRef}
      onDontKnow={onDontKnow ? (objects) => handleSubmitResult('dont_know', null, objects) : undefined}
      closeLabel={closeEndsSession ? '结束' : '完成'}
      onObjectsChange={handleObjectsChange}
      onAnswerDraftChange={handleAnswerDraftChange}
      onSubmitResult={mode === 'practice' ? handleSubmitResult : undefined}
      onClose={handleClose}
      edgeNav={
        showEdgeNav
          ? {
              hasPrev: index > 0,
              hasNext: index < items.length - 1,
              positionLabel: `${index + 1} / ${items.length}`,
              onPrev: () => void flushAndGo(index - 1),
              onNext: () => void flushAndGo(index + 1),
            }
          : undefined
      }
    />
  )
}
