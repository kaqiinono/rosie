'use client'

import { usePracticePulse } from '@rosie/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { EnglishPlanQuizType, QuizQuestion, VocabularyEvidence } from '@rosie/core'
import { PLAN_QUESTION_PROFILES } from '../../utils/englishQuestionTypes'
import { isAcceptedSpelling, isPracticeAnswer } from '../../utils/english-helpers'

export type QuizAttempt = 'first' | 'retry' | 'done'
const CHOICE_FEEDBACK_MS = 300

export interface QuizCommitInfo {
  finalCorrect: boolean
  /** Retain a correct C/D submission so a restored quiz can advance without scoring twice. */
  completedSpelling?: string
  usedRetry: boolean
  usedContextHint?: boolean
  answeredAt?: string
}

export function vocabularyEvidence(
  question: Pick<QuizQuestion, 'word'> & { type: EnglishPlanQuizType },
  result: QuizCommitInfo,
  usedHelp: boolean,
): VocabularyEvidence | undefined {
  const { word, type } = question
  const { skill } = PLAN_QUESTION_PROFILES[type]
  if (!skill) return
  const target = skill === 'spelling' ? word.spellingGroupId : word.practiceSenseId
  if (!word.id || !target) return
  return {
    id: crypto.randomUUID(),
    answeredAt: result.answeredAt,
    wordEntryId: word.id,
    targetId: target,
    skill,
    correct: result.finalCorrect && !result.usedRetry,
    independent: !usedHelp && !result.usedContextHint,
  }
}

export interface QuizRunnerOptions {
  question: (Pick<QuizQuestion, 'word'> & { type: EnglishPlanQuizType }) | null
  /** 单次最终结论（含 retry/补练）回传给 session */
  onCommit: (info: QuizCommitInfo) => void
  /** 用户按"下一题"或自动 advance 时调用 */
  onAdvance: () => void
  /** 答对后的自动切题间隔。 */
  autoAdvanceMs?: number
  pauseAutoAdvance?: boolean
  /** 此题是否允许 retry（默认 true；闪现卡等 rescueRole 应传 false） */
  allowRetry?: boolean
  resumeSpelling?: string
  resumeOutcome?: boolean
  resumeMiss?: { answer: string; final: boolean }
  onMiss?: (miss: { answer: string; final: boolean }) => void
  onContextHint?: () => void
}

export interface QuizRunnerState {
  pulse: ReturnType<typeof usePracticePulse>['pulse']
  attempt: QuizAttempt
  answered: boolean
  showAnswerCard: boolean
  selected: string | null
  spellOk: boolean | null
  wasCorrect: boolean | null
  /** 用户已尝试过的错选项集合，用于在 UI 上置灰 */
  wrongChoices: Set<string>
  showPassageHint: boolean
  openPassageHint: () => void
  closePassageHint: () => void
  showHelp: boolean
  openHelp: () => void
  closeHelp: () => void
  handleMCAnswer: (chosen: string, answer?: string) => void
  handleSpellSubmit: (val: string) => void
  /** SpellTiles 调；reset 输入区给第二次拼 */
  acknowledgeSpellRetry: () => void
  requestAdvance: () => void
}

export function useQuizRunner({
  question,
  onCommit,
  onAdvance,
  autoAdvanceMs = 500,
  pauseAutoAdvance = false,
  allowRetry = true,
  resumeSpelling,
  resumeOutcome,
  resumeMiss,
  onMiss,
  onContextHint,
}: QuizRunnerOptions): QuizRunnerState {
  const { pulse,respond,reset } = usePracticePulse()
  const outcome = resumeOutcome ?? (resumeSpelling ? true : resumeMiss?.final ? false : null)
  const initialAttempt = outcome !== null ? 'done' : resumeMiss ? 'retry' : 'first'
  const [attempt, setAttempt] = useState<QuizAttempt>(initialAttempt)
  const [selected, setSelected] = useState<string | null>(resumeSpelling ?? resumeMiss?.answer ?? null)
  const [spellOk, setSpellOk] = useState<boolean | null>(resumeSpelling ? true : null)
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(outcome)
  const [showingMiss, setShowingMiss] = useState(false)
  const [wrongChoices, setWrongChoices] = useState<Set<string>>(() => new Set(resumeMiss ? [resumeMiss.answer] : []))
  const [showPassageHint, setShowPassageHint] = useState(false)
  const [usedContextHint, setUsedContextHint] = useState(false)
  const [showHelp, setShowHelp] = useState(false)

  const [prevQuestion, setPrevQuestion] = useState(question)
  if (prevQuestion !== question) {
    setPrevQuestion(question)
    if (!question) reset()
    setAttempt(initialAttempt)
    setSelected(resumeSpelling ?? resumeMiss?.answer ?? null)
    setSpellOk(resumeSpelling ? true : null)
    setWasCorrect(outcome)
    setShowingMiss(false)
    setWrongChoices(new Set(resumeMiss ? [resumeMiss.answer] : []))
    setShowPassageHint(false)
    setUsedContextHint(false)
    setShowHelp(false)
  }

  const onCommitRef = useRef(onCommit)
  const onAdvanceRef = useRef(onAdvance)
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    onCommitRef.current = onCommit
  }, [onCommit])
  useEffect(() => {
    onAdvanceRef.current = onAdvance
  }, [onAdvance])

  const answered = attempt === 'done'
  const choice = question && question.type !== 'C' && question.type !== 'D'

  useEffect(() => {
    if (question && answered && wasCorrect === true && !pauseAutoAdvance) {
      advanceTimer.current = setTimeout(() => onAdvanceRef.current(), autoAdvanceMs)
      return () => clearTimeout(advanceTimer.current)
    }
  }, [question, answered, wasCorrect, autoAdvanceMs, pauseAutoAdvance])

  useEffect(() => {
    if (!showingMiss) return
    const timer = setTimeout(() => setShowingMiss(false), CHOICE_FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [showingMiss])

  const finish = useCallback((finalCorrect: boolean, usedRetry: boolean, completedSpelling?: string) => {
    setAttempt('done')
    respond(finalCorrect,usedRetry)
    setWasCorrect(finalCorrect)
    onCommitRef.current({ finalCorrect, usedRetry, usedContextHint, completedSpelling, answeredAt: new Date().toISOString() })
  }, [usedContextHint,respond])

  const handleMCAnswer = useCallback(
    (chosen: string, answer = question?.word.word) => {
      if (!question || attempt === 'done') return
      const correct = isPracticeAnswer(chosen, question, answer)
      setSelected(chosen)
      if (correct) {
        finish(true, attempt === 'retry', question.type === 'D' ? chosen : undefined)
        return
      }
      onMiss?.({ answer: chosen, final: attempt === 'retry' || !allowRetry })
      if (attempt === 'first' && allowRetry) {
        respond(false)
        setWrongChoices((s) => new Set(s).add(chosen))
        setAttempt('retry')
        return
      }
      setWrongChoices((s) => new Set(s).add(chosen))
      if (choice) setShowingMiss(true)
      finish(false, attempt === 'retry')
    },
    [attempt, question, choice, allowRetry, finish, onMiss, respond],
  )

  const handleSpellSubmit = useCallback(
    (val: string) => {
      if (!question || attempt === 'done') return
      setSelected(val)
      const correct = isAcceptedSpelling(val, question.word)
      setSpellOk(correct)
      if (correct) {
        finish(true, attempt === 'retry', val)
        return
      }
      onMiss?.({ answer: val, final: attempt === 'retry' || !allowRetry })
      if (attempt === 'first' && allowRetry) {
        respond(false)
        setAttempt('retry')
        return
      }
      finish(false, attempt === 'retry')
    },
    [attempt, question, allowRetry, finish, onMiss, respond],
  )

  const acknowledgeSpellRetry = useCallback(() => {
    setSpellOk(null)
  }, [])

  const requestAdvance = useCallback(() => {
    clearTimeout(advanceTimer.current)
    onAdvanceRef.current()
  }, [])

  const openPassageHint = useCallback(() => {
    onContextHint?.()
    setUsedContextHint(true)
    setShowPassageHint(true)
  }, [onContextHint])
  const closePassageHint = useCallback(() => setShowPassageHint(false), [])
  const openHelp = useCallback(() => setShowHelp(true), [])
  const closeHelp = useCallback(() => setShowHelp(false), [])

  return {
    pulse,
    attempt,
    answered,
    showAnswerCard: answered && wasCorrect === false && !showingMiss,
    selected,
    spellOk,
    wasCorrect,
    wrongChoices,
    showPassageHint,
    openPassageHint,
    closePassageHint,
    showHelp,
    openHelp,
    closeHelp,
    handleMCAnswer,
    handleSpellSubmit,
    acknowledgeSpellRetry,
    requestAdvance,
  }
}
