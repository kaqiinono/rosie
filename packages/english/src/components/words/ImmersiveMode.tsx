'use client'

import { HighlightedText } from './HighlightedText'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useAuth, type WordEntry, type WordPracticeResult, type EnglishPlanQuizType } from '@rosie/core'
import {
  buildQuizOptions,
  buildReinforcementQuestions,
  interleaveOrderedQuizSlots,
  wordKey,
} from '../../utils/english-helpers'
import { questionStars } from '../../utils/englishQuestionTypes'
import { createRoundStars } from '../../utils/roundStars'
import { getWordSizeClass } from '../../utils/phonics'
import { getWordImagePublicUrl } from '../../utils/word-image'
import { buildPracticeQuestions, type PracticeQuestion } from '../../word-rounds/practice-questions'
import {
  levelPracticeAnswer, loadLevelPractice, settleLevelPractice,
  type LevelPractice, type LevelPracticeAnswer,
} from '../../word-rounds/level-practice'
import PlanExtraQuestionView from './PlanExtraQuestionView'
import PlanAnswerCard from './PlanAnswerCard'
import PhonicsWord from './PhonicsWord'
import { useStarHud } from '@rosie/rewards'
import { ColoredStar } from '@rosie/rewards'
import { useQuizRunner } from './useQuizRunner'
import { vocabularyEvidence, type QuizCommitInfo } from './useQuizRunner'
import QuizQuestionBody from './QuizQuestionBody'
import type { SpellButtonStyle } from './SpellTiles'
import ZoomableWordImage from './ZoomableWordImage'
import { LearningIcon, PracticeCompanion, PracticePetReward, PracticeScore } from '@rosie/ui'
import { Button, IconButton, Switch } from '@rosie/ui/themes'

type ImmMode = 'vocab' | 'practice'

interface ImmersiveModeProps {
  open: boolean
  embedded?: boolean
  words: WordEntry[]
  allWords: WordEntry[]
  mode: ImmMode
  practiceTypes: EnglishPlanQuizType[] | LevelPractice
  wholeLessons?: boolean
  /** 默写和挖空题的字母砖样式，默认使用果冻砖。 */
  spellButtonStyle?: SpellButtonStyle
  onClose: () => void
  onStudyComplete?: () => void
  onQuizComplete?: (results: WordPracticeResult[]) => void
}

export default function ImmersiveMode({
  open,
  embedded = false,
  words,
  allWords,
  mode,
  practiceTypes,
  wholeLessons = false,
  spellButtonStyle,
  onClose,
  onStudyComplete,
  onQuizComplete,
}: ImmersiveModeProps) {
  const { user } = useAuth()
  const [idx, setIdx] = useState(0)
  const [defOnly, setDefOnly] = useState(false)
  const [wordShown, setWordShown] = useState(true)
  const [bodyMode, setBodyMode] = useState<'normal' | 'word-visible' | 'def-only'>('normal')
  const [isWide, setIsWide] = useState(() => window.matchMedia('(min-width: 768px)').matches)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const handler = (e: MediaQueryListEvent) => setIsWide(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  const [quizQs, setQuizQs] = useState<PracticeQuestion[]>([])
  const [curQ, setCurQ] = useState(0)
  const [qScore, setQScore] = useState(0)
  const [showResults, setShowResults] = useState(false)
  const [{ round, earnedMoons, settled }, setRewards] = useState(() => ({
    round: createRoundStars(), earnedMoons: 0, settled: false,
  }))
  const quizResultBuffer = useRef<WordPracticeResult[]>([])
  const levelPractice = Array.isArray(practiceTypes) ? null : practiceTypes
  const levelAnswers = useRef<LevelPracticeAnswer[]>([])
  const hintedSlot = useRef<PracticeQuestion | null>(null)
  const [levelStatus, setLevelStatus] = useState<'ready' | 'saving' | 'failed' | 'loading' | 'loadFailed'>('ready')
  const activeRound = useRef(round)
  useEffect(() => { activeRound.current = round }, [round])
  const [helpClicks, setHelpClicks] = useState<Record<string, number>>({})
  const [reinforcementAppended, setReinforcementAppended] = useState(false)
  const [mainPassTotal, setMainPassTotal] = useState<number | null>(null)

  const startQuiz = useCallback((prepared?: PracticeQuestion[]) => {
    setRewards({ round: createRoundStars(), earnedMoons: 0, settled: false })
    setLevelStatus('ready')
    setQuizQs(prepared ?? (Array.isArray(practiceTypes) ? buildPracticeQuestions(
      words, allWords, practiceTypes.length ? practiceTypes : ['A', 'B'], Date.now(), user?.id, wholeLessons,
    ) : practiceTypes.questions))
    setCurQ(0)
    setQScore(0)
    setShowResults(false)
    setHelpClicks({})
    setReinforcementAppended(false)
    setMainPassTotal(null)
  }, [words, allWords, practiceTypes, user?.id, wholeLessons])

  useEffect(() => {
    quizResultBuffer.current = []
    levelAnswers.current = []
    hintedSlot.current = null
  }, [round])

  const [prevOpen, setPrevOpen] = useState(false)
  if (prevOpen !== open) {
    setPrevOpen(open)
    if (open) {
      setIdx(0)
      setDefOnly(false)
      setWordShown(true)
      setBodyMode('normal')
      setShowResults(false)
      if (mode === 'practice') startQuiz()
    }
  }

  const [prevMode, setPrevMode] = useState(mode)
  if (prevMode !== mode) {
    setPrevMode(mode)
    if (open && mode === 'practice') startQuiz()
  }

  const toggleDefOnly = useCallback((checked: boolean) => {
    setDefOnly(checked)
    if (checked) {
      setWordShown(false)
      setBodyMode('def-only')
    } else {
      setWordShown(true)
      setBodyMode('normal')
    }
  }, [])

  const handleRightClick = useCallback(() => {
    if (!defOnly) return
    const newShown = !wordShown
    setWordShown(newShown)
    setBodyMode(newShown ? 'word-visible' : 'def-only')
  }, [defOnly, wordShown])

  const goNext = useCallback(() => {
    if (idx < words.length - 1) {
      setIdx(idx + 1)
      if (defOnly) {
        setWordShown(false)
        setBodyMode('def-only')
      }
    } else {
      const finishStudy = onStudyComplete ?? onClose
      finishStudy()
    }
  }, [idx, words.length, defOnly, onClose, onStudyComplete])

  const goPrev = useCallback(() => {
    if (idx > 0) {
      setIdx(idx - 1)
      if (defOnly) {
        setWordShown(false)
        setBodyMode('def-only')
      }
    }
  }, [idx, defOnly])

  const { awardStars } = useStarHud()

  const currentQ = quizQs[curQ] ?? null
  const inReinforcement = reinforcementAppended && mainPassTotal !== null && curQ >= mainPassTotal

  const saveLevels = useCallback(async () => {
    if (!levelPractice) return
    setLevelStatus('saving')
    try {
      if (levelAnswers.current.length !== (mainPassTotal ?? quizQs.length)) throw new Error('Incomplete round')
      await settleLevelPractice(levelPractice, round.id, levelAnswers.current)
      if (activeRound.current === round) setLevelStatus('ready')
    } catch {
      if (activeRound.current === round) setLevelStatus('failed')
    }
  }, [levelPractice, round, mainPassTotal, quizQs.length])

  const replay = async () => {
    if (!levelPractice) return startQuiz()
    setLevelStatus('loading')
    try {
      const next = await loadLevelPractice(levelPractice.owner, words, allWords, levelPractice.level)
      if (activeRound.current === round) startQuiz(next.questions)
    } catch {
      if (activeRound.current === round) setLevelStatus('loadFailed')
    }
  }

  const handleCommit = useCallback(
    (info: QuizCommitInfo) => {
      if (!currentQ || quizResultBuffer.current.length !== curQ) return
      const helped = levelPractice ? hintedSlot.current === currentQ : !!helpClicks[wordKey(currentQ.word)]
      const guided = currentQ.type === 'C' && (currentQ.spellingLevel ?? 6) < 6
      if (levelPractice && !inReinforcement) {
        levelAnswers.current.push(levelPracticeAnswer(currentQ, info, helped))
      }
      if (info.finalCorrect) {
        setQScore((s) => s + 1)
        const amount = questionStars(currentQ.type)
        round.track(amount, awardStars('red', amount, {
          soundOnly: true, operationId: `immersive:${round.id}:${curQ}`,
        }), total => setRewards(prev => prev.round === round ? { ...prev, earnedMoons: total } : prev))
      }
      quizResultBuffer.current.push({
        entry: currentQ.word,
        correct: info.finalCorrect,
        answeredAt: info.answeredAt,
        evidence: vocabularyEvidence(currentQ, info, helped || guided),
      })
    },
    [currentQ, curQ, awardStars, helpClicks, round, levelPractice, inReinforcement],
  )

  const handleAdvance = useCallback(() => {
    if (quizResultBuffer.current.length !== curQ + 1) return
    const next = curQ + 1
    if (next < quizQs.length) {
      setCurQ(next)
      return
    }
    // End of main pass — append reinforcement before finishing:
    //  1) letter-reveal help words (Type-C drill), and
    //  2) 错题补练: words missed even after the gentle retry, re-drilled in their
    //     original type (deduped against the help set so nothing repeats twice).
    if (!reinforcementAppended || Object.values(helpClicks).some((count) => count > 0)) {
      const helpExtras = Object.values(helpClicks).some((c) => c > 0)
        ? buildReinforcementQuestions(helpClicks, allWords, wordKey, Date.now())
        : []
      const seen = new Set<string>()
      const wrongItems: PracticeQuestion[][] = []
      if (!reinforcementAppended) {
        quizResultBuffer.current.forEach((result, index) => {
          if (result.correct) return
          const original = quizQs[index]
          const key = wordKey(result.entry)
          if (!original || seen.has(key) || helpClicks[key]) return
          seen.add(key)
          wrongItems.push([original.type === 'C'
            ? { ...original, pair: undefined, spellingLevel: undefined, revealedHalf: Math.ceil(original.word.word.length / 2) }
            : { ...original, pair: undefined }])
        })
      }
      const wrongExtras = interleaveOrderedQuizSlots(wrongItems, Date.now() + 7)
      const extras = [...helpExtras, ...wrongExtras]
      if (extras.length > 0) {
        if (!reinforcementAppended) setMainPassTotal(quizQs.length)
        setQuizQs((prev) => [...prev, ...extras])
        setHelpClicks({})
        setReinforcementAppended(true)
        setCurQ(next)
        return
      }
    }
    if (levelPractice) {
      void saveLevels()
      // Assisted tiles and letter gaps do not count as independent vocabulary evidence.
      onQuizComplete?.(quizResultBuffer.current.slice(0, mainPassTotal ?? quizQs.length)
        .filter((_, i) => quizQs[i].type !== 'D' &&
          (quizQs[i].type !== 'C' || levelAnswers.current[i]?.independent)))
    } else {
      onQuizComplete?.(quizResultBuffer.current)
    }
    quizResultBuffer.current = []
    void round.settled().then(total => {
      setRewards(prev => prev.round === round ? { round, earnedMoons: total, settled: true } : prev)
    })
    setShowResults(true)
  }, [curQ, quizQs, helpClicks, reinforcementAppended, allWords, onQuizComplete, round,
    levelPractice, mainPassTotal, saveLevels])

  const handleHelpReveal = useCallback(() => {
    if (!currentQ) return
    hintedSlot.current = currentQ
    const k = wordKey(currentQ.word)
    setHelpClicks((prev) => ({ ...prev, [k]: 1 }))
  }, [currentQ])

  const runner = useQuizRunner({
    question: currentQ,
    onCommit: handleCommit,
    onAdvance: handleAdvance,
  })

  const qTotal = quizQs.length
  const qPct = qTotal ? Math.round((qScore / qTotal) * 100) : 0
  const qEmoji = qPct >= 90 ? '🏆' : qPct >= 70 ? '🎉' : qPct >= 50 ? '💪' : '😅'

  const qOptions = useMemo(() => {
    if (!currentQ || currentQ.type === 'D' || currentQ.type === 'F') return []
    const seed = curQ * 997 + quizQs.length
    return buildQuizOptions(currentQ.word, allWords, seed)
  }, [currentQ, curQ, quizQs.length, allWords])

  const targetStars = useMemo(
    () => quizQs.reduce((s, q) => s + questionStars(q.type), 0),
    [quizQs],
  )

  if (!open || !words.length || (levelPractice && mode === 'practice' && levelPractice.owner !== user?.id)) return null

  const v = words[idx]
  const total = words.length
  const sz = v ? getWordSizeClass(v.word) : 'lg'
  const wordSizeClass = {
    xl: 'text-[clamp(3rem,6vw,5.5rem)]',
    lg: 'text-[clamp(2.5rem,5vw,4.5rem)]',
    md: 'text-[clamp(2rem,4vw,3.5rem)]',
    sm: 'text-[clamp(1.6rem,3.2vw,2.8rem)]',
    xs: 'text-[clamp(1.3rem,2.6vw,2.2rem)]',
  }[sz]

  const topVisible = bodyMode !== 'def-only'

  const moonProgress = (() => {
    const earned = earnedMoons
    const goal = Math.max(1, targetStars)
    const pct = Math.min(100, (earned / goal) * 100)
    const reached = earned >= goal
    return (
      <div className="rounded-2xl border border-rose-400/20 bg-white/[.04] px-3.5 py-2.5">
        <div className="mb-1.5 flex items-center gap-2">
          <ColoredStar color="red" size={16} glow={6} />
          <span className="text-[11px] font-extrabold tracking-[.14em] text-rose-300/80 uppercase">
            本次月亮
          </span>
          <span className="font-fredoka ml-auto text-[14px] font-black text-rose-100 tabular-nums">
            {earned}
            <span className="ml-0.5 text-[11px] text-rose-100/40">/{goal}</span>
          </span>
          <span
            className="inline-flex h-4 w-4 items-center justify-center"
            style={{
              filter: reached ? 'drop-shadow(0 0 6px rgba(239,68,68,.9))' : 'grayscale(40%)',
              opacity: reached ? 1 : 0.4,
            }}
            aria-hidden
          >
            <ColoredStar color="red" size={14} glow={0} />
          </span>
        </div>
        <div
          className="relative h-2 overflow-hidden rounded-full bg-white/[.06]"
          style={{ boxShadow: 'inset 0 3px 0 rgba(0,0,0,.4)' }}
        >
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-out"
            style={{
              width: `${pct}%`,
              background: '#fb7185',
              boxShadow: '0 3px 0 rgba(244,63,94,.6), inset 0 1px 0 rgba(255,255,255,.35)',
            }}
          />
        </div>
        <style jsx>{`
          @keyframes imm-moon-shimmer {
            0% {
              transform: translateX(-100%);
            }
            100% {
              transform: translateX(280%);
            }
          }
        `}</style>
      </div>
    )
  })()

  return (
    <div className={`flex flex-col overflow-hidden bg-[#090914] ${embedded ? 'min-h-0 flex-1' : 'fixed inset-0 z-[200]'}`}>
      <header className="z-10 flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-3 py-1.5 sm:px-5">
        <Button
          type="button"
          onClick={onClose}
          autoFocus={embedded}
          variant="ghost"
          color="gray"
          radius="small"
          size="2"
          className="shrink-0 whitespace-nowrap"
          style={{ margin: 0, padding: '6px 8px' }}
        >
          <LearningIcon name="wordCards" size={18} />
          退出
        </Button>
        <div className="flex items-center gap-3 sm:gap-5">
          {mode === 'vocab' && (
            <label className="flex min-h-11 cursor-pointer items-center gap-1.5 text-xs font-bold whitespace-nowrap text-white/85 sm:gap-2 sm:text-sm">
              <LearningIcon name="focus" size={18} />
              仅看释义
              <Switch checked={defOnly} onCheckedChange={toggleDefOnly} color="violet" size="2" />
            </label>
          )}
          {mode === 'practice' && !showResults && !inReinforcement && currentQ?.pair && (
            <span className="text-xs font-bold text-white/80">
              {levelPractice?.level === 'auto' ? 'Auto' : '指定等级'}
              {currentQ.pair.level > 0 && ` · Lv${currentQ.pair.level}`}
            </span>
          )}
          {mode === 'practice' && inReinforcement && (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-1.5 text-[10px] font-black tracking-wide text-white shadow-[0_2px_0_rgba(0,0,0,.25)]">
              🌱 巩固
            </span>
          )}
          <span className="text-xs font-bold whitespace-nowrap text-white/80 tabular-nums sm:text-sm">
            {mode === 'vocab'
              ? `${idx + 1} / ${total}`
              : showResults
                ? '完成'
                : `${curQ + 1} / ${qTotal}`}
          </span>
        </div>
      </header>

      {/* Progress bar */}
      <div className="h-0.5 shrink-0 bg-white/[.04]">
        <div
          className="h-full bg-[#60a5fa] transition-[width] duration-[450ms] ease-[cubic-bezier(.4,0,.2,1)]"
          style={{
            width:
              mode === 'vocab'
                ? `${((idx + 1) / total) * 100}%`
                : `${qTotal ? ((curQ + 1) / qTotal) * 100 : 0}%`,
          }}
        />
      </div>

      {/* Vocab body */}
      {mode === 'vocab' && v && (
        <>
          <div
            className="relative min-h-0 flex-1 overflow-hidden"
            style={{ display: 'flex', flexDirection: isWide ? 'row' : 'column' }}
          >
            {/* Word panel — left on wide, top on narrow */}
            <div
              className="relative flex flex-col items-center justify-center gap-3.5 overflow-hidden"
              style={{
                background: '#0e0e22',
                ...(isWide
                  ? {
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: topVisible ? 0 : '-50%',
                      width: '50%',
                      opacity: topVisible ? 1 : 0,
                      padding: '2.5rem 2.5rem',
                      overflowY: 'auto' as const,
                      transition: 'left 450ms cubic-bezier(.4,0,.2,1), opacity 320ms ease',
                    }
                  : {
                      flexShrink: 0,
                      maxHeight: topVisible ? '50dvh' : '0px',
                      opacity: topVisible ? 1 : 0,
                      padding: topVisible ? '2rem 2rem' : '0 2rem',
                      overflow: 'hidden',
                      transition:
                        'max-height 450ms cubic-bezier(.4,0,.2,1), opacity 320ms ease, padding 380ms ease',
                    }),
              }}
            >
              <div
                className="font-fredoka pointer-events-none absolute leading-none font-black select-none"
                style={{
                  fontSize: 'clamp(90px,16vw,190px)',
                  color: 'rgba(124,58,237,.05)',
                  bottom: '-6%',
                  right: '-2%',
                  zIndex: 0,
                }}
              >
                {v.word.charAt(0).toUpperCase()}
              </div>
              <div className="relative z-[1] flex w-full max-w-[600px] flex-col items-center gap-3">
                <div className="flex flex-wrap justify-center gap-1.5">
                  <span className="rounded-full border border-[rgba(233,69,96,.2)] bg-[rgba(233,69,96,.12)] px-2.5 py-1 text-[.6rem] font-extrabold tracking-wider text-[#f87171] uppercase">
                    {v.unit}
                  </span>
                  <span className="rounded-full border border-[rgba(96,165,250,.2)] bg-[rgba(96,165,250,.12)] px-2.5 py-1 text-[.6rem] font-extrabold tracking-wider text-[#60a5fa] uppercase">
                    {v.lesson}
                  </span>
                  {v.vocabType && (
                    <span
                      className={
                        v.vocabType === 'Target'
                          ? 'rounded-full border border-[rgba(52,211,153,.28)] bg-[rgba(52,211,153,.14)] px-2.5 py-1 text-[.6rem] font-extrabold tracking-wider text-[#6ee7b7] uppercase'
                          : v.vocabType === 'Context'
                            ? 'rounded-full border border-[rgba(251,191,36,.28)] bg-[rgba(251,191,36,.14)] px-2.5 py-1 text-[.6rem] font-extrabold tracking-wider text-[#fcd34d] uppercase'
                            : 'rounded-full border border-[rgba(167,139,250,.28)] bg-[rgba(167,139,250,.14)] px-2.5 py-1 text-[.6rem] font-extrabold tracking-wider text-[#c4b5fd] uppercase'
                      }
                    >
                      {v.vocabType}
                    </span>
                  )}
                </div>
                <div
                  className={`font-nunito ${wordSizeClass} text-center leading-tight font-black break-words`}
                >
                  <PhonicsWord text={v.word} syllables={v.syllables} ipa={v.ipa} />
                </div>
                {v.ipa && (
                  <div className="text-center text-[clamp(1rem,2vw,1.4rem)] font-semibold text-[#f0abfc] italic opacity-80">
                    {v.ipa}
                  </div>
                )}
                {v.example && (
                  <>
                    <div className="h-px w-10 shrink-0 bg-[rgba(124,58,237,.5)]" />
                    <div className="w-full max-w-[520px] text-center">
                      <div className="mb-2 text-[.68rem] font-extrabold tracking-[.12em] text-[rgba(74,222,128,.55)] uppercase">
                        例句
                      </div>
                      <div
                        className="text-[clamp(1.125rem,1.5vw,1.05rem)] leading-loose font-semibold text-[rgba(220,220,255,.4)] italic [&_strong]:rounded-sm [&_strong]:bg-[rgba(74,222,128,.07)] [&_strong]:px-1 [&_strong]:font-extrabold [&_strong]:text-[#4ade80] [&_strong]:not-italic">
                        <HighlightedText text={v.example} word={v.word} />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Narrow-only horizontal divider */}
            {!isWide && (
              <div
                className="h-px shrink-0 bg-white/[.07]"
                style={{ opacity: topVisible ? 1 : 0, transition: 'opacity 320ms ease' }}
              />
            )}

            {/* Definition panel — right on wide, bottom on narrow */}
            <div
              onClick={handleRightClick}
              className="relative flex flex-col items-center justify-center overflow-y-auto px-10 py-8"
              style={{
                background: '#0c0c1a',
                cursor: defOnly ? 'pointer' : 'default',
                ...(isWide
                  ? {
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      right: 0,
                      width: topVisible ? '50%' : '100%',
                      borderLeft: topVisible ? '1px solid rgba(255,255,255,.06)' : 'none',
                      transition: 'width 450ms cubic-bezier(.4,0,.2,1)',
                    }
                  : {
                      flex: 1,
                    }),
              }}
            >
              <div className="flex w-full max-w-[640px] flex-col items-center gap-3.5 text-center">
                {v.imagePath && (
                  <ZoomableWordImage
                    src={getWordImagePublicUrl(v.imagePath)}
                    word={v.word}
                    containerClassName="flex h-[clamp(200px,32dvh,360px)] w-full shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/20"
                    imageClassName="h-full w-full object-contain"
                  />
                )}
                <div className="text-[.75rem] font-extrabold tracking-[.14em] text-[rgba(167,139,250,.5)] uppercase">
                  释义
                </div>
                <div
                  className={`leading-loose font-bold text-[var(--wm-text)] transition-[font-size] duration-350 ease-out ${
                    topVisible
                      ? 'text-[clamp(1.3rem,2.6vw,1.9rem)]'
                      : 'text-[clamp(1.6rem,3.5vw,2.4rem)]'
                  }`}>
                  <HighlightedText text={v.explanation} keywords={v.keywords} />
                </div>
                {v.chineseDef && (
                  <div className="mt-1 flex w-full flex-col items-center gap-2.5">
                    <div
                      className="h-px w-12 rounded-full"
                      style={{ background: 'rgba(96,165,250,.2)' }}
                    />
                    <p
                      className={`font-semibold tracking-wide text-white/45 transition-[font-size] duration-350 ease-out ${
                        topVisible
                          ? 'text-[clamp(.95rem,1.8vw,1.25rem)]'
                          : 'text-[clamp(1.1rem,2.2vw,1.45rem)]'
                      }`}
                    >
                      {v.chineseDef}
                    </p>
                  </div>
                )}
              </div>
              {defOnly && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 text-[.65rem] font-bold whitespace-nowrap text-white/20">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    className="h-3.5 w-3.5 opacity-60"
                  >
                    {isWide ? (
                      <path d={wordShown ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
                    ) : (
                      <path d={wordShown ? 'M18 15l-6-6-6 6' : 'M6 9l6 6 6-6'} />
                    )}
                  </svg>
                  {wordShown ? '点击隐藏单词' : '点击查看单词'}
                </div>
              )}
            </div>

            {/* Viewport-edge navigation keeps the content area free on narrow screens. */}
            <IconButton
              type="button"
              onClick={goPrev}
              disabled={idx === 0}
              aria-label="上一个单词"
              title="上一个单词"
              variant="outline"
              color="gray"
              size="3"
              className="absolute top-1/2 left-2 z-20 w-11 sm:left-4 sm:w-12"
            >
              ‹
            </IconButton>
            <Button
              type="button"
              onClick={goNext}
              aria-label={idx === total - 1 ? '完成单词浏览' : '下一个单词'}
              title={idx === total - 1 ? '完成' : '下一个单词'}
              variant="outline"
              color="gray"
              size="3"
              className="absolute top-1/2 right-2 z-20 w-11 sm:right-4 sm:w-12"
            >
              {idx === total - 1 ? '✓' : '›'}
            </Button>
          </div>
        </>
      )}

      {/* Practice body */}
      {mode === 'practice' && (
        <div
          className="flex min-h-0 flex-1 flex-col items-center justify-center-safe overflow-auto px-5 py-7"
          style={{
            background: '#0c0c1d',
          }}
        >
          {!showResults && !currentQ && <p role="status">当前范围没有适用的题目，请退出后重新选择。</p>}
          {!showResults && currentQ && (currentQ.type === 'D' || currentQ.type === 'F' ? (
            <div className="mx-auto w-full max-w-2xl space-y-3">
              <PracticeCompanion subject="english" pulse={runner.pulse} sessionMoons={earnedMoons} />
              {moonProgress}
              {runner.showAnswerCard ? (
                <PlanAnswerCard currentQuestion={currentQ} runner={runner} isSettling={false} />
              ) : (
                <PlanExtraQuestionView key={curQ} question={currentQ} word={currentQ.word} owner={user?.id}
                  showPronunciation buttonStyle={spellButtonStyle} disabled={runner.answered}
                  wrongChoices={runner.wrongChoices} selected={runner.selected}
                  onAnswer={value => runner.handleMCAnswer(value, currentQ.answer)} />
              )}
            </div>
          ) : (
            <QuizQuestionBody
              question={currentQ}
              sessionMoons={earnedMoons}
              options={qOptions}
              score={qScore}
              total={qTotal}
              runner={runner}
              questionKey={curQ}
              progressSlot={moonProgress}
              onHelpReveal={handleHelpReveal}
              onMagicReveal={handleHelpReveal}
              hideSpellingLength={!!levelPractice && !inReinforcement && currentQ.spellingLevel === 6}
              spellButtonStyle={spellButtonStyle}
            />
          ))}

          {showResults && (
            <div className="w-full max-w-[460px] shrink-0 rounded-[20px] border border-white/[.08] bg-white/[.04] px-7 py-11 text-center">
              <div className="mb-2.5 text-[3.5rem]">{qEmoji}</div>
              <div className="font-fredoka mb-1.5 text-[3rem] text-[#7c3aed]">
                {qScore} / {qTotal}
              </div>
              <PracticeScore correct={qScore} graded={qTotal} showRate={false} />
              <div className="mb-6 text-[.9rem] leading-loose text-white/45">
                正确率 <strong>{qPct}%</strong>
                <br />
                {qPct >= 90
                  ? '太棒了，几乎满分！'
                  : qPct >= 70
                    ? '不错哦，继续加油！'
                    : qPct >= 50
                      ? '有进步，再练练吧！'
                      : '继续努力，你可以的！'}
              </div>
              {settled && <PracticePetReward talent={qTotal > 0 && qScore === qTotal} subject="english" amount={earnedMoons} />}
              {levelStatus === 'failed' && <p role="alert">本轮等级未能同步，请重试。</p>}
              {levelStatus === 'loadFailed' && <p role="alert">未能读取最新等级，请重试。</p>}
              {levelStatus === 'failed' ? (
                <Button onClick={saveLevels} variant="solid" color="violet" size="2" className="mr-2">
                  重试同步
                </Button>
              ) : (
                <Button onClick={replay} disabled={levelStatus === 'saving' || levelStatus === 'loading'}
                  variant="solid" color="violet" size="2" className="mr-2">
                  {levelStatus === 'saving' ? '正在同步等级…' : levelStatus === 'loading' ? '正在读取等级…' : '🔄 再练一次'}
                </Button>
              )}
              <Button onClick={onClose} variant="outline" color="gray" size="2">
                退出沉浸模式
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
