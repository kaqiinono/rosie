'use client'

import { creditCharacters } from '../../utils/chineseRewards'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { businessDate, notifyPlanCompletion, supabase, todayStr, writeLocalPending, useAuth, useImmersive, usePracticePendingLifecycle } from '@rosie/core'
import { useStarHud, StarProgressBar, ColoredStar } from '@rosie/rewards'
import { CandyButton, CANDY_PRESETS, type CandyButtonConfig, PracticePetReward, PracticeCompanion, usePracticePulse, PracticeScore, StickerCard } from '@rosie/ui'
import { useChineseContext } from '../../context/ChineseContext'
import { FavoriteButton } from '../../favorites/FavoriteButton'
import { soundFavorite, writingFavorite, type Favorite } from '../../favorites/questions'
import { chineseRoadmapPlansStore, useChineseRoadmapPlan } from '../../hooks/useChineseRoadmapPlan'
import {
  CLOUD_REWARDS,
  buildPracticeSessionPlan,
  filterLessons,
  parseQuizTypesParam,
  type CharPracticeFocus,
  type CharPracticeQuestion,
  type PassageStep,
  type PracticePhase,
  type PracticeSessionPlan,
} from '../../utils/chinese-chars-session-helpers'
import { buildPhraseOptions } from '../../utils/chinese-phrase-helpers'
import {
  findLessonRow,
  getLessonGroup,
  hashSeed,
  buildPinyinOptions,
  localLessonKey,
} from '../../utils/chinese-helpers'
import { getLessonPassage } from '../../utils/chinese-lesson-passage-helpers'
import { getLessonDisplayInfo } from '../../utils/chinese-lesson-display'
import {
  CHINESE_PENDING_KIND,
  CHINESE_PRACTICE_SNAPSHOT_VERSION,
  chinesePracticeLegacyScopeKey,
  chinesePracticeScopeKey,
  clearChinesePendingEverywhere,
  resolveChinesePracticeSnapshot,
  resumeChinesePositions,
  wrapChineseEnvelope,
  type ChinesePracticeSnapshot,
  type LessonTypeStats,
} from '../../utils/chinese-practice-session-snapshot'
import { poemMatchesLessonMeta } from '../../utils/chineseRoadmapPlanLogic'
import { buildChineseSettlement, lessonKeyForCharQuestion, phaseForCharQuestion } from '../../utils/chinesePracticeSettlement'
import type { PoemEntry } from '../../utils/g1b/types'
import CharFlashCard from './CharFlashCard'
import CharWriter from './CharWriter'
import PinyinWriteRunner from './PinyinWriteRunner'
import QuizBlankSentence, { useBlankPreview } from './QuizBlankSentence'
import PoemRecite from '../poems/PoemRecite'
import AccumulationQuizRunner from '../accumulation/AccumulationQuizRunner'
import LessonPassageReader from '../reading/LessonPassageReader'
import PassageRecorder from '../reading/PassageRecorder'
import { accumulationLessonKey } from '../../utils/chinese-accumulation-helpers'
import { chineseRoute } from '../../utils/chinese-routes'
import { Button } from '@rosie/ui/themes'

const PHASE_LABEL: Record<PracticePhase, string> = {
  cards: '生字卡片',
  chars: '文字练习',
  phrases: '词汇练习',
  poems: '古诗词',
  accumulation: '日积月累',
  blank: '填空题',
  passage: '阅读题',
  'pinyin-write': '看拼写字',
  done: '练习结算',
}

const PHASE_ORDER: PracticePhase[] = [
  'cards', 'chars', 'phrases', 'poems', 'accumulation', 'passage', 'blank', 'pinyin-write', 'done',
]

function parseUnits(raw: string | null): Set<number> {
  if (!raw) return new Set()
  return new Set(
    raw
      .split(',')
      .map((n) => parseInt(n, 10))
      .filter((n) => !Number.isNaN(n)),
  )
}

function parseLessons(raw: string | null): Set<string> {
  if (!raw) return new Set()
  return new Set(raw.split(',').filter(Boolean))
}

function lessonKeyForPoem(
  poem: PoemEntry,
  lessons: { lessonKey: string; unit: number; lesson: number; lessonKind: string }[],
): string | null {
  const match = lessons.find((lesson) =>
    poemMatchesLessonMeta(poem, lesson.lessonKind, { unit: lesson.unit, lesson: lesson.lesson }),
  )
  return match?.lessonKey ?? null
}

function WrongAnswerPanel({ correct, onNext }: { correct: string; onNext: () => void }) {
  return (
    <StickerCard tone="danger" size="sm" radius="md" className="text-center">
      <p className="text-sm font-bold text-rose-700">再想想看～正确答案是「{correct}」</p>
      <Button
        type="button"
        onClick={onNext}
        variant="solid"
        color="orange"
        size="2"
        className="mt-3"
      >
        下一题
      </Button>
    </StickerCard>
  )
}

const ANSWER_CANDY_PRESETS = ['strawberry', 'blueberry', 'love', 'candy', 'marshmallow'] as const

function CandyChoiceButton({
  value,
  index,
  presetSeed,
  locked,
  isCorrect,
  isChosen,
  onClick,
  compact = false,
}: {
  value: string
  index: number
  /** Stable per-question seed: all choices share one shape; the next question changes it. */
  presetSeed: number
  locked: boolean
  isCorrect: boolean
  isChosen: boolean
  onClick: () => void
  compact?: boolean
}) {
  const preset =
    CANDY_PRESETS[ANSWER_CANDY_PRESETS[Math.abs(presetSeed) % ANSWER_CANDY_PRESETS.length]]
  const feedbackColors: Partial<CandyButtonConfig> = locked
    ? isCorrect
      ? { light: '#bbf7d0', mid: '#22c55e', dark: '#15803d' }
      : isChosen
        ? { light: '#fecdd3', mid: '#fb7185', dark: '#be123c' }
        : { light: '#e2e8f0', mid: '#94a3b8', dark: '#64748b' }
    : {}
  const textSize = value.length >= 5 ? 16 : value.length >= 3 ? 19 : compact ? 26 : 23

  return (
    <CandyButton
      config={{
        ...preset,
        ...feedbackColors,
        id: `answer-${index}-${value}`,
        emoji: value,
        textSize,
        textColor: '#ffffff',
        textWeight: 900,
      }}
      showLabel={false}
      size={compact ? 72 : 88}
      disabled={locked}
      onClick={onClick}
      className="mx-auto"
    />
  )
}

export default function ChineseCharsPracticeSession() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const { setIsImmersive } = useImmersive()
  const { refresh: refreshStars } = useStarHud()
  const {
    lessons,
    lessonGroups,
    charByKey,
    getCharProfile,
    recordBatch,
    isCharDataReady,
    bookSlug,
    reviewHolds,
  } = useChineseContext()
  const { plans, isLoading: loadingPlans, loadRunsForPlan } = useChineseRoadmapPlan(user)

  const unitsParam = searchParams.get('units')
  const lessonsParam = searchParams.get('lessons')
  const track = searchParams.get('track')
  const chars = searchParams.get('chars')
  const focus = useMemo<CharPracticeFocus | undefined>(() => {
    if (track !== 'recognize' && track !== 'write') return undefined
    if (chars === null) return { track }
    return { track, chars: /^\p{Script=Han}{1,64}$/u.test(chars) ? chars : '' }
  }, [track, chars])
  const typesParam = focus ? (focus.track === 'write' ? 'stroke' : 'recognize') : searchParams.get('types')
  // A single group is extra practice, even if a plan is active for the lesson.
  const planId = focus ? null : searchParams.get('planId')
  const cardPreviewEnabled = !focus && searchParams.get('cardPreview') !== '0'
  const teacherOnly = !focus && searchParams.get('teacher') === '1'
  const returnHref = chineseRoute(bookSlug, focus ? 'daily' : 'chars')
  const returnLabel = focus ? '返回今日语文' : '返回生字库'
  const charPhaseLabel = focus ? (focus.track === 'write' ? '会写字 · 按笔顺写' : '会认字 · 选读音') : PHASE_LABEL.chars

  const selUnits = useMemo(() => parseUnits(unitsParam), [unitsParam])
  const selLessons = useMemo(() => parseLessons(lessonsParam), [lessonsParam])
  const quizTypes = useMemo(() => parseQuizTypesParam(typesParam), [typesParam])
  const scopeKey = useMemo(
    () =>
      chinesePracticeScopeKey({
        bookSlug,
        units: [...selUnits].sort((a, b) => a - b).join(','),
        lessons: [...selLessons].join(','),
        types: typesParam ?? '',
        cardPreview: cardPreviewEnabled ? '1' : '0',
        teacherOnly,
        planId,
        focus,
      }),
    [bookSlug, selUnits, selLessons, typesParam, cardPreviewEnabled, teacherOnly, planId, focus],
  )
  const legacyScopeKey = useMemo(
    () =>
      focus ? undefined : chinesePracticeLegacyScopeKey({
        bookSlug,
        units: [...selUnits].sort((a, b) => a - b).join(','),
        lessons: [...selLessons].join(','),
        types: typesParam ?? '',
        cardPreview: cardPreviewEnabled ? '1' : '0',
      }),
    [bookSlug, selUnits, selLessons, typesParam, cardPreviewEnabled, focus],
  )

  const filtered = useMemo(
    () =>
      isCharDataReady && (!focus || selLessons.size === 1)
        ? filterLessons(lessons, lessonGroups, selUnits, selLessons, bookSlug) : [],
    [isCharDataReady, lessons, lessonGroups, selUnits, selLessons, bookSlug, focus],
  )

  const builtPlan = useMemo(
    () => buildPracticeSessionPlan(filtered, charByKey, quizTypes, lessons, bookSlug, teacherOnly, focus),
    [filtered, charByKey, quizTypes, lessons, bookSlug, teacherOnly, focus],
  )

  // Frozen at hydrate from builtPlan. Mid-exit restore keeps this plan (not snap.plan):
  // option order is deterministic via hashSeed, and old snapshots may bake broken shuffles.
  const [plan, setPlan] = useState<PracticeSessionPlan | null>(null)
  const appliedReview = useRef({ scopeKey, reviewHolds })
  const hydrateDoneRef = useRef(false)
  const planSettleDoneRef = useRef(false)
  const finalRevision = useRef<string | undefined>(undefined)
  const finishedAtRef = useRef<string | undefined>(undefined)
  const [settlement, setSettlement] = useState<'waiting' | 'saved' | 'failed'>('waiting')
  const [receipt, setReceipt] = useState<{ source: 'chinese' | 'english'; amount: number } | null>(null)
  const sessionStartedAtRef = useRef<string>(new Date().toISOString())

  const [phase, setPhase] = useState<PracticePhase>(() => (cardPreviewEnabled ? 'cards' : 'chars'))
  const [cardIdx, setCardIdx] = useState(0)
  const [charQIdx, setCharQIdx] = useState(0)
  const [charRetryIds, setCharRetryIds] = useState<string[]>([])
  const [isCharRetryRound, setIsCharRetryRound] = useState(false)
  const [phraseIdx, setPhraseIdx] = useState(0)
  const [poemIdx, setPoemIdx] = useState(0)
  const [accIdx, setAccIdx] = useState(0)
  const [blankIdx, setBlankIdx] = useState(0)
  const [passageLessonIdx, setPassageLessonIdx] = useState(0)
  const [passageStep, setPassageStep] = useState<PassageStep>('read')
  const [passageBlankIdx, setPassageBlankIdx] = useState(0)
  const [pinyinWriteIdx, setPinyinWriteIdx] = useState(0)
  const [flipped, setFlipped] = useState(true)
  const [wrongFeedback, setWrongFeedback] = useState<{
    selected: string
    correct: string
  } | null>(null)
  const [strokeWrongMistakes, setStrokeWrongMistakes] = useState<number | null>(null)
  const [cloudKeys, setCloudKeys] = useState<string[]>([])
  const [legacyClouds, setLegacyClouds] = useState(0)
  const pendingReward = legacyClouds + useMemo(() => cloudKeys.reduce((total, key) =>
    total + (key.startsWith('write:') ? CLOUD_REWARDS.stroke
      : key.startsWith('word:') ? CLOUD_REWARDS.pinyinWrite : CLOUD_REWARDS.char), 0), [cloudKeys])
  const [correctCounts, setCorrectCounts] = useState<ChinesePracticeSnapshot['correctCounts']>({ total: 0, correct: 0 })
  const [byLessonStats, setByLessonStats] = useState<Record<string, LessonTypeStats>>({})
  const [isStashing, setIsStashing] = useState(false)
  const [stashToast, setStashToast] = useState<string | null>(null)

  // Reset hydrate gate when the practice scope changes (not when builtPlan identity churns).
  useEffect(() => {
    hydrateDoneRef.current = false
    planSettleDoneRef.current = false
    finishedAtRef.current = undefined
    finalRevision.current = undefined
    setSettlement('waiting')
    setReceipt(null)
    setPlan(null)
  }, [scopeKey, bookSlug, user?.id])

  useEffect(() => {
    if (!isCharDataReady || hydrateDoneRef.current) return
    let cancelled = false
    // Do not persist an empty practice over the draft while its read is pending.
    setPhase(cardPreviewEnabled ? 'cards' : 'chars')
    setCardIdx(0)
    setCharQIdx(0)
    setCharRetryIds([])
    setIsCharRetryRound(false)
    setPhraseIdx(0)
    setPoemIdx(0)
    setAccIdx(0)
    setBlankIdx(0)
    setPassageLessonIdx(0)
    setPassageStep('read')
    setPassageBlankIdx(0)
    setPinyinWriteIdx(0)
    setCloudKeys([])
    setLegacyClouds(0)
    setCorrectCounts({ total: 0, correct: 0 })
    setByLessonStats({})
    sessionStartedAtRef.current = new Date().toISOString()
    planSettleDoneRef.current = false

    void (async () => {
      const snap = await resolveChinesePracticeSnapshot(
        user?.id,
        bookSlug,
        scopeKey,
        legacyScopeKey,
        planId,
      )
      if (cancelled) return
      hydrateDoneRef.current = true
      setPlan(builtPlan)
      if (!snap) return
      finishedAtRef.current = snap.settlementFinishedAt
      // Progress only — keep builtPlan so choices are not restored from a poisoned snap.plan
      // (pre-hashSeed seeds overflowed to 0 and pinned every correct answer at D).
      const positions = resumeChinesePositions(
        snap, builtPlan, reviewHolds.some(key => !snap.reviewHolds?.includes(key)),
      )
      setPhase(positions.activePhaseExhausted
        ? PHASE_ORDER[PHASE_ORDER.indexOf(snap.phase) + 1] ?? 'done'
        : snap.phase)
      setCardIdx(positions.cardIdx)
      setCharQIdx(positions.charQIdx)
      setPhraseIdx(positions.phraseIdx)
      setPoemIdx(positions.poemIdx ?? snap.poemIdx)
      setAccIdx(positions.accIdx)
      setBlankIdx(positions.blankIdx)
      setPassageLessonIdx(positions.passageLessonIdx)
      setPassageStep(positions.passageStep)
      setPassageBlankIdx(positions.passageBlankIdx)
      setPinyinWriteIdx(positions.pinyinWriteIdx)
      setCloudKeys(snap.cloudKeys ?? [])
      setLegacyClouds(snap.legacyClouds ?? (snap.cloudKeys ? 0 : snap.earnedMoons))
      setCorrectCounts(snap.correctCounts)
      setByLessonStats(snap.byLessonStats ?? {})
      sessionStartedAtRef.current = snap.sessionStartedAt ?? new Date().toISOString()
    })()

    return () => {
      cancelled = true
    }
  }, [
    isCharDataReady,
    builtPlan,
    reviewHolds,
    bookSlug,
    scopeKey,
    legacyScopeKey,
    cardPreviewEnabled,
    user?.id,
    planId,
  ])

  const getEnvelope = useCallback((includeFinished = false) => {
    if (!plan || (phase === 'done' && !includeFinished)) return null
    return wrapChineseEnvelope({
      version: CHINESE_PRACTICE_SNAPSHOT_VERSION,
      date: todayStr(),
      bookSlug,
      scopeKey,
      phase,
      cardIdx,
      charQIdx,
      phraseIdx,
      poemIdx,
      accIdx,
      blankIdx,
      passageLessonIdx,
      passageStep,
      passageBlankIdx,
      pinyinWriteIdx,
      earnedMoons: pendingReward, cloudKeys, legacyClouds,
      correctCounts,
      plan,
      reviewHolds,
      planId,
      byLessonStats,
      settlementFinishedAt: finishedAtRef.current,
      sessionStartedAt: sessionStartedAtRef.current,
    })
  }, [
    plan,
    phase,
    bookSlug,
    scopeKey,
    cardIdx,
    charQIdx,
    phraseIdx,
    poemIdx,
    accIdx,
    blankIdx,
    passageLessonIdx,
    passageStep,
    passageBlankIdx,
    pinyinWriteIdx,
    pendingReward, cloudKeys, legacyClouds,
    correctCounts,
    reviewHolds,
    planId,
    byLessonStats,
  ])

  const { flushCloudNow } = usePracticePendingLifecycle({
    enabled: !!plan && phase !== 'done',
    userId: user?.id,
    kind: CHINESE_PENDING_KIND,
    scopeKey,
    getEnvelope,
  })

  useEffect(() => {
    if (!stashToast) return
    const timer = window.setTimeout(() => setStashToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [stashToast])

  useEffect(() => {
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [setIsImmersive])

  // A lost response can be retried after navigation, using the original start and finish.
  useEffect(() => {
    if (!plan || !hydrateDoneRef.current || settlement === 'saved') return
    if (phase === 'done') {
      if (finalRevision.current) return
      finishedAtRef.current ??= new Date().toISOString()
    }
    const envelope = getEnvelope(true)
    if (!envelope) return
    if (phase === 'done') finalRevision.current = envelope.savedAt
    writeLocalPending(user?.id, CHINESE_PENDING_KIND, scopeKey, envelope)
  }, [plan, phase, getEnvelope, user?.id, scopeKey, settlement])

  const exitPractice = useCallback(() => {
    setIsImmersive(false)
    void flushCloudNow().then(() => {
      router.push(returnHref)
    })
  }, [router, setIsImmersive, flushCloudNow, returnHref])

  const stashAndExit = useCallback(async () => {
    setIsStashing(true)
    try {
      const synced = await flushCloudNow()
      setStashToast(
        synced ? '已暂存到云端，换设备也可继续' : '已暂存在本机，云端备份失败，可稍后在首页重试',
      )
      setIsImmersive(false)
      window.setTimeout(() => {
        router.push(returnHref)
      }, 900)
    } finally {
      setIsStashing(false)
    }
  }, [flushCloudNow, router, setIsImmersive, returnHref])

  const { pulse,respond } = usePracticePulse()
  const recordLessonAnswer = useCallback(
    (lessonKey: string | null, phaseName: string, result: boolean | 'practice') => {
      if (typeof result === 'boolean') respond(result, isCharRetryRound && phase === 'chars')
      if (result === 'practice') {
        setCorrectCounts(prev => ({ ...prev, practice: (prev.practice ?? 0) + 1 }))
      }
      if (!lessonKey) return
      setByLessonStats((prev) => {
        const lesson = prev[lessonKey] ?? {}
        const cur = lesson[phaseName] ?? { total: 0, correct: 0 }
        return {
          ...prev,
          [lessonKey]: {
            ...lesson,
            [phaseName]: result === 'practice'
              ? { ...cur, practice: (cur.practice ?? 0) + 1 }
              : { ...cur, total: cur.total + 1, correct: cur.correct + (result ? 1 : 0) },
          },
        }
      })
    },
    [respond, isCharRetryRound, phase],
  )

  const liveCredits = useRef(new Set<Promise<void>>())
  const recordReward = useCallback((key: string | null, correct: boolean) => {
    setCorrectCounts((prev) => ({
      ...prev,
      total: prev.total + 1,
      correct: prev.correct + (correct ? 1 : 0),
    }))
    // 整首诗、整条积累由专项作答在判定完成时单独结算。
    if (!correct || !key) return
    setCloudKeys(keys => keys.includes(key) ? keys : [...keys, key])
    if (!user || legacyClouds > 0) return
    // Unconfirmed keys stay in the snapshot and are retried by the final settlement.
    const writes = liveCredits.current
    const write = creditCharacters(user.id, bookSlug, [key], {
      scope:scopeKey, startedAt:sessionStartedAtRef.current,
    }).catch(() => undefined)
    writes.add(write)
    void write.finally(() => writes.delete(write))
  }, [user, bookSlug, scopeKey, legacyClouds])

  useEffect(() => {
    if (!user || phase !== 'done' || !plan || !hydrateDoneRef.current || planSettleDoneRef.current ||
        settlement !== 'waiting' || (planId && loadingPlans)) return
    const roadmap = plans.find(p => p.id === planId)
    if (planId && !roadmap) {
      setSettlement('failed')
      return
    }

    const startedAt = sessionStartedAtRef.current
    const revision = finalRevision.current
    planSettleDoneRef.current = true
    void (async () => {
      const { orderedKeys, runs } = buildChineseSettlement(bookSlug, lessons, filtered, plan, roadmap, byLessonStats)
      const finishedAt = finishedAtRef.current
      const args = {
        p_owner: user.id, p_plan: planId || null, p_book: bookSlug, p_scope: scopeKey,
        p_started_at: startedAt, p_finished_at: finishedAt,
        p_ordered: orderedKeys, p_runs: runs,
      }
      await Promise.all(liveCredits.current)
      // Pending pre-upgrade sessions stored a total only. Preserve their original receipt.
      const { data, error } = legacyClouds > 0
        ? await supabase.rpc('settle_chinese_practice_v2', { ...args, p_stars: pendingReward })
        : await supabase.rpc('finish_chinese_live_practice', { ...args, p_keys: cloudKeys })
      if (error) throw error
      if (!data || (data.source !== 'chinese' && data.source !== 'english') ||
          !Number.isSafeInteger(data.amount) || data.amount < 0) {
        throw new Error('未收到语文练习结算回执。')
      }
      if (finishedAt && runs.length && runs.every(run => run.completed)) {
        notifyPlanCompletion(user.id, 'chinese', businessDate(finishedAt))
      }
      if (sessionStartedAtRef.current !== startedAt) return
      setReceipt({ source: data.source, amount: data.amount })
      setSettlement('saved')
      void clearChinesePendingEverywhere(user.id, scopeKey, revision)
      // A cache error after commit must never replay the award.
      void Promise.allSettled([
        refreshStars(),
        ...(planId ? [chineseRoadmapPlansStore.refreshInBackground(user.id), loadRunsForPlan(planId)] : []),
      ])
    })().catch(err => {
      console.error('[chinese_practice] settlement failed', err)
      if (sessionStartedAtRef.current === startedAt) setSettlement('failed')
    })
  }, [
    phase, plan, planId, plans, loadingPlans, user, settlement, scopeKey, bookSlug, lessons,
    filtered, byLessonStats, cloudKeys, legacyClouds, pendingReward, refreshStars, loadRunsForPlan,
  ])

  const goNextPhase = useCallback(
    (from: PracticePhase) => {
      if (!plan) return
      const start = PHASE_ORDER.indexOf(from) + 1
      for (let i = start; i < PHASE_ORDER.length; i++) {
        const next = PHASE_ORDER[i]
        if (next === 'cards' && (!cardPreviewEnabled || plan.cards.length === 0)) continue
        if (next === 'chars' && plan.charQuestions.length === 0) continue
        if (next === 'phrases' && plan.phraseItems.length === 0) continue
        if (next === 'poems' && plan.poems.length === 0) continue
        if (next === 'accumulation' && plan.accumulationItems.length === 0) continue
        if (next === 'passage' && plan.readingLessons.length === 0) continue
        if (next === 'blank' && plan.blankItems.length === 0) continue
        if (next === 'pinyin-write' && plan.pinyinWriteItems.length === 0) continue
        setPhase(next)
        return
      }
      setPhase('done')
    },
    [plan, cardPreviewEnabled],
  )

  // 缓存题库先到、审核状态稍后才刷新时，仅替换题面和定位，不重新结算或清空成绩。
  useEffect(() => {
    const previous = appliedReview.current
    appliedReview.current = { scopeKey, reviewHolds }
    if (previous.scopeKey !== scopeKey || !reviewHolds.some(key => !previous.reviewHolds.includes(key))) return
    const snapshot = getEnvelope()?.stash
    if (!snapshot || snapshot.plan === builtPlan) return
    const retry = (q: CharPracticeQuestion) => charRetryIds.includes(q.id)
    const retries = builtPlan.charQuestions.filter(retry)
    const next = isCharRetryRound
      ? resumeChinesePositions(
          { ...snapshot, plan: { ...snapshot.plan, charQuestions: snapshot.plan.charQuestions.filter(retry) } },
          { ...builtPlan, charQuestions: retries }, true,
        )
      : resumeChinesePositions(snapshot, builtPlan, true)
    setPlan(builtPlan)
    setCardIdx(next.cardIdx)
    setPhraseIdx(next.phraseIdx)
    setAccIdx(next.accIdx)
    setBlankIdx(next.blankIdx)
    setPassageLessonIdx(next.passageLessonIdx)
    setPassageStep(next.passageStep)
    setPassageBlankIdx(next.passageBlankIdx)
    setPinyinWriteIdx(next.pinyinWriteIdx)
    setPoemIdx(next.poemIdx ?? snapshot.poemIdx)
    setCharQIdx(next.charQIdx)
    setCharRetryIds(retries.map(q => q.id))
    if (next.activePhaseExhausted) {
      if (snapshot.phase === 'chars' && !isCharRetryRound && retries.length) {
        setIsCharRetryRound(true)
        setCharQIdx(0)
      } else {
        setPhase(PHASE_ORDER[PHASE_ORDER.indexOf(snapshot.phase) + 1] ?? 'done')
      }
    }
    if (next.activeItemRemoved) {
      setWrongFeedback(null)
      setStrokeWrongMistakes(null)
    }
  }, [scopeKey, reviewHolds, builtPlan, getEnvelope, charRetryIds, isCharRetryRound])

  useEffect(() => {
    if (!isCharDataReady || !plan || phase === 'done') return
    const empty =
      (phase === 'cards' && (!cardPreviewEnabled || plan.cards.length === 0)) ||
      (phase === 'chars' && plan.charQuestions.length === 0) ||
      (phase === 'phrases' && plan.phraseItems.length === 0) ||
      (phase === 'poems' && plan.poems.length === 0) ||
      (phase === 'accumulation' && plan.accumulationItems.length === 0) ||
      (phase === 'passage' && plan.readingLessons.length === 0) ||
      (phase === 'blank' && plan.blankItems.length === 0) ||
      (phase === 'pinyin-write' && plan.pinyinWriteItems.length === 0)
    if (empty) goNextPhase(phase)
  }, [isCharDataReady, plan, phase, goNextPhase, cardPreviewEnabled])

  const currentCard = plan?.cards[cardIdx]
  const activeCharQuestions = useMemo(() => {
    if (!plan) return []
    if (!isCharRetryRound) return plan.charQuestions
    const retrySet = new Set(charRetryIds)
    return plan.charQuestions.filter((question) => retrySet.has(question.id))
  }, [charRetryIds, isCharRetryRound, plan])
  const currentCharQ = activeCharQuestions[charQIdx] as CharPracticeQuestion | undefined
  const currentPhrase = plan?.phraseItems[phraseIdx]
  const currentPoem = plan?.poems[poemIdx]
  const currentBlank = plan?.blankItems[blankIdx]
  const currentReading = plan?.readingLessons[passageLessonIdx]
  const currentPassageBlank = currentReading?.blankItems[passageBlankIdx]
  const blankId = phase === 'chars' ? currentCharQ?.id : phase === 'phrases' ? currentPhrase?.id
    : phase === 'passage' ? currentPassageBlank?.id : currentBlank?.id
  const { value: preview, show: showBlank } = useBlankPreview(JSON.stringify([user?.id, scopeKey, phase, blankId]))
  const selection = wrongFeedback?.selected ?? preview
  const currentPinyinWrite = plan?.pinyinWriteItems[pinyinWriteIdx]

  const phraseOptions = useMemo(() => {
    if (!currentPhrase) return []
    const pool = filtered.flatMap((f) => [...f.group.recognize, ...f.group.write])
    const seed = hashSeed(currentPhrase.id, 11)
    return buildPhraseOptions(currentPhrase, [...new Set(pool)], seed)
  }, [currentPhrase, filtered])

  const blankOptions = currentBlank?.options ?? []
  const passageBlankOptions = currentPassageBlank?.options ?? []

  const currentReadingMeta = useMemo(() => {
    if (!currentReading) return null
    const lessonRow = findLessonRow(lessons, currentReading.lessonKey, bookSlug)
    const group = getLessonGroup(lessonGroups, currentReading.lessonKey, bookSlug)
    const passage = getLessonPassage(currentReading.lessonKey, bookSlug)
    const unitLessons = lessonRow ? lessons.filter((l) => l.unit === lessonRow.unit) : []
    const display = lessonRow ? getLessonDisplayInfo(lessonRow, unitLessons) : null
    return {
      lessonRow,
      group,
      paragraphs: passage?.paragraphs ?? [],
      bookLessonNo: display?.bookLessonNo ?? null,
    }
  }, [bookSlug, currentReading, lessonGroups, lessons])

  const phraseCharOptions = useMemo(() => {
    if (!currentCharQ || currentCharQ.kind !== 'phrase-char') return []
    const pool = filtered.flatMap((f) => [...f.group.recognize, ...f.group.write])
    const seed = hashSeed(currentCharQ.id, 11)
    return buildPhraseOptions(currentCharQ.item, [...new Set(pool)], seed)
  }, [currentCharQ, filtered])

  const favorite = useMemo((): Favorite | undefined => {
    if (phase === 'chars' && currentCharQ?.kind === 'stroke') return writingFavorite(bookSlug,currentCharQ.char)
    if (phase === 'chars' && currentCharQ?.kind === 'recognize' && plan) {
      const pool = [...new Set(plan.cards.map(c => c.pinyin))]
      return soundFavorite(bookSlug,currentCharQ,pool,buildPinyinOptions(currentCharQ,pool,hashSeed(currentCharQ.id,7)))
    }
    if (phase === 'pinyin-write' && currentPinyinWrite) return {
      book:bookSlug, question_key:'word:' + currentPinyinWrite.word, category:'看拼音写词',
      title:currentPinyinWrite.word + ' · ' + currentPinyinWrite.lessonTitle, payload:{ type:'word',item:currentPinyinWrite },
    }
    const phrase = phase === 'phrases' ? currentPhrase
      : phase === 'chars' && currentCharQ?.kind === 'phrase-char' ? currentCharQ.item : undefined
    const blank = phase === 'blank' ? currentBlank
      : phase === 'passage' && passageStep === 'blank' ? currentPassageBlank : undefined
    const item = phrase ?? blank
    if (!item) return
    const prompt = phrase?.display ?? blank!.prompt
    return { book:bookSlug, question_key:'choice:' + item.id, title:prompt, category:phrase ? '组词' : '课文填空',
      payload:{ type:'choice', prompt, answer:item.answer, lesson:item.lessonKey,
        options:blank?.options ?? (phase === 'chars' ? phraseCharOptions : phraseOptions) } }
  }, [phase,currentCharQ,bookSlug,plan,currentPinyinWrite,currentPhrase,currentBlank,passageStep,currentPassageBlank,phraseCharOptions,phraseOptions])

  const clearQuestionFeedback = useCallback(() => {
    setWrongFeedback(null)
    setStrokeWrongMistakes(null)
  }, [])

  const advanceCharQuestion = useCallback(() => {
    if (!plan) return
    clearQuestionFeedback()
    if (charQIdx + 1 >= activeCharQuestions.length) {
      if (!isCharRetryRound && charRetryIds.length > 0) {
        setIsCharRetryRound(true)
        setCharQIdx(0)
        return
      }
      goNextPhase('chars')
      setCharQIdx(0)
      setIsCharRetryRound(false)
      setCharRetryIds([])
    } else {
      setCharQIdx((i) => i + 1)
    }
  }, [
    activeCharQuestions.length,
    charQIdx,
    charRetryIds.length,
    clearQuestionFeedback,
    goNextPhase,
    isCharRetryRound,
    plan,
  ])

  const advancePhraseQuestion = useCallback(() => {
    if (!plan) return
    clearQuestionFeedback()
    if (phraseIdx + 1 >= plan.phraseItems.length) {
      goNextPhase('phrases')
      setPhraseIdx(0)
    } else {
      setPhraseIdx((i) => i + 1)
    }
  }, [clearQuestionFeedback, goNextPhase, phraseIdx, plan])

  const advanceBlankQuestion = useCallback(() => {
    if (!plan) return
    clearQuestionFeedback()
    if (blankIdx + 1 >= plan.blankItems.length) {
      goNextPhase('blank')
      setBlankIdx(0)
    } else {
      setBlankIdx((i) => i + 1)
    }
  }, [blankIdx, clearQuestionFeedback, goNextPhase, plan])

  const finishReadingLesson = useCallback(() => {
    if (!plan) return
    clearQuestionFeedback()
    if (passageLessonIdx + 1 >= plan.readingLessons.length) {
      goNextPhase('passage')
      setPassageLessonIdx(0)
      setPassageStep('read')
      setPassageBlankIdx(0)
    } else {
      setPassageLessonIdx((i) => i + 1)
      setPassageStep('read')
      setPassageBlankIdx(0)
    }
  }, [clearQuestionFeedback, goNextPhase, passageLessonIdx, plan])

  const onFinishedRead = useCallback(() => {
    if (!currentReading) return
    if (currentReading.blankItems.length === 0) {
      finishReadingLesson()
      return
    }
    setPassageStep('blank')
    setPassageBlankIdx(0)
  }, [currentReading, finishReadingLesson])

  const advancePassageBlankQuestion = useCallback(() => {
    if (!plan || !currentReading) return
    clearQuestionFeedback()
    if (passageBlankIdx + 1 >= currentReading.blankItems.length) {
      finishReadingLesson()
    } else {
      setPassageBlankIdx((i) => i + 1)
    }
  }, [clearQuestionFeedback, currentReading, finishReadingLesson, passageBlankIdx, plan])

  const handleChoiceAnswer = useCallback(
    (
      selected: string,
      item: { id: string; answer: string },
      advance: () => void,
      track: { lessonKey: string | null; phaseName: string },
    ) => {
      const correct = selected === item.answer
      const submit = () => {
        recordLessonAnswer(track.lessonKey, track.phaseName, correct)
        void recordReward('choice:' + item.id, correct)
        if (correct) advance()
        else setWrongFeedback({ selected, correct: item.answer })
      }
      if (correct) showBlank(selected, submit)
      else submit()
    },
    [recordReward, recordLessonAnswer, showBlank],
  )

  const [lastTeachKey,setLastTeachKey] = useState('')
  const handleCharAnswer = useCallback(
    (correct: boolean, q: CharPracticeQuestion, wrong?: { selected: string; correct: string }, answeredAt?: string) => {
      // 写字表的拼音选择题只记本次答题成绩。它不能证明已经会写，
      // 也不能覆盖同课识字表中另一种读音的掌握情况。
      if (q.kind === 'recognize' && q.readingSource === '识字表') {
        if (correct) setLastTeachKey(q.charKey + '::pinyin')
        recordBatch([{ charKey: q.charKey, track: 'recognize', correct, answeredAt: new Date().toISOString() }], 'session')
      } else if (q.kind === 'stroke') {
        recordBatch([{ charKey: q.charKey, track: 'write', correct, answeredAt }], 'session')
      }
      if (!correct && !isCharRetryRound) {
        setCharRetryIds((previous) => (previous.includes(q.id) ? previous : [...previous, q.id]))
      }
      if (plan) {
        recordLessonAnswer(
          lessonKeyForCharQuestion(q, plan.cards),
          phaseForCharQuestion(q),
          correct,
        )
      }
      void recordReward(q.kind === 'phrase-char' ? 'choice:' + q.item.id
        : (q.kind === 'stroke' ? 'write:' : 'recognize:') + q.char, correct)
      if (correct) {
        advanceCharQuestion()
      } else if (wrong) {
        setWrongFeedback(wrong)
      }
    },
    [advanceCharQuestion, recordReward, isCharRetryRound, plan, recordBatch, recordLessonAnswer],
  )

  if (isCharDataReady && !plan) return <p role="status">正在恢复练习…</p>
  if (!isCharDataReady || !plan) {
    return <p className="p-6 text-center text-sm text-amber-900">字库未就绪</p>
  }

  if (filtered.length === 0 || (focus && plan.charQuestions.length === 0)) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="text-sm text-text-secondary">没有可练习的内容，请返回重新筛选。</p>
        <Button
          type="button"
          onClick={exitPractice}
          variant="solid"
          color="orange"
          size="2"
          className="mt-4"
        >
          {returnLabel}
        </Button>
      </div>
    )
  }

  return (
    <div className="cn-immersive-bg fixed inset-0 z-30 overflow-y-auto">
      <div className={`mx-auto flex min-h-full flex-col px-4 py-4 ${
        phase === 'poems' || phase === 'accumulation' ? 'max-w-5xl' : 'max-w-2xl'
      }`}>
        {stashToast && (
          <StickerCard
            role="status"
            radius="lg"
            size="sm"
            tone="success"
            className="fixed top-4 left-1/2 z-50 -translate-x-1/2 text-sm font-bold text-emerald-800"
          >
            {stashToast}
          </StickerCard>
        )}

        <header className="mb-3 flex items-center gap-2">
          <Button type="button" onClick={exitPractice} variant="outline" color="gray" size="1">
            ← 退出
          </Button>
          {phase !== 'done' && (
            <Button
              type="button"
              onClick={() => void stashAndExit()}
              disabled={isStashing}
              variant="soft"
              color="orange"
              size="1"
            >
              {isStashing ? '暂存中…' : '💾 暂存'}
            </Button>
          )}
          {favorite && <FavoriteButton compact question={favorite} />}
          <span className="min-w-0 text-sm font-extrabold text-text-primary">
            {phase === 'chars' ? (isCharRetryRound ? '错题补练' : charPhaseLabel) : PHASE_LABEL[phase]}
          </span>
          {phase !== 'done' && (
            <div className="ml-auto flex items-center gap-1 text-xs font-bold text-orange-800">
              <ColoredStar color="cloud" size={16} />
              {pendingReward}
            </div>
          )}
        </header>

        <PracticeCompanion key={scopeKey} subject="chinese" compact track={['characters','special']} pulse={pulse}
          summary={phase === 'done'} silent={phase === 'pinyin-write' || phase === 'poems' || (phase === 'chars' && currentCharQ?.kind === 'stroke')} />
        {phase !== 'done' && (
          <StickerCard size="sm" radius="md" className="mb-4">
            {phase === 'poems' || phase === 'accumulation' ? (
              <span className="text-xs font-bold text-text-secondary">
                {phase === 'poems' ? '整首通过得 5 朵云' : '整条通过得 3 朵云'}，每天限一次
              </span>
            ) : <StarProgressBar
              color="cloud"
              value={pendingReward}
              target={Math.max(1, plan.possibleClouds)}
              label="本轮云朵（暂计）"
              compact
            />}
          </StickerCard>
        )}

        {phase === 'cards' && currentCard && (
          <div className="flex flex-1 flex-col">
            <p className="mb-3 text-center text-xs font-semibold text-amber-900">
              卡片 {cardIdx + 1} / {plan.cards.length}
            </p>
            <CharFlashCard
              key={`${currentCard.lessonKey}::${currentCard.charKey}::${currentCard.pinyin}`}
              data={{
                char: currentCard.char,
                pinyin: currentCard.pinyin,
                lessonKey: currentCard.lessonKey,
                reviewHolds,
                unit: currentCard.unit,
                unitLessonNo: currentCard.unitLessonNo,
                bookLessonNo: currentCard.bookLessonNo,
                lessonTitle: currentCard.lessonTitle,
                radical: getCharProfile(currentCard.charKey)?.radical,
                radicalName: getCharProfile(currentCard.charKey)?.radicalName,
                structure: getCharProfile(currentCard.charKey)?.structure,
                phrases: getCharProfile(currentCard.charKey)?.phrases,
                strokeCount: getCharProfile(currentCard.charKey)?.strokeCount,
              }}
              flipped={flipped}
              onFlip={() => setFlipped((f) => !f)}
            />
            <div className="mt-6 flex justify-center gap-3">
              <Button
                type="button"
                disabled={cardIdx === 0}
                onClick={() => {
                  setCardIdx((i) => i - 1)
                  setFlipped(true)
                }}
                variant="outline"
                color="gray"
                size="2"
              >
                上一字
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (cardIdx + 1 >= plan.cards.length) {
                    goNextPhase('cards')
                    setCardIdx(0)
                    setFlipped(true)
                  } else {
                    setCardIdx((i) => i + 1)
                    setFlipped(true)
                  }
                }}
                variant="solid"
                color="orange"
                size="2"
              >
                {cardIdx + 1 >= plan.cards.length ? '开始测验' : '下一字'}
              </Button>
            </div>
          </div>
        )}

        {phase === 'chars' && currentCharQ && (
          <div className="cn-candy-choice-container flex flex-1 flex-col gap-4">
            <p className="text-center text-xs font-semibold text-text-secondary">
              {isCharRetryRound ? '错题补练' : '文字练习'} {charQIdx + 1} /{' '}
              {activeCharQuestions.length}
            </p>

            {isCharRetryRound && (
              <StickerCard
                size="sm"
                radius="md"
                tone="danger"
                className="text-center text-sm font-extrabold text-rose-700"
              >
                再练一次刚才做错的题，加深记忆
              </StickerCard>
            )}

            {currentCharQ.kind === 'recognize' && (
              <>
                <div className="text-center">
                  <p className="text-sm text-text-secondary">
                    {currentCharQ.phrases.length ? '选出这个字在词里的读音'
                      : `《${currentCharQ.lessonTitle}》· 选出${currentCharQ.readingSource}的单字读音`}
                  </p>
                  <div className="mt-4 flex justify-center">
                    <span className="cn-grid-cell cn-grid-cell-quiz">{currentCharQ.char}</span>
                  </div>
                  {currentCharQ.phrases.length ? (
                    <div className="mt-3 flex flex-wrap justify-center gap-2" aria-label="组词提示">
                      {currentCharQ.phrases.slice(0, 3)
                        .map((phrase) => (
                          <span
                            key={phrase}
                            className="rounded-full border-2 border-sky-200 bg-sky-50 px-3 py-1 text-base font-extrabold text-sky-900"
                          >
                            {phrase}
                          </span>
                        ))}
                    </div>
                  ) : null}
                </div>
                <div className="cn-candy-choice-grid">
                  {(() => {
                    const pool = [...new Set(plan.cards.map((c) => c.pinyin))]
                    const seed = hashSeed(currentCharQ.id, 7)
                    const opts = buildPinyinOptions(currentCharQ, pool, seed)
                    return opts.map((opt, optionIdx) => {
                      const locked = selection !== undefined
                      const isCorrect = opt === currentCharQ.pinyin
                      const isChosen = selection === opt
                      return (
                        <CandyChoiceButton
                          key={opt}
                          value={opt}
                          index={optionIdx}
                          presetSeed={hashSeed(currentCharQ.id, 31)}
                          locked={locked}
                          isCorrect={isCorrect}
                          isChosen={isChosen}
                          onClick={() => {
                            if (isCorrect) showBlank(opt, () => handleCharAnswer(true, currentCharQ))
                            else handleCharAnswer(false, currentCharQ, { selected: opt, correct: currentCharQ.pinyin })
                          }}
                        />
                      )
                    })
                  })()}
                </div>
                {wrongFeedback && currentCharQ.kind === 'recognize' && (
                  <WrongAnswerPanel correct={wrongFeedback.correct} onNext={advanceCharQuestion} />
                )}
              </>
            )}

            {currentCharQ.kind === 'stroke' && (
              <div className="flex flex-col items-center gap-3">
                <p className="text-sm font-semibold text-text-secondary">
                  按笔顺书写「{currentCharQ.char}」
                </p>
                {strokeWrongMistakes === null ? (
                  <CharWriter
                    key={currentCharQ.id}
                    char={currentCharQ.char}
                    mode="quiz"
                    showOutline={false}
                    showModes
                    onQuizComplete={({ totalMistakes, assisted, answeredAt }) => {
                      if (assisted) {
                        recordLessonAnswer(lessonKeyForCharQuestion(currentCharQ, plan.cards), 'stroke', 'practice')
                        advanceCharQuestion()
                        return
                      }
                      if (totalMistakes === 0) {
                        showBlank(currentCharQ.char, () => handleCharAnswer(true, currentCharQ, undefined, answeredAt))
                      } else {
                        void (async () => {
                          if (currentCharQ.kind === 'stroke') {
                            recordBatch([
                              { charKey: currentCharQ.charKey, track: 'write', correct: false, answeredAt },
                            ])
                          }
                          recordLessonAnswer(
                            lessonKeyForCharQuestion(currentCharQ, plan.cards),
                            'stroke',
                            false,
                          )
                          recordReward(null, false)
                          setStrokeWrongMistakes(totalMistakes)
                        })()
                      }
                    }}
                  />
                ) : (
                  <>
                    <p className="text-sm font-bold text-rose-700">
                      有 {strokeWrongMistakes} 处笔误，再练练「{currentCharQ.char}」
                    </p>
                    <WrongAnswerPanel correct={currentCharQ.char} onNext={advanceCharQuestion} />
                  </>
                )}
              </div>
            )}

            {currentCharQ.kind === 'phrase-char' && (
              <>
                <div className="text-center">
                  <p className="text-sm font-semibold text-amber-800">
                    词语检测 · 选出虚线上应填的字
                  </p>
                  <div className="mt-4">
                    <QuizBlankSentence display={currentCharQ.item.display} selection={selection} size="lg" />
                  </div>
                </div>
                <div className="cn-candy-choice-grid cn-candy-choice-grid--compact">
                  {phraseCharOptions.map((opt, optionIdx) => {
                    const locked = selection !== undefined
                    const isCorrect = opt === currentCharQ.item.answer
                    const isChosen = selection === opt
                    return (
                      <CandyChoiceButton
                        key={opt}
                        value={opt}
                        index={optionIdx}
                        presetSeed={hashSeed(currentCharQ.id, 37)}
                        locked={locked}
                        isCorrect={isCorrect}
                        isChosen={isChosen}
                        compact
                        onClick={() => {
                          if (isCorrect) showBlank(opt, () => handleCharAnswer(true, currentCharQ))
                          else handleCharAnswer(false, currentCharQ, { selected: opt, correct: currentCharQ.item.answer })
                        }}
                      />
                    )
                  })}
                </div>
                {wrongFeedback && currentCharQ.kind === 'phrase-char' && (
                  <WrongAnswerPanel correct={wrongFeedback.correct} onNext={advanceCharQuestion} />
                )}
              </>
            )}
          </div>
        )}

        {phase === 'phrases' && currentPhrase && (
          <div className="cn-candy-choice-container flex flex-1 flex-col gap-4">
            <p className="text-center text-xs font-semibold text-text-secondary">
              词汇练习 {phraseIdx + 1} / {plan.phraseItems.length}
            </p>
            <QuizBlankSentence display={currentPhrase.display} selection={selection} size="lg" />
            <div className="cn-candy-choice-grid cn-candy-choice-grid--compact">
              {phraseOptions.map((opt, optionIdx) => {
                const locked = selection !== undefined
                const isCorrect = opt === currentPhrase.answer
                const isChosen = selection === opt
                return (
                  <CandyChoiceButton
                    key={opt}
                    value={opt}
                    index={optionIdx}
                    presetSeed={hashSeed(currentPhrase.id, 41)}
                    locked={locked}
                    isCorrect={isCorrect}
                    isChosen={isChosen}
                    compact
                    onClick={() => handleChoiceAnswer(opt, currentPhrase, advancePhraseQuestion,
                      { lessonKey: currentPhrase.lessonKey, phaseName: 'phrase' })}
                  />
                )
              })}
            </div>
            {wrongFeedback && (
              <WrongAnswerPanel correct={wrongFeedback.correct} onNext={advancePhraseQuestion} />
            )}
          </div>
        )}

        {phase === 'poems' && currentPoem && (
          <div className="flex flex-1 flex-col">
            <p className="mb-2 text-center text-xs font-semibold text-amber-900">
              古诗词 {poemIdx + 1} / {plan.poems.length}
            </p>
            <PoemRecite embedded
              book={bookSlug}
              poem={currentPoem}
              onComplete={(score) => {
                const result = score === null ? 'practice' : score >= 60
                recordLessonAnswer(
                  lessonKeyForPoem(
                    currentPoem,
                    filtered.map((f) => f.lesson),
                  ),
                  'poems',
                  result,
                )
                if (result !== 'practice') recordReward(null, result)
                if (poemIdx + 1 >= plan.poems.length) {
                  goNextPhase('poems')
                  setPoemIdx(0)
                } else {
                  setPoemIdx((i) => i + 1)
                }
              }}
            />
          </div>
        )}

        {phase === 'accumulation' && (
          <AccumulationQuizRunner
            book={bookSlug}
            items={plan.accumulationItems}
            index={accIdx}
            onIndexChange={setAccIdx}
            onAnswer={(item, correct) => {
              const sourceKey = filtered.find(
                (f) => localLessonKey(f.lesson.lessonKey) === accumulationLessonKey(item),
              )?.lesson.lessonKey ?? null
              recordLessonAnswer(sourceKey, 'accumulation', correct ?? 'practice')
              if (correct !== null) recordReward(null, correct)
              clearQuestionFeedback()
            }}
            onComplete={() => {
              setAccIdx(0)
              goNextPhase('accumulation')
            }}
          />
        )}

        {phase === 'passage' && currentReading && passageStep === 'read' && currentReadingMeta && (
          <div className="flex flex-1 flex-col">
            <p className="mb-3 text-center text-xs font-semibold text-amber-900">
              阅读 {passageLessonIdx + 1} / {plan.readingLessons.length}
            </p>
            <LessonPassageReader
              lessonKey={currentReading.lessonKey}
              bookSlug={bookSlug}
              lessonTitle={currentReading.lessonTitle}
              unit={currentReadingMeta.lessonRow?.unit ?? null}
              bookLessonNo={currentReadingMeta.bookLessonNo}
              paragraphs={currentReadingMeta.paragraphs}
              recognize={currentReadingMeta.group?.recognize ?? []}
              recognizePinyin={currentReadingMeta.group?.recognizePinyin ?? []}
              write={currentReadingMeta.group?.write ?? []}
              writePinyin={currentReadingMeta.group?.writePinyin ?? []}
              recallPhrases={currentReadingMeta.lessonRow?.recallPhrases ?? []}
              footer={
                <div className="mt-6 flex flex-col gap-4">
                  <PassageRecorder
                    bookSlug={bookSlug}
                    lessonKey={currentReading.lessonKey}
                    lessonTitle={currentReading.lessonTitle}
                  />
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      onClick={onFinishedRead}
                      variant="solid"
                      color="orange"
                      size="2"
                    >
                      {currentReading.blankItems.length > 0 ? '读完了，开始回想' : '读完了'}
                    </Button>
                  </div>
                </div>
              }
            />
          </div>
        )}

        {phase === 'passage' &&
          currentPassageBlank &&
          passageStep === 'blank' &&
          currentReading && (
            <div className="cn-candy-choice-container flex flex-1 flex-col gap-4">
              <p className="text-center text-xs font-semibold text-text-secondary">
                回想 {passageBlankIdx + 1} / {currentReading.blankItems.length}
                {' · '}
                {currentReading.lessonTitle}
              </p>
              <p className="text-center text-sm font-semibold text-amber-800">
                {currentPassageBlank.blankKind === 'word'
                  ? '选出虚线上应填的词语'
                  : '选出虚线上应填的字'}
              </p>
              <StickerCard elevation="sm" radius="md">
                <QuizBlankSentence display={currentPassageBlank.prompt} selection={selection} size="md" align="start" />
              </StickerCard>
              <div className="cn-candy-choice-grid cn-candy-choice-grid--compact">
                {passageBlankOptions.map((opt, optionIdx) => {
                  const locked = selection !== undefined
                  const isCorrect = opt === currentPassageBlank.answer
                  const isChosen = selection === opt
                  return (
                    <CandyChoiceButton
                      key={opt}
                      value={opt}
                      index={optionIdx}
                      presetSeed={hashSeed(currentPassageBlank.id, 43)}
                      locked={locked}
                      isCorrect={isCorrect}
                      isChosen={isChosen}
                      compact
                      onClick={() => handleChoiceAnswer(opt, currentPassageBlank, advancePassageBlankQuestion,
                        { lessonKey: currentReading.lessonKey, phaseName: 'passage' })}
                    />
                  )
                })}
              </div>
              {wrongFeedback && (
                <WrongAnswerPanel
                  correct={wrongFeedback.correct}
                  onNext={advancePassageBlankQuestion}
                />
              )}
            </div>
          )}

        {phase === 'blank' && currentBlank && (
          <div className="flex flex-1 flex-col gap-4">
            <p className="text-center text-xs font-semibold text-text-secondary">
              填空题 {blankIdx + 1} / {plan.blankItems.length}
            </p>
            <p className="text-center text-sm font-semibold text-amber-800">
              {currentBlank.blankKind === 'word'
                ? '选出虚线上应填的词语'
                : '选出虚线上应填的字'}
              {' · '}
              {currentBlank.lessonTitle}
            </p>
            <StickerCard elevation="sm" radius="md">
              <QuizBlankSentence display={currentBlank.prompt} selection={selection} size="md" align="start" />
            </StickerCard>
            <div className="grid grid-cols-4 gap-3">
              {blankOptions.map((opt) => {
                const locked = selection !== undefined
                const isCorrect = opt === currentBlank.answer
                const isChosen = selection === opt
                return (
                  <Button
                    key={opt}
                    type="button"
                    aria-disabled={locked}
                    onClick={() => {
                      if (locked) return
                      handleChoiceAnswer(opt, currentBlank, advanceBlankQuestion,
                        { lessonKey: currentBlank.lessonKey, phaseName: 'passage' })
                    }}
                    variant={!locked ? 'outline' : isCorrect || isChosen ? 'solid' : 'soft'}
                    color={!locked ? 'amber' : isCorrect ? 'jade' : isChosen ? 'red' : 'gray'}
                    size="3"
                    radius="full"
                    className="w-full"
                  >
                    {opt}
                  </Button>
                )
              })}
            </div>
            {wrongFeedback && (
              <WrongAnswerPanel correct={wrongFeedback.correct} onNext={advanceBlankQuestion} />
            )}
          </div>
        )}

        {phase === 'pinyin-write' && currentPinyinWrite && (
          <div className="flex flex-1 flex-col">
            <p className="mb-3 text-center text-xs font-semibold text-amber-900">
              看拼写字 {pinyinWriteIdx + 1} / {plan.pinyinWriteItems.length} ·{' '}
              {currentPinyinWrite.lessonTitle}
            </p>
            <PinyinWriteRunner
              key={currentPinyinWrite.id}
              item={currentPinyinWrite}
              onComplete={async (result) => {
                recordLessonAnswer(currentPinyinWrite.lessonKey, 'pinyin-write', result)
                if (result !== 'practice') recordReward('word:' + currentPinyinWrite.word, result)
                if (pinyinWriteIdx + 1 >= plan.pinyinWriteItems.length) {
                  goNextPhase('pinyin-write')
                  setPinyinWriteIdx(0)
                } else {
                  setPinyinWriteIdx((i) => i + 1)
                }
              }}
            />
          </div>
        )}

        {phase === 'done' && (
          <StickerCard
            size="lg"
            className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center text-center"
          >
            <h2 className="text-xl font-extrabold text-text-primary">练习完成！</h2>
            {correctCounts.total > 0 && <PracticeScore correct={correctCounts.correct} graded={correctCounts.total} />}
            <p className="mt-2 text-sm text-text-secondary">
              {settlement === 'saved' ? '已保存' :
                settlement === 'failed' ? '结算未成功，进度已保留' : '正在保存练习…'}
            </p>
            {(plan.poems.length > 0 || plan.accumulationItems.length > 0) && (
              <p className="text-sm text-text-secondary">古诗和日积月累按整首、整条另计，待批内容在批改通过后到账。</p>
            )}
            {settlement === 'saved' && receipt && (
              <PracticePetReward talent={plan.pinyinWriteItems.length > 0} subject={receipt.source} amount={receipt.amount} />
            )}
            {settlement === 'saved' && lastTeachKey && <PracticeCompanion subject="chinese" teachingTarget={lastTeachKey} />}
            {settlement === 'failed' && (
              <Button type="button" onClick={() => {
                planSettleDoneRef.current = false
                if (user && planId) chineseRoadmapPlansStore.invalidate(user.id)
                setSettlement('waiting')
              }}>重新结算</Button>
            )}
            {!!correctCounts.practice && <p className="mt-1 text-sm text-text-secondary">
              另有 {correctCounts.practice} 题仅练写或待批，不计分
            </p>}
            <Button
              type="button"
              onClick={exitPractice}
              variant="solid"
              color="orange"
              size="2"
              className="mt-6"
            >
              {returnLabel}
            </Button>
          </StickerCard>
        )}
      </div>
    </div>
  )
}
