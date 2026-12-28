'use client'

import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import type { QuizQuestion, QuizType, VocabularyEvidence, WordEntry, WordPracticeResult } from '@rosie/core'
import {
  buildQuizOptions,
  buildQuizQuestions,
  buildReinforcementQuestions,
  buildWrongAnswerReinforcement,
  wordKey,
} from '../../utils/english-helpers'
import { fromStoredQuizType, toStoredQuizType } from '../../utils/englishQuizCodec'
import { questionStars } from '../../utils/englishQuestionTypes'
import { createRoundStars } from '../../utils/roundStars'
import { getWordMasteryLevel } from '@rosie/core'
import QuizQuestionBody from './QuizQuestionBody'
import { useQuizRunner } from './useQuizRunner'
import { vocabularyEvidence, type QuizCommitInfo } from './useQuizRunner'
import MasteryStatusPanel from './MasteryStatusPanel'
import StudyPhase from './StudyPhase'
import DoneSummary from './DoneSummary'
import { useWordsContext } from '../../WordsContext'
import { useImmersive } from '@rosie/core'
import { useStarHud } from '@rosie/rewards'
import { Button } from '@rosie/ui/themes'

interface OldReviewSessionProps {
  words: WordEntry[] // pre-computed due words, ordered by urgency
  vocab: WordEntry[] // full vocab for quiz distractors
  onBack: () => void
}

type Phase = 'study' | 'quiz' | 'done'

interface OldReviewSnapshot<T = QuizType> {
  version: 1
  rewardRoundId?: string
  starsAwarded?: number
  phase: 'study' | 'quiz'
  studyIdx: number
  wordKeys: string[]
  quizQs: { key: string; type: T }[]
  curQ: number
  completedSpelling?: string
  quizResults: { key: string; correct: boolean; answeredAt?: string; evidence?: VocabularyEvidence }[]
}

function loadOldReviewSnapshot(storageKey: string | null): OldReviewSnapshot | null {
  if (!storageKey || typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return null
    const snap = JSON.parse(raw) as OldReviewSnapshot<unknown>
    if (snap.version !== 1) return null
    if (snap.completedSpelling !== undefined && typeof snap.completedSpelling !== 'string') return null
    if (snap.phase !== 'study' && snap.phase !== 'quiz') return null
    return {
      ...snap,
      quizQs: snap.quizQs.map(({ key, type }) => ({ key, type: fromStoredQuizType(type) })),
    }
  } catch {
    return null
  }
}

export default function OldReviewSession({ words, vocab, onBack }: OldReviewSessionProps) {
  const { user, masteryMap, recordBatch, practiceButtonStyle } = useWordsContext()
  const storageKey = user ? `old_review_session:${user.id}` : null
  const { isImmersive, setIsImmersive } = useImmersive()
  const { awardStars } = useStarHud()

  // Read sessionStorage exactly once via a lazy-init state (immutable after mount)
  const [snap0] = useState(() => loadOldReviewSnapshot(storageKey))
  const round = useRef(createRoundStars(snap0?.starsAwarded, snap0?.rewardRoundId))
  const [confirmed, setConfirmed] = useState(snap0?.starsAwarded ?? 0)
  const [earned, setEarned] = useState(0)
  const hydrationDone = useRef(false)

  const [phase, setPhase] = useState<Phase>(() => snap0?.phase ?? 'study')
  const [studyIdx, setStudyIdx] = useState(() => snap0?.studyIdx ?? 0)
  const [studyDefOnly, setStudyDefOnly] = useState(false)

  // Session words are stored as keys so they're vocab-independent (persistence
  // never corrupts mid-load). Snapshot takes precedence over `words` prop so an
  // interrupted session resumes with the exact same word list.
  const [sessionWordKeys] = useState<string[]>(() => snap0?.wordKeys ?? words.map(wordKey))
  const sessionWords = useMemo<WordEntry[]>(
    () =>
      sessionWordKeys
        .map((k) => vocab.find((w) => wordKey(w) === k))
        .filter((w): w is WordEntry => w !== undefined),
    [sessionWordKeys, vocab],
  )

  const [quizQKeys, setQuizQKeys] = useState<OldReviewSnapshot['quizQs']>(
    () => snap0?.quizQs ?? [],
  )
  const quizQs = useMemo<QuizQuestion[]>(
    () =>
      quizQKeys
        .map(({ key, type }) => {
          const entry = vocab.find((w) => wordKey(w) === key)
          return entry ? { word: entry, type } : null
        })
        .filter((q): q is QuizQuestion => q !== null),
    [quizQKeys, vocab],
  )

  const [curQ, setCurQ] = useState(() => snap0?.curQ ?? 0)
  const [completedSpelling, setCompletedSpelling] = useState(snap0?.completedSpelling)
  const [score, setScore] = useState(() => snap0?.quizResults.filter((r) => r.correct).length ?? 0)
  const quizResultBuffer = useRef<WordPracticeResult[]>([])
  const [helpClicks, setHelpClicks] = useState<Record<string, number>>({})
  const [reinforcementAppended, setReinforcementAppended] = useState(false)

  // One-time: hydrate quizResultBuffer + activate immersive mode after vocab is loaded
  useEffect(() => {
    if (hydrationDone.current || !snap0 || !vocab.length) return
    hydrationDone.current = true
    quizResultBuffer.current = snap0.quizResults
      .map<WordPracticeResult | null>(({ key, correct, answeredAt, evidence }) => {
        const entry = vocab.find((w) => wordKey(w) === key)
        return entry ? { entry, correct, answeredAt, evidence } : null
      })
      .filter((r): r is WordPracticeResult => r !== null)
    setIsImmersive(true)
  }, [snap0, vocab, setIsImmersive])

  // Persist active session to sessionStorage on every relevant state change.
  // Cleared on 'done' or voluntary exit (flushAndBack); accidental exit keeps it.
  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') return
    if (phase === 'done') {
      try {
        sessionStorage.removeItem(storageKey)
      } catch {
        /* noop */
      }
      return
    }
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({
          version: 1,
          rewardRoundId: round.current.id,
          starsAwarded: confirmed,
          phase,
          studyIdx,
          wordKeys: sessionWordKeys,
          quizQs: quizQKeys.map(({ key, type }) => ({ key, type: toStoredQuizType(type) })),
          curQ,
          completedSpelling,
          quizResults: quizResultBuffer.current
            .slice(0, curQ + (completedSpelling ? 1 : 0))
            .map(({ entry, correct, answeredAt, evidence }) => ({ key: wordKey(entry), correct, answeredAt, evidence })),
        } satisfies OldReviewSnapshot<ReturnType<typeof toStoredQuizType>>),
      )
    } catch {
      /* noop */
    }
  }, [phase, studyIdx, sessionWordKeys, quizQKeys, curQ, completedSpelling, storageKey, confirmed])

  // Flush any accumulated quiz results and exit — called on every exit path
  const flushAndBack = useCallback(() => {
    if (quizResultBuffer.current.length > 0) {
      recordBatch(quizResultBuffer.current)
      quizResultBuffer.current = []
    }
    try {
      if (storageKey) sessionStorage.removeItem(storageKey)
    } catch {
      /* noop */
    }
    setIsImmersive(false)
    onBack()
  }, [recordBatch, setIsImmersive, onBack, storageKey])

  const startQuiz = useCallback(() => {
    const qs = buildQuizQuestions(sessionWords, ['A', 'B', 'C'], Date.now())
    round.current = createRoundStars()
    setConfirmed(0)
    setEarned(0)
    quizResultBuffer.current = []
    setQuizQKeys(qs.map((q) => ({ key: wordKey(q.word), type: q.type })))
    setCurQ(0)
    setScore(0)
    setHelpClicks({})
    setReinforcementAppended(false)
    setPhase('quiz')
  }, [sessionWords])

  const handleAnswer = useCallback(
    (info: QuizCommitInfo) => {
      setCompletedSpelling(info.completedSpelling)
      if (info.finalCorrect) setScore((s) => s + 1)
      const q = quizQs[curQ]
      if (q) {
        quizResultBuffer.current.push({
          entry: q.word,
          correct: info.finalCorrect,
          answeredAt: info.answeredAt,
          evidence: vocabularyEvidence(q, info, (helpClicks[wordKey(q.word)] ?? 0) > 0),
        })
        if (info.finalCorrect) {
          const amount = questionStars(q.type)
          const current = round.current
          current.track(amount, awardStars('red', amount, {
            soundOnly: true, operationId: `review:${current.id}:${curQ}`,
          }), total => {
            if (current === round.current) setConfirmed(total)
          })
        }
      }
    },
    [quizQs, curQ, awardStars, helpClicks],
  )

  const nextQ = useCallback(() => {
    setCompletedSpelling(undefined)
    const next = curQ + 1
    if (next < quizQs.length) {
      setCurQ(next)
      return
    }
    // End of main pass — append reinforcement before finishing:
    //  1) letter-reveal help words (Type-C drill), and
    //  2) 错题补练: words missed even after the gentle retry, re-drilled in their
    //     original type (deduped against the help set). quizQKeys only carries
    //     {key,type}, so the Type-C half-reveal hint is dropped here by design.
    if (!reinforcementAppended || Object.values(helpClicks).some((count) => count > 0)) {
      const helpExtras = Object.values(helpClicks).some((c) => c > 0)
        ? buildReinforcementQuestions(helpClicks, vocab, wordKey, Date.now())
        : []
      const typeByKey = new Map<string, QuizType>()
      for (const q of quizQs) {
        const k = wordKey(q.word)
        if (!typeByKey.has(k)) typeByKey.set(k, q.type)
      }
      const seen = new Set<string>()
      const wrongItems: { entry: WordEntry; type: QuizType }[] = []
      for (const r of quizResultBuffer.current) {
        if (r.correct) continue
        const k = wordKey(r.entry)
        if (seen.has(k) || (helpClicks[k] ?? 0) > 0) continue
        const t = typeByKey.get(k)
        if (!t) continue
        seen.add(k)
        wrongItems.push({ entry: r.entry, type: t })
      }
      const wrongExtras = reinforcementAppended
        ? []
        : buildWrongAnswerReinforcement(wrongItems, Date.now() + 7)
      const extras = [...helpExtras, ...wrongExtras]
      if (extras.length > 0) {
        setQuizQKeys((prev) => [
          ...prev,
          ...extras.map((q) => ({ key: wordKey(q.word), type: q.type })),
        ])
        setHelpClicks({})
        setReinforcementAppended(true)
        setCurQ(next)
        return
      }
    }
    recordBatch(quizResultBuffer.current)
    quizResultBuffer.current = []
    const completed = round.current
    void completed.settled().then(total => {
      if (round.current === completed) setEarned(total)
    })
    setPhase('done')
  }, [curQ, quizQs, helpClicks, reinforcementAppended, vocab, recordBatch])

  const handleHelpReveal = useCallback(() => {
    const q = quizQs[curQ]
    if (!q) return
    const k = wordKey(q.word)
    setHelpClicks((prev) => ({ ...prev, [k]: 1 }))
  }, [quizQs, curQ])

  const currentQuestion = quizQs[curQ] ?? null

  const quizOptions = useMemo(() => {
    if (!currentQuestion) return []
    const seed = curQ * 997 + quizQs.length
    return buildQuizOptions(currentQuestion.word, vocab, seed)
  }, [currentQuestion, curQ, quizQs.length, vocab])

  const runner = useQuizRunner({
    question: currentQuestion,
    pauseAutoAdvance: phase !== 'quiz',
    onCommit: handleAnswer,
    onAdvance: nextQ,
    resumeSpelling: completedSpelling,
  })

  const total = sessionWords.length

  // ── STUDY ────────────────────────────────────────────────────────────────
  if (phase === 'study') {
    const w = sessionWords[studyIdx]
    if (!w) return null
    return (
      <StudyPhase
        entry={w}
        currentIdx={studyIdx}
        totalCount={total}
        title="📖 旧词复习"
        studyDefOnly={studyDefOnly}
        onStudyDefOnlyChange={setStudyDefOnly}
        isImmersive={isImmersive}
        onExitImmersive={() => setIsImmersive(false)}
        progressColorClass="bg-[#a855f7]"
        nextButtonColor="violet"
        wordBadge={
          <span className="rounded-full border border-[rgba(167,139,250,.3)] bg-[rgba(167,139,250,.2)] px-2 py-0.5 text-[.6rem] font-extrabold tracking-wider text-[#c4b5fd] uppercase">
            旧词复习
          </span>
        }
        onBack={flushAndBack}
        onPrev={() => setStudyIdx(studyIdx - 1)}
        onNext={() => setStudyIdx(studyIdx + 1)}
        onComplete={() => {
          setIsImmersive(true)
          if (quizQKeys.length > 0) {
            setPhase('quiz')
          } else {
            startQuiz()
          }
        }}
        completeButtonText={quizQKeys.length > 0 ? '继续测试 →' : '✅ 开始测试 →'}
      />
    )
  }

  // ── QUIZ ─────────────────────────────────────────────────────────────────
  if (phase === 'quiz' && currentQuestion) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-5">
        <div className="mb-2 flex items-center gap-3 py-3">
          <Button
            onClick={() => setPhase('study')}
            variant="outline"
            color="gray"
            size="2"
            className="shrink-0"
          >
            ← 回到记忆
          </Button>
          <div className="font-fredoka text-[1.1rem] text-[var(--wm-text)]">✏️ 旧词测试</div>
          <Button
            onClick={flushAndBack}
            variant="outline"
            color="gray"
            size="2"
            className="ml-auto shrink-0"
          >
            退出复习
          </Button>
        </div>
        <QuizQuestionBody
          question={currentQuestion}
          spellButtonStyle={practiceButtonStyle}
          sessionMoons={confirmed}
          options={quizOptions}
          score={score}
          total={quizQs.length}
          runner={runner}
          questionKey={curQ}
          onHelpReveal={handleHelpReveal}
          onMagicReveal={handleHelpReveal}
        />
      </div>
    )
  }

  // ── DONE ─────────────────────────────────────────────────────────────────
  if (phase === 'done') {
    const totalQs = quizQs.length
    const pct = totalQs ? Math.round((score / totalQs) * 100) : 0
    const masteredCount = sessionWords.filter(
      (w) => getWordMasteryLevel(masteryMap[wordKey(w)]?.correct ?? 0) === 3,
    ).length

    return (
      <>
        <DoneSummary
          starsEarned={earned}
          score={score}
          total={totalQs}
          scoreColorClass="text-[#7c3aed]"
          detailLine={`正确率 ${pct}% · 旧词复习 ${sessionWords.length} 个单词`}
          masteredCount={masteredCount}
          wordsCount={sessionWords.length}
          actions={
            <>
              <Button onClick={() => startQuiz()} variant="solid" color="violet" size="2">
                🔄 重新测试
              </Button>
              <Button
                onClick={() => {
                  setIsImmersive(false)
                  onBack()
                }}
                variant="ghost"
                color="gray"
                size="2"
              >
                ← 返回
              </Button>
            </>
          }
        />
        <MasteryStatusPanel vocab={vocab} masteryMap={masteryMap} />
      </>
    )
  }

  return null
}
