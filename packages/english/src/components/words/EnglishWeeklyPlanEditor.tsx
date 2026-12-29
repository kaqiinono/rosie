'use client'

import { useState, useMemo, useCallback, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { DailyPlanLessonMode, EnglishPlanPractice, WordEntry, WeeklyPlan, WeeklyPlanDay } from '@rosie/core'
import {
  buildAutoAssignedPlan,
  buildDailyWordEntryIds,
  dailyLessonKey,
  planWordKey,
  QUOTA_ALL,
  classifyPlanWords,
  getOrderedLessons,
  getAllStages,
  compareStages,
  englishPlanDisplayName,
  wordKey,
  lessonChipTag,
} from '../../utils/english-helpers'
import { CONSOLIDATE_PASS_STAGE } from '@rosie/core'
import { useAuth } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { wordEntriesStore } from '../../hooks/useWordData'
import { usePlanEditorLevels } from '../../hooks/usePlanEditorLevels'
import { englishWeeklyPlansStore, useWeeklyPlan } from '../../hooks/useWeeklyPlan'
import { englishPlanToday } from '../../utils/englishPlanDate'
import { buildConfiguredPlanDays, selectedPlanWordTypes } from '../../utils/configuredEnglishPlan'
import { supportsPlanType } from '../../utils/planQuestionMaterials'
import { findPassage, findSentenceForWord } from '../../utils/reading-data'
import EnglishPlanPracticeOptions, { DEFAULT_ENGLISH_PLAN_PRACTICE } from './EnglishPlanPracticeOptions'
import { todayStr } from '@rosie/core'
import {
  lessonKey,
  cmpLesson,
  inferLessonQuotasFromAssignments,
  hydrateLessonKindOverridesFromPlan,
  buildArrangeBaselineKey,
  loadCachedLessons,
  loadCachedStages,
  saveCachedLessons,
  saveCachedStages,
  getDayLabel,
  fmtShortDate,
  QuotaPicker,
  addPlanDays,
  countPlanDays,
  fmtPlanRange,
  planEndDate,
  getOccupiedPlanDates,
  planRangeOverlapsOccupied,
  suggestAvailablePlanRange,
  inferBatchModeFromPlan,
} from './english-weekly-plan-shared'
import PlanDateRangePicker from './PlanDateRangePicker'
import PlanWordPreview from './PlanWordPreview'
import DailyPlanRangeFilter from './vocab-range-filter/DailyPlanRangeFilter'
import { parsePlanLessons } from '../../utils/weeklyPlanPayload'
import { dailySelectionFromPlan } from '../../utils/dailyPlanSelection'
import VocabRangeFilter from './vocab-range-filter/VocabRangeFilter'
import {
  lessonKeysToPendingLessons,
  pendingLessonsToLessonKeys,
  pruneLessonsForStages,
  pruneUnitsForStages,
  toggleUnitSelection,
} from './vocab-range-filter/useVocabRangeFilter'
import { Button, Checkbox, Flex, IconButton, Spinner, Switch, Text, TextField } from '@rosie/ui/themes'

type DailySelection = NonNullable<WeeklyPlan['dailySelection']>
type PlanLesson = { stage?: string; unit: string; lesson: string }

function editorLessonKey(lesson: PlanLesson) {
  return lesson.stage === undefined ? lessonKey(lesson) : dailyLessonKey(lesson)
}

interface Props {
  vocab: WordEntry[]
  editPlanId?: string
  onPlanSaved?: (owner: string, plan: WeeklyPlan) => Promise<void>
  createDailyPlan?: boolean
  chooseDailyDate?: boolean
}

export default function EnglishWeeklyPlanEditor({ vocab, editPlanId, onPlanSaved, createDailyPlan = false, chooseDailyDate = false }: Props) {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const { masteryMap, entryScopeReady: vocabReady, entryScopeError: vocabError } = useWordsContext()

  const { allPlans, savePlan, renamePlan, isLoading, error: loadError } = useWeeklyPlan(user)
  const multiDayPlans = useMemo(() => allPlans.filter(plan => plan.planKind !== 'daily'), [allPlans])
  const isDailyPlan = createDailyPlan || allPlans.some(plan => plan.id === editPlanId && plan.planKind === 'daily')
  const [saving, setSaving] = useState(false)
  const [planName, setPlanName] = useState('')
  const [initializedForm, setInitializedForm] = useState('')
  const formKey = JSON.stringify([user?.id, editPlanId, createDailyPlan, chooseDailyDate])
  const [saveError, setSaveError] = useState('')
  const [dateConfirmed, setDateConfirmed] = useState(!chooseDailyDate)
  const [practice, setPractice] = useState<EnglishPlanPractice | undefined>(
    editPlanId ? undefined : DEFAULT_ENGLISH_PLAN_PRACTICE,
  )
  const [manualModeConfirmed, setManualModeConfirmed] = useState(false)
  const [previewOverrides, setPreviewOverrides] = useState<Record<string, number>>({})
  const [confirmedPreview, setConfirmedPreview] = useState<string | null>(null)

  // step: 'list' | 'params' | 'arrange'
  const [step, setStep] = useState<'params' | 'arrange'>('params')
  const [isEditingPlan, setIsEditingPlan] = useState(false)
  /** Plan being edited (same form as create); keeps id/progress/weekCompletion until save. */
  const [editingPlan, setEditingPlan] = useState<WeeklyPlan | null>(null)
  /** When unchanged from open-edit, arrange step reuses existing `days` layout. */
  const [editArrangeBaselineKey, setEditArrangeBaselineKey] = useState<string | null>(null)
  const [pendingLessons, setPendingLessons] = useState<{ unit: string; lesson: string }[]>([])
  const [dailySelection, setDailySelection] = useState<DailySelection>({ stages: [], units: [], lessons: [] })
  /** Single vocab library (stage) that filters the lesson picker. */
  const [selectedStage, setSelectedStage] = useState('')
  const [selectedUnits, setSelectedUnits] = useState<Set<string>>(new Set())
  // per-lesson daily quota: key = "unit::lesson"
  const [lessonQuotas, setLessonQuotas] = useState<Record<string, number>>({})
  /** User picks 必记/预习 per lesson; keys may include deselected lessons (ignored below). */
  const [lessonKindOverrides, setLessonKindOverrides] = useState<
    Record<string, 'consolidate' | 'preview'>
  >({})
  /** Single lesson key marked as this week's 重点 (focus). Mutually exclusive across lessons,
   *  must be a 必记 lesson; auto-clears when the lesson is removed or flipped to 预习. */
  const [focusLessonOverride, setFocusLessonOverride] = useState<string | null>(null)
  const [dailyLessonModes, setDailyLessonModes] = useState<Record<string, DailyPlanLessonMode>>({})
  const [planStartDate, setPlanStartDate] = useState(() => createDailyPlan ? englishPlanToday() : todayStr())
  const [planEndDateStr, setPlanEndDateStr] = useState(() => createDailyPlan ? englishPlanToday() : addPlanDays(todayStr(), 6))
  const [editingPlanStart, setEditingPlanStart] = useState<string | null>(null)
  /** Manual per-lesson quotas when enabled; otherwise automatically spread all words. */
  const [batchMode, setBatchMode] = useState(false)
  const [originalSettings, setOriginalSettings] = useState<{ key: string; settings: string }>()
  const settings = editPlanId ? JSON.stringify([
    planStartDate, planEndDateStr, selectedStage, dailySelection, pendingLessons, lessonQuotas, lessonKindOverrides,
    dailyLessonModes, focusLessonOverride, batchMode, practice, previewOverrides,
  ]) : ''
  if (editPlanId && initializedForm === formKey && originalSettings?.key !== formKey) {
    setOriginalSettings({ key: formKey, settings })
  }
  // Show the same fallback as the plan list without saving it as a custom name.
  const customName = editingPlan && !editingPlan.name && planName.trim() === englishPlanDisplayName(editingPlan)
    ? ''
    : planName.trim()
  const onlyNameChanged = Boolean(editingPlan?.id && initializedForm === formKey &&
    originalSettings?.settings === settings && customName !== (editingPlan.name ?? ''))

  // arrange-step state
  const [draftDays, setDraftDays] = useState<WeeklyPlanDay[]>([])
  const [unassignedKeys, setUnassignedKeys] = useState<string[]>([])
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set())
  // drag-and-drop state: dragOverIdx uses -1 for the unassigned pool, 0..N-1 for day rows
  const [draggedKeys, setDraggedKeys] = useState<string[] | null>(null)
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)

  const orderedLessons = useMemo(() => getOrderedLessons(vocab), [vocab])

  const allStages = useMemo(() => getAllStages(vocab), [vocab])

  // Unique (unit, lesson) pairs carrying their vocab library (stage), sorted ascending
  // by unit then lesson. Drives the lesson picker; also used to look up a lesson's stage.
  const orderedLessonsFull = useMemo(() => {
    const seen = new Map<string, { unit: string; lesson: string; stage: string }>()
    for (const w of vocab) {
      const k = `${w.unit}::${w.lesson}`
      if (!seen.has(k)) seen.set(k, { unit: w.unit, lesson: w.lesson, stage: w.stage ?? '' })
    }
    return [...seen.values()].sort(cmpLesson)
  }, [vocab])

  const lessonStageMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const l of orderedLessonsFull) map.set(lessonKey(l), l.stage)
    return map
  }, [orderedLessonsFull])

  const filterLessonKeys = useMemo(
    () => pendingLessonsToLessonKeys(pendingLessons),
    [pendingLessons],
  )

  const handlePlanStagesChange = useCallback(
    (value: string | Set<string>) => {
      const nextStage = value as string
      const nextStages = nextStage ? new Set([nextStage]) : new Set<string>()
      setSelectedStage(nextStage)
      setSelectedUnits((prev) => pruneUnitsForStages(prev, vocab, nextStages))
      setPendingLessons((prev) => {
        const nextKeys = pruneLessonsForStages(
          pendingLessonsToLessonKeys(prev),
          orderedLessonsFull,
          nextStages,
        )
        setFocusLessonOverride((focus) => (focus && nextKeys.has(focus) ? focus : null))
        return lessonKeysToPendingLessons(nextKeys)
      })
    },
    [vocab, orderedLessonsFull],
  )

  const handlePlanToggleUnit = useCallback(
    (unit: string) => {
      const next = toggleUnitSelection(selectedUnits, filterLessonKeys, unit)
      setSelectedUnits(next.units)
      setPendingLessons(lessonKeysToPendingLessons(next.lessons))
      setFocusLessonOverride((prev) => (prev && next.lessons.has(prev) ? prev : null))
    },
    [selectedUnits, filterLessonKeys],
  )

  const handlePlanLessonsChange = useCallback((keys: Set<string>) => {
    setPendingLessons(lessonKeysToPendingLessons(keys))
    setFocusLessonOverride((prev) => (prev && keys.has(prev) ? prev : null))
  }, [])

  const baseLessons: PlanLesson[] = isDailyPlan ? dailySelection.lessons : pendingLessons

  /** Stable unit/lesson order for params UI — must not resort when 必记/预习 toggles. */
  const displayLessons = useMemo(() => [...baseLessons].sort(cmpLesson), [baseLessons])

  // Active lessons in *display* order: 必记 first, then 预习, each ascending by
  // unit/lesson. Used for plan persistence / arrange baseline only (not params UI).
  const activeLessons = useMemo(() => {
    return [...baseLessons].sort((a, b) => {
      const ra = (lessonKindOverrides[lessonKey(a)] ?? 'consolidate') === 'preview' ? 1 : 0
      const rb = (lessonKindOverrides[lessonKey(b)] ?? 'consolidate') === 'preview' ? 1 : 0
      return ra - rb || cmpLesson(a, b)
    })
  }, [baseLessons, lessonKindOverrides])
  const activeLesson = baseLessons[0] ?? null

  const lessonKinds = useMemo(() => {
    const out: Record<string, 'consolidate' | 'preview'> = {}
    for (const l of baseLessons) {
      const k = editorLessonKey(l)
      out[k] = isDailyPlan
        ? (dailyLessonModes[k] === 'preview' ? 'preview' : 'consolidate')
        : (lessonKindOverrides[k] ?? 'consolidate')
    }
    return out
  }, [baseLessons, lessonKindOverrides, dailyLessonModes, isDailyPlan])

  // 必记 lessons in *selection order* (earlier-selected = higher priority); 预习
  // lessons keep unit/lesson order so preview behavior stays unchanged.
  const consolidateLessons = useMemo(
    () =>
      displayLessons.filter((l) => (lessonKinds[editorLessonKey(l)] ?? 'consolidate') === 'consolidate'),
    [displayLessons, lessonKinds],
  )
  const previewLessons = useMemo(
    () => displayLessons.filter((l) => (lessonKinds[editorLessonKey(l)] ?? 'consolidate') === 'preview'),
    [displayLessons, lessonKinds],
  )

  const wordsByLesson = useMemo(() => {
    const groups = new Map<string, WordEntry[]>()
    for (const word of vocab) {
      const key = isDailyPlan ? dailyLessonKey(word) : lessonKey(word)
      const group = groups.get(key)
      if (group) group.push(word)
      else groups.set(key, [word])
    }
    return groups
  }, [vocab, isDailyPlan])

  const lessonGroup = useCallback((lesson: PlanLesson) => {
    const group = wordsByLesson.get(editorLessonKey(lesson)) ?? []
    return [...group].sort((a, b) => (masteryMap[wordKey(a)]?.stage ?? 0) - (masteryMap[wordKey(b)]?.stage ?? 0))
  }, [wordsByLesson, masteryMap])
  const consolidateGroups = useMemo(() => consolidateLessons.map(lessonGroup), [consolidateLessons, lessonGroup])
  const previewGroups = useMemo(() => previewLessons.map(lessonGroup), [previewLessons, lessonGroup])

  // Groups + per-group daily quotas fed to buildWeeklyPlan (index-aligned): every
  // lesson — 必记 and 预习 alike — is its own group with its own per-lesson daily quota.
  const planGroups = useMemo(() => {
    const g: WordEntry[][] = []
    consolidateGroups.forEach((grp) => {
      if (grp.length > 0) g.push(grp)
    })
    previewGroups.forEach((grp) => {
      if (grp.length > 0) g.push(grp)
    })
    return g
  }, [consolidateGroups, previewGroups])

  const planQuotas = useMemo(() => {
    const q: number[] = []
    consolidateLessons.forEach((l, i) => {
      if ((consolidateGroups[i]?.length ?? 0) > 0) q.push(lessonQuotas[lessonKey(l)] ?? 3)
    })
    previewLessons.forEach((l, i) => {
      if ((previewGroups[i]?.length ?? 0) > 0) q.push(lessonQuotas[lessonKey(l)] ?? 3)
    })
    return q
  }, [consolidateLessons, consolidateGroups, previewLessons, previewGroups, lessonQuotas])

  const lessonWords = useMemo(() => planGroups.flat(), [planGroups])

  const dailyWordEntryIds = useMemo(
    () => isDailyPlan ? buildDailyWordEntryIds(vocab, lessonWords, editingPlan?.dailyWordEntryIds) : undefined,
    [isDailyPlan, vocab, lessonWords, editingPlan?.dailyWordEntryIds],
  )
  const assignmentWordKey = useCallback((entry: WordEntry) => planWordKey({ dailyWordEntryIds }, entry), [dailyWordEntryIds])

  const inStage = useCallback((entry: WordEntry) => isDailyPlan || !selectedStage || entry.stage === selectedStage,
    [isDailyPlan, selectedStage])
  // Keep the level request independent of lesson goals, dates and daily quotas.
  const selectedEntries = useMemo(() => displayLessons
    .flatMap(lesson => wordsByLesson.get(editorLessonKey(lesson)) ?? [])
    .filter(inStage), [displayLessons, wordsByLesson, inStage])
  const { levels, retry: retryLevels } = usePlanEditorLevels(
    practice && initializedForm === formKey ? user?.id : undefined, vocab, selectedEntries,
  )
  const planWords = useMemo(() => new Map(lessonWords.filter(inStage).map(entry => [assignmentWordKey(entry), entry])),
    [lessonWords, inStage, assignmentWordKey])
  const isPreview = useCallback((entry: WordEntry) =>
    lessonKinds[isDailyPlan ? dailyLessonKey(entry) : lessonKey(entry)] === 'preview', [isDailyPlan, lessonKinds])

  const planDays = useMemo(
    () => countPlanDays(planStartDate, planEndDateStr),
    [planStartDate, planEndDateStr],
  )

  const occupiedDatesInForm = useMemo(
    () => getOccupiedPlanDates(multiDayPlans, editingPlanStart ?? undefined),
    [multiDayPlans, editingPlanStart],
  )

  const occupiedDailyDates = useMemo(() => new Set(
    isDailyPlan
      ? allPlans.filter(plan => plan.planKind === 'daily' && plan.id !== editPlanId).map(plan => plan.weekStart)
      : [],
  ), [isDailyPlan, editPlanId, allPlans])
  const dailyDateConflict = isDailyPlan && occupiedDailyDates.has(planStartDate)

  const rangeHasOverlap = useMemo(
    () => !isDailyPlan && planRangeOverlapsOccupied(planStartDate, planEndDateStr, occupiedDatesInForm),
    [planStartDate, planEndDateStr, occupiedDatesInForm, isDailyPlan],
  )

  const applySuggestedDateRange = useCallback(
    (fromDate: string) => {
      const occupied = getOccupiedPlanDates(multiDayPlans, editingPlanStart ?? undefined)
      const suggested = suggestAvailablePlanRange(occupied, fromDate, 7)
      if (suggested) {
        setPlanStartDate(suggested.start)
        setPlanEndDateStr(suggested.end)
      }
    },
    [multiDayPlans, editingPlanStart],
  )

  // Lookup map wordKey → WordEntry
  const keyToWord = useMemo(() => {
    const map = new Map<string, WordEntry>()
    for (const w of vocab) map.set(wordKey(w), w)
    return map
  }, [vocab])

  const openEditPlan = useCallback(
    (plan: WeeklyPlan) => {
      setPlanName(englishPlanDisplayName(plan))
      setPlanStartDate(plan.weekStart)
      setPlanEndDateStr(planEndDate(plan))
      setEditingPlanStart(plan.weekStart)
      setPractice(plan.practice)
      setManualModeConfirmed(Boolean(plan.practice && plan.practice.mode !== 'adaptive'))
      setPreviewOverrides(plan.practice?.previewDailyCounts ?? {})
      setConfirmedPreview(null)
      setEditingPlan(plan)
      setIsEditingPlan(true)
      setStep('params')
      if (plan.planKind === 'daily') {
        const selection = dailySelectionFromPlan(plan, vocab)
        setDailySelection(selection)
        setDailyLessonModes(Object.fromEntries(selection.lessons.map(lesson => {
          const key = editorLessonKey(lesson)
          return [key, plan.dailyLessonModes?.[key] ?? plan.dailyLessonModes?.[lessonKey(lesson)] ??
            (plan.previewLessonKeys?.includes(lessonKey(lesson)) ? 'preview' : 'consolidate')]
        })))
        return
      }
      const parsed = parsePlanLessons(plan)
      const lkinds = hydrateLessonKindOverridesFromPlan(plan, parsed, vocab)
      const quotas = inferLessonQuotasFromAssignments(plan, parsed, vocab)
      const planWordKeys = parsed.flatMap((l) =>
        vocab.filter((w) => w.unit === l.unit && w.lesson === l.lesson).map((w) => wordKey(w)),
      )
      const inferredBatch = inferBatchModeFromPlan(plan, planWordKeys)
      const baseline = buildArrangeBaselineKey(
        plan.weekStart,
        parsed,
        lkinds,
        quotas,
        inferredBatch,
      )
      const planStages = [
        ...new Set(parsed.map((l) => lessonStageMap.get(lessonKey(l)) ?? '').filter(Boolean)),
      ].sort(compareStages)
      // Plans are single-textbook; if an older plan spanned stages, keep the newest.
      const stage = planStages[0] ?? ''
      const stageLessons = stage
        ? parsed.filter((l) => (lessonStageMap.get(lessonKey(l)) ?? '') === stage)
        : parsed
      setBatchMode(inferredBatch)
      setSelectedStage(stage)
      setPendingLessons(stageLessons)
      setLessonQuotas(quotas)
      setLessonKindOverrides(lkinds)
      const stageLessonKeys = new Set(stageLessons.map(lessonKey))
      setFocusLessonOverride(
        plan.focusLessonKey && stageLessonKeys.has(plan.focusLessonKey)
          ? plan.focusLessonKey
          : null,
      )
      setEditArrangeBaselineKey(baseline)
      setSelectedUnits(new Set(stageLessons.map((lesson) => lesson.unit)))
    },
    [vocab, lessonStageMap],
  )

  useEffect(() => {
    if (isLoading || loadError || !vocabReady || editPlanId || initializedForm === formKey) return
    const latest = allStages[0] ?? ''
    const cachedLessons = loadCachedLessons()
    const cached = cachedLessons.filter((c) =>
      orderedLessonsFull.some(
        (o) => o.unit === c.unit && o.lesson === c.lesson && (!latest || o.stage === latest),
      ),
    )
    // Reset create-form state when vocab/stages become ready (external load).
    if (createDailyPlan) {
      let date = englishPlanToday()
      while (occupiedDailyDates.has(date)) date = addPlanDays(date, 1)
      setPlanStartDate(date)
      setPlanEndDateStr(date)

      const cachedStage = loadCachedStages()[0]
      const stage = cachedStage && allStages.includes(cachedStage) ? cachedStage : latest
      const lessons = cachedStage === stage ? cachedLessons.map(lesson => ({ ...lesson, stage }))
        .filter(lesson => wordsByLesson.has(dailyLessonKey(lesson))) : []
      setDailySelection({
        stages: stage || lessons.length ? [stage] : [],
        units: [...new Set(lessons.map(lesson => lesson.unit))].map(unit => ({ stage, unit })),
        lessons,
      })
    }
    setSelectedStage(latest)
    setPlanName('')
    setPendingLessons(cached)
    setSelectedUnits(new Set(cached.map((c) => c.unit)))
    setLessonKindOverrides({})
    setLessonQuotas({})
    setFocusLessonOverride(null)
    setBatchMode(false)
    setIsEditingPlan(false)
    setEditingPlan(null)
    setEditingPlanStart(null)
    setEditArrangeBaselineKey(null)
    setStep('params')
    if (!createDailyPlan) applySuggestedDateRange(todayStr())
    setInitializedForm(formKey)
  }, [isLoading, loadError, vocabReady, editPlanId, initializedForm, formKey, orderedLessonsFull, wordsByLesson, allStages, applySuggestedDateRange, createDailyPlan, occupiedDailyDates])

  useEffect(() => {
    if (!editPlanId || isLoading || loadError || !vocabReady || initializedForm === formKey) return
    const plan = allPlans.find((p) => p.id === editPlanId)
    if (plan) {
      openEditPlan(plan)
      setInitializedForm(formKey)
    }
  }, [editPlanId, isLoading, loadError, vocabReady, initializedForm, formKey, allPlans, openEditPlan])

  const computeRolloverKeys = useCallback(
    (days: WeeklyPlanDay[], unassigned: string[]) => {
      if (isEditingPlan || isDailyPlan) return []
      const prevPlan = multiDayPlans
        .filter((p) => planEndDate(p) < planStartDate)
        .sort((a, b) => planEndDate(b).localeCompare(planEndDate(a)))[0]
      if (!prevPlan) return []
      const prevKindMap = classifyPlanWords(prevPlan, vocab)
      return [...prevKindMap.entries()]
        .filter(([key, kind]) => {
          if (kind !== 'consolidate') return false
          const m = masteryMap[key]
          return !m || (m.stage ?? 0) < CONSOLIDATE_PASS_STAGE
        })
        .map(([key]) => key)
        .filter((k) => !days.some((d) => d.newWordKeys.includes(k)) && !unassigned.includes(k))
    },
    [isEditingPlan, isDailyPlan, multiDayPlans, planStartDate, vocab, masteryMap],
  )

  const configured = useMemo(() => {
    if (!practice || !planDays) return null
    const required = consolidateGroups.flat().filter(inStage)
    const preview = previewGroups.map((entries, index) => {
      const lesson = previewLessons[index]
      const key = editorLessonKey(lesson)
      const words = [...new Set(entries.filter(inStage).map(assignmentWordKey))]
      const quota = practice.mode === 'adaptive' ? undefined : previewOverrides[key]
      return { lesson, key, words, perDay: isDailyPlan ? words.length
        : quota ?? Math.max(1, Math.ceil(words.length / planDays)) }
    }).filter(group => group.words.length > 0)

    const dates = Array.from({ length: planDays }, (_, index) => addPlanDays(planStartDate, index))
    const result = buildConfiguredPlanDays(dates, required.map(assignmentWordKey),
      preview.map(({ words, perDay }) => ({ keys: words, perDay })), practice.mode)
    const configuredWords = [...planWords.values()]
    const configuredPlan = { practice, dailyLessonModes: isDailyPlan ? dailyLessonModes : undefined }
    const hasMixed = isDailyPlan && configuredWords.some(entry => dailyLessonModes[dailyLessonKey(entry)] === 'both')
    const coverage = {
      consolidateTypes: { total: 0, D: 0, E: 0, F: 0 },
      previewTypes: { total: 0, D: 0, E: 0, F: 0 },
    }
    let needsMode = false
    let invalidWord: WordEntry | undefined
    if (practice.mode !== 'adaptive') {
      for (const entry of configuredWords) {
        const key = isDailyPlan ? dailyLessonKey(entry) : lessonKey(entry)
        const kind = lessonKinds[key] ?? 'consolidate'
        const types = selectedPlanWordTypes(configuredPlan, { entry, kind, met: false })
        const supported = (['D', 'E', 'F'] as const).filter(type => supportsPlanType(entry, type, word => {
          const passage = findPassage(word.stage, word.unit, word.lesson)
          return Boolean(passage && findSentenceForWord(passage, word))
        }))
        const buckets = isDailyPlan && dailyLessonModes[key] === 'both'
          ? [coverage.consolidateTypes, coverage.previewTypes]
          : [kind === 'consolidate' ? coverage.consolidateTypes : coverage.previewTypes]
        for (const bucket of buckets) {
          bucket.total++
          for (const type of supported) bucket[type]++
        }
        const available = types.filter(type => type === 'A' || type === 'B' || type === 'C' || supported.includes(type))
        if (available.length > 1) needsMode = true
        if (!available.length || (practice.mode === 'all' && types.includes('E') && !supported.includes('E'))) invalidWord ??= entry
      }
    }

    return {
      ...result,
      wordCount: configuredWords.length,
      requiredCount: new Set(required.map(assignmentWordKey)).size,
      hasPreview: preview.length > 0 || hasMixed,
      preview,
      coverage,
      needsMode,
      invalidWord,
      previewConfirmation: JSON.stringify([planStartDate, planEndDateStr, preview]),
      previewDailyCounts: Object.fromEntries(preview.map(({ key, perDay }) => [key, perDay])),
    }
  }, [practice, planDays, planStartDate, planEndDateStr, inStage, consolidateGroups,
    previewGroups, previewLessons, isDailyPlan, previewOverrides, planWords, assignmentWordKey, lessonKinds, dailyLessonModes])

  const previewConfirmationRequired = Boolean(configured && !isDailyPlan &&
    practice?.mode !== 'adaptive' && configured.preview.length)
  const previewConfirmed = !previewConfirmationRequired || confirmedPreview === configured?.previewConfirmation
  const missingManualTypes = Boolean(configured && practice && practice.mode !== 'adaptive' &&
    ((configured.requiredCount && !practice.consolidateTypes.length) ||
      (configured.hasPreview && !practice.previewTypes.length)))
  const canSaveConfigured = Boolean(configured?.wordCount &&
    !(practice && practice.mode !== 'adaptive' && (['consolidateTypes', 'previewTypes'] as const).some(key =>
      configured.coverage[key].total && practice[key].some(type =>
        (type === 'D' || type === 'E' || type === 'F') && !configured.coverage[key][type]))) &&
    !missingManualTypes && !configured.invalidWord && !configured.unassigned.length && (!configured.needsMode || manualModeConfirmed) &&
    previewConfirmed)

  const assignment = useMemo(() => {
    if (configured) return { days: configured.days, unassigned: configured.unassigned, rolloverKeys: [] }
    if (isDailyPlan) {
      return {
        days: [{ date: planStartDate, newWordKeys: [...new Set(lessonWords.map(assignmentWordKey))] }],
        unassigned: [],
        rolloverKeys: [],
      }
    }
    const baseline = buildArrangeBaselineKey(
      planStartDate, activeLessons, lessonKinds, lessonQuotas, batchMode,
    )
    if (
      batchMode &&
      isEditingPlan &&
      editingPlan &&
      baseline === editArrangeBaselineKey &&
      planEndDateStr === planEndDate(editingPlan)
    ) {
      const days = editingPlan.days
      const assigned = new Set(days.flatMap(day => day.newWordKeys))
      const unassigned = lessonWords.map(wordKey).filter(key => !assigned.has(key))
      return { days, unassigned, rolloverKeys: [] as string[] }
    }
    const { days, unassigned } = buildAutoAssignedPlan(
      batchMode ? planGroups : [lessonWords],
      batchMode ? planQuotas : [QUOTA_ALL],
      planStartDate,
      planEndDateStr,
    )
    return { days, unassigned, rolloverKeys: computeRolloverKeys(days, unassigned) }
  }, [
    planStartDate, planEndDateStr, activeLessons, lessonKinds, lessonQuotas, batchMode,
    isEditingPlan, editingPlan, editArrangeBaselineKey, lessonWords, planGroups,
    planQuotas, computeRolloverKeys, isDailyPlan, assignmentWordKey, configured,
  ])

  const persistPlan = useCallback(
    async (days: WeeklyPlanDay[]) => {
      if (!activeLesson || saving || !user || dailyDateConflict || (practice && !canSaveConfigured)) return
      const wasEditing = isEditingPlan
      const previewLessonKeys = activeLessons
        .filter((l) => (lessonKinds[editorLessonKey(l)] ?? 'consolidate') === 'preview')
        .map(editorLessonKey)
      const activeKeys = new Set(activeLessons.map(lessonKey))
      const previewSet = new Set(previewLessonKeys)
      const validFocus =
        focusLessonOverride &&
        activeKeys.has(focusLessonOverride) &&
        !previewSet.has(focusLessonOverride)
          ? focusLessonOverride
          : undefined
      const weekStartDay = new Date(planStartDate + 'T12:00:00').getDay()
      const planBase: WeeklyPlan = {
        name: customName || undefined,
        weekStart: planStartDate,
        unit: activeLessons.map((l) => l.unit).join(', '),
        lesson: activeLessons.map((l) => l.lesson).join(', '),
        weekStartDay,
        newWordsPerDay: practice?.mode === 'adaptive' && days.length > 1 && configured?.requiredCount
          ? configured.requiredCount : Math.max(0, ...days.map(day => day.newWordKeys.length)),
        days,
        progress: wasEditing && editingPlan ? editingPlan.progress : {},
        previewLessonKeys,
        batchMode: true,
        ...(practice && configured ? { practice: practice.mode === 'adaptive'
          ? { mode: practice.mode, spellingMode: 'smart' as const,
              consolidateTypes: practice.consolidateTypes, previewTypes: practice.previewTypes }
          : { ...practice, ...(!isDailyPlan ? { previewDailyCounts: configured.previewDailyCounts } : {}) }
        } : {}),
        ...(isDailyPlan ? {
          planKind: 'daily',
          dailySelection,
          dailyWordEntryIds,
          dailyLessonModes: Object.fromEntries(
            activeLessons.map(lesson => [editorLessonKey(lesson), dailyLessonModes[editorLessonKey(lesson)] ?? 'consolidate']),
          ),
        } : {}),
        ...(validFocus !== undefined ? { focusLessonKey: validFocus } : {}),
        ...(wasEditing && editingPlan?.weekCompletion
          ? { weekCompletion: editingPlan.weekCompletion }
          : {}),
        ...(wasEditing && editingPlan?.id ? { id: editingPlan.id } : {}),
      }
      const kindMap = isDailyPlan
        ? new Map(lessonWords.map(entry => [assignmentWordKey(entry), lessonKinds[dailyLessonKey(entry)] ?? 'consolidate'] as const))
        : classifyPlanWords(planBase, vocab)
      const plan: WeeklyPlan = {
        ...planBase,
        wordKinds: Object.fromEntries(kindMap),
      }
      setSaveError('')
      setSaving(true)
      try {
        const saved = await savePlan(plan)
        if (onPlanSaved) {
          try {
            await onPlanSaved(user.id, saved)
          } catch {
            setSaveError('计划已保存，离线题包未更新，请联网同步后再使用离线练习。')
            return
          }
        }
      } catch (error) {
        setSaveError(isDailyPlan && (error as { code?: string } | null)?.code === '23505'
          ? '该日期已有日计划，请选择其他日期。'
          : '保存失败，请重试。')
        return
      } finally {
        setSaving(false)
      }
      if (!isDailyPlan || dailySelection.stages.length === 1) {
        saveCachedLessons(activeLessons)
        saveCachedStages(isDailyPlan ? dailySelection.stages : selectedStage ? [selectedStage] : [])
      }
      setIsEditingPlan(false)
      setEditingPlan(null)
      setEditingPlanStart(null)
      setEditArrangeBaselineKey(null)
      router.push('/setting/plans/english')
    },
    [
      activeLesson,
      activeLessons,
      customName,
      planStartDate,
      savePlan,
      onPlanSaved,
      practice,
      configured,
      canSaveConfigured,
      saving,
      user,
      isDailyPlan,
      dailyDateConflict, dailyLessonModes, dailySelection, dailyWordEntryIds, assignmentWordKey, lessonWords,
      router,
      lessonKinds,
      focusLessonOverride,
      vocab,
      isEditingPlan,
      editingPlan,
      selectedStage,
    ],
  )

  const handleGoToArrange = useCallback(() => {
    if (!activeLesson || planDays <= 0 || rangeHasOverlap) return
    setDraftDays(assignment.days.map(day => ({ ...day, newWordKeys: [...day.newWordKeys] })))
    setUnassignedKeys([...assignment.unassigned, ...assignment.rolloverKeys])
    setSelectedKeys(new Set())
    setDraggedKeys(null)
    setDragOverIdx(null)
    if (assignment.rolloverKeys.length > 0) {
      sessionStorage.setItem('rollover_keys', JSON.stringify(assignment.rolloverKeys))
    } else {
      sessionStorage.removeItem('rollover_keys')
    }
    setStep('arrange')
  }, [activeLesson, planDays, rangeHasOverlap, assignment])

  const handleMoveWords = useCallback((keys: Set<string>, targetDayIdx: number) => {
    setDraftDays((prev) => {
      const next = prev.map((d) => ({ ...d, newWordKeys: [...d.newWordKeys] }))
      for (const day of next) {
        day.newWordKeys = day.newWordKeys.filter((k) => !keys.has(k))
      }
      if (targetDayIdx >= 0) next[targetDayIdx].newWordKeys.push(...keys)
      return next
    })
    setUnassignedKeys((prev) => {
      const withoutMoved = prev.filter((k) => !keys.has(k))
      return targetDayIdx === -1 ? [...withoutMoved, ...keys] : withoutMoved
    })
    setSelectedKeys(new Set())
  }, [])

  const handleConfirmArrange = useCallback(async () => {
    await persistPlan(draftDays)
  }, [persistPlan, draftDays])

  async function saveName() {
    if (!editingPlan?.id || saving) return
    setSaving(true)
    setSaveError('')
    try {
      await renamePlan(editingPlan.id, customName)
      router.push('/setting/plans/english')
    } catch {
      setSaveError('名称保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  if (!authLoading && !user) return <p role="alert" className="p-6 text-center">请先登录后编辑计划。</p>
  if (user && (vocabError || loadError)) {
    const retry = () => {
      for (const store of [vocabError ? wordEntriesStore : null, loadError ? englishWeeklyPlansStore : null]) {
        if (!store) continue
        store.invalidate(user.id)
        void store.ensureLoaded(user.id).catch(() => undefined)
      }
    }
    return <Flex direction="column" align="center" gap="3" p="6">
      <Text role="alert">{vocabError ? '计划单词加载失败。' : '英语计划加载失败。'}</Text>
      <Button type="button" onClick={retry}>重新加载</Button>
    </Flex>
  }
  const savedPlan = editPlanId ? allPlans.find(plan => plan.id === editPlanId) : undefined
  if (!authLoading && !isLoading && editPlanId && !savedPlan) {
    return <p role="alert" className="p-6 text-center">找不到这份英语计划。</p>
  }
  if (savedPlan?.weekCompletion && savedPlan.planKind !== 'daily') {
    return <p className="p-6 text-center">这份计划已结课。</p>
  }
  if (authLoading || isLoading || !vocabReady || initializedForm !== formKey) {
    return <Flex align="center" justify="center" gap="2" role="status" className="min-h-[40vh]">
      <Spinner />{!vocabReady ? '正在加载计划单词…' : '正在加载英语计划…'}
    </Flex>
  }

  // ── PARAMS STEP ────────────────────────────────────────────────────────
  if (step === 'params') {
    const needsArrange = !onlyNameChanged && !isDailyPlan && !practice
    const invalidSettings = planDays <= 0 || planEndDateStr < planStartDate || rangeHasOverlap || dailyDateConflict ||
      (isDailyPlan && (!dateConfirmed || !assignment.days[0]?.newWordKeys.length)) ||
      (Boolean(practice) && !canSaveConfigured)
    const submit = () => {
      if (onlyNameChanged) void saveName()
      else if (needsArrange) handleGoToArrange()
      else void persistPlan(assignment.days)
    }
    return (
      <>
        {isDailyPlan ? <DailyPlanRangeFilter
          vocab={vocab} selection={dailySelection} onChange={setDailySelection}
        /> : <VocabRangeFilter
          vocab={vocab}
          variant="bar"
          stageMode="single"
          selectedStages={selectedStage}
          onStagesChange={handlePlanStagesChange}
          requireStage
          showUnits
          selectedUnits={selectedUnits}
          onToggleUnit={handlePlanToggleUnit}
          lessonLayout="cascade"
          selectedLessons={filterLessonKeys}
          onLessonsChange={handlePlanLessonsChange}
          hint="单选 Stage，再选 Unit / Lesson；下方可设置必记、预习与本周重点。"
        />}

        {practice && activeLesson && (
          <PlanWordPreview words={planWords} isPreview={isPreview} levels={levels} retry={retryLevels} />
        )}

        <div className="mx-auto max-w-[560px] px-4 py-6">
          <div className="rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-7">
            <div className="font-fredoka mb-4 text-2xl text-[#f59e0b]">
              {isEditingPlan ? '修改' : '创建'}{isDailyPlan ? '日计划' : '多日计划'}
            </div>

            <label className="mb-4 grid gap-2">
              <Text size="2" weight="bold">计划名称（选填）</Text>
              <TextField.Root value={planName} onChange={event => setPlanName(event.target.value)}
                placeholder="例如：本周拼写练习" />
            </label>
            {/* Date range picker */}
            <div className="mb-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                  {isDailyPlan ? '计划日期' : '计划时间段'}
                </div>
                <span className="text-[.75rem] font-bold text-[#fbbf24]">
                  {isDailyPlan ? planStartDate : `${fmtPlanRange(planStartDate, planEndDateStr)} · ${planDays} 天`}
                </span>
              </div>
              {isDailyPlan && isEditingPlan && (
                <Button asChild size="2" variant="soft" color="amber">
                  <Link href="/setting/plans/english/new?kind=daily">新建其他日期的日计划</Link>
                </Button>
              )}
              <PlanDateRangePicker
                key={editingPlanStart ?? 'new'}
                startDate={planStartDate}
                endDate={planEndDateStr}
                occupiedDates={isDailyPlan ? occupiedDailyDates : occupiedDatesInForm}
                singleDay={isDailyPlan}
                onRangeChange={(start, end) => {
                  setSaveError('')
                  setPlanStartDate(start)
                  setPlanEndDateStr(end)
                  if (isDailyPlan) setDateConfirmed(true)
                }}
              />
              {dailyDateConflict && <Text size="2" color="red" role="alert">该日期已有日计划，请选择其他日期。</Text>}
              {rangeHasOverlap && (
                <div className="mt-3 text-[.72rem] font-medium text-[#f87171]">
                  所选时间段与已有计划重叠，请选择空闲日期
                </div>
              )}
              {!isDailyPlan && occupiedDatesInForm.size > 0 && !rangeHasOverlap && !isEditingPlan && (
                <div className="mt-3 text-[.68rem] font-medium text-[var(--wm-text-dim)]">
                  灰色划线的日期已有计划，不可选择
                </div>
              )}
              {planEndDateStr < planStartDate && (
                <div className="mt-3 text-[.72rem] font-medium text-[#f87171]">
                  结束日期不能早于开始日期
                </div>
              )}
            </div>

            {activeLesson ? (
              <>
                {displayLessons.length > 0 && (
                  <div className="mb-4 rounded-xl border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-3">
                    <div className="mb-2 text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                      {practice ? '课程目标' : isDailyPlan ? '练习类型' : '本周类型（必记 / 预习 / ⭐重点）'}
                    </div>
                    <div className="space-y-1">
                      {displayLessons.map((l) => {
                        const lk = editorLessonKey(l)
                        const kind = lessonKinds[lk] ?? 'consolidate'
                        const isFocus = !isDailyPlan && focusLessonOverride === lk
                        const dailyMode = dailyLessonModes[lk] ?? 'consolidate'
                        const toggleDailyMode = (mode: Exclude<DailyPlanLessonMode, 'both'>) => {
                          const otherMode = mode === 'consolidate' ? 'preview' : 'consolidate'
                          setDailyLessonModes(prev => ({
                            ...prev, [lk]: dailyMode === 'both' ? otherMode : 'both',
                          }))
                        }
                        const consolidate = isDailyPlan ? dailyMode !== 'preview' : kind === 'consolidate'
                        const preview = isDailyPlan ? dailyMode !== 'consolidate' : kind === 'preview'
                        return (
                          <div
                            key={lk}
                            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wm-border)] py-2 last:border-b-0 last:pb-0"
                          >
                            <span className="flex items-center gap-1.5 text-[.82rem] font-bold text-[var(--wm-text)]">
                              {isDailyPlan && l.stage ? `${l.stage} · ` : ''}{l.unit} · {l.lesson}
                              {isFocus && <span title="本周重点">⭐</span>}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {!isDailyPlan && <IconButton
                                type="button"
                                disabled={kind !== 'consolidate'}
                                title={
                                  kind !== 'consolidate'
                                    ? '只有必记课才能设为本周重点'
                                    : '设为本周重点'
                                }
                                onClick={() =>
                                  setFocusLessonOverride((prev) => (prev === lk ? null : lk))
                                }
                                aria-pressed={isFocus}
                                aria-label="本周重点"
                                variant={isFocus ? 'solid' : 'outline'}
                                color={isFocus ? 'amber' : 'gray'}
                                size="1"
                                radius="full"
                              >
                                ⭐
                              </IconButton>}
                              <Button
                                type="button"
                                onClick={() => {
                                  if (isDailyPlan) toggleDailyMode('consolidate')
                                  else setLessonKindOverrides((p) => ({ ...p, [lk]: 'consolidate' }))
                                }}
                                aria-pressed={consolidate}
                                disabled={isDailyPlan && dailyMode === 'consolidate'}
                                variant={consolidate ? 'soft' : 'outline'}
                                color={consolidate ? 'blue' : 'gray'}
                                size="1"
                              >
                                {practice ? '必做' : '必记'}
                              </Button>
                              <Button
                                type="button"
                                onClick={() => {
                                  if (isDailyPlan) toggleDailyMode('preview')
                                  else {
                                    setLessonKindOverrides((p) => ({ ...p, [lk]: 'preview' }))
                                    if (focusLessonOverride === lk) setFocusLessonOverride(null)
                                  }
                                }}
                                aria-pressed={preview}
                                disabled={isDailyPlan && dailyMode === 'preview'}
                                variant={preview ? 'soft' : 'outline'}
                                color={preview ? 'orange' : 'gray'}
                                size="1"
                              >
                                预习
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <p className="mt-2 text-[.65rem] leading-snug text-[var(--wm-text-dim)]">
                      {practice?.mode === 'adaptive'
                        ? (isDailyPlan ? '同一课同时选中必做和预习时，按必做词练习。'
                          : '必做词每天练习。有必做词时，预习词随默写表现解锁。只选预习时，系统自动按天分配。')
                        : practice
                        ? (isDailyPlan ? '同一课可同时选必做和预习。' : '必做词每天练习，预习词按确认的每日词数分配。')
                        : isDailyPlan ? '同时选中必记和预习时，练习会混合两类题型。' : '必记：本周要掌握；预习：先接触；⭐：本周核心课（启用阅读+课文题型）。'}
                    </p>
                  </div>
                )}

                <EnglishPlanPracticeOptions
                  value={practice}
                  allowLegacy={Boolean(editingPlan && !editingPlan.practice)}
                  hasRequired={consolidateLessons.length > 0}
                  hasPreview={previewLessons.length > 0 || (isDailyPlan &&
                    consolidateLessons.some(lesson => dailyLessonModes[editorLessonKey(lesson)] === 'both'))}
                  needsMode={Boolean(configured?.needsMode)}
                  coverage={configured?.coverage}
                  modeConfirmed={manualModeConfirmed}
                  onChange={setPractice}
                  onConfirmMode={mode => {
                    setPractice(current => ({ ...(current ?? DEFAULT_ENGLISH_PLAN_PRACTICE), mode }))
                    setManualModeConfirmed(true)
                  }}
                />

                {configured && <Flex direction="column" gap="3" mb="4">
                  <Text size="2">{configured.wordCount
                    ? `共 ${configured.wordCount} 个词 · 每天必做 ${configured.requiredCount} 个`
                    : '所选课程在当前词库中没有匹配的单词，请调整课程范围。'}</Text>
                  {practice?.mode === 'adaptive' && configured.wordCount > 0
                    ? <Text size="2" color="gray">
                      {configured.requiredCount
                        ? '必做题量随每个词的等级调整，未达标词两题，已达标词一题。'
                        : isDailyPlan ? `本轮预习共 ${configured.wordCount} 题。` : '预习词自动按天分配，每词一题。'}
                      {configured.requiredCount > 0 && configured.preview.length > 0 &&
                        '从 Lv3 起，每独立默写对一个必做词，就解锁一个预习词。同一拼写每天只算一次。已解锁的词轮流练习。'}
                      {!isDailyPlan && planDays > 1 && configured.requiredCount > 0 && configured.preview.length > 0 &&
                        '未解锁的词自动顺延到下一个计划日。'}
                    </Text>
                    : configured.requiredCount > 0 && <Text size="2" color="gray">
                      计划内每天都练全部必做词，每个词至少出现一次。
                    </Text>}
                  {configured.invalidWord && <Text color="red" role="alert">
                    {configured.invalidWord.word} 用不了当前题型，请调整题型配置。
                  </Text>}
                  {missingManualTypes && <Text color="red" role="alert">请为已选的必做或预习词至少选一种题型。</Text>}
                  {previewConfirmationRequired && <>
                    <Text size="2" weight="bold">每日预习新词</Text>
                    <Text size="2" color="gray">
                      每课默认按预习词数除以计划天数后向上取整。调整后请确认每天要引入多少个预习新词。
                    </Text>
                    {configured.preview.map(({ lesson, key, words, perDay }) => (
                      <Flex key={key} asChild align="center" gap="3" wrap="wrap">
                        <label>
                          <Text size="2">{lesson.unit} · {lesson.lesson}（共 {words.length} 词）</Text>
                          <TextField.Root type="number" min={1} max={words.length} step={1} inputMode="numeric"
                            className="w-24" value={perDay || ''} aria-label={`${lesson.unit} ${lesson.lesson} 每日预习新词数`}
                            onChange={event => {
                              const quantity = Number(event.target.value)
                              setPreviewOverrides(current => ({ ...current, [key]:
                                Number.isSafeInteger(quantity) ? Math.min(words.length, Math.max(0, quantity)) : 0 }))
                              setConfirmedPreview(null)
                            }} />
                        </label>
                      </Flex>
                    ))}
                    {configured.unassigned.length > 0 && <Text color="red" role="alert">
                      当前日期内还有 {configured.unassigned.length} 个预习词排不下，请增加每日新词数或延长日期。
                    </Text>}
                    <Flex asChild align="center" gap="2">
                      <label>
                        <Checkbox checked={previewConfirmed} disabled={configured.unassigned.length > 0}
                          onCheckedChange={checked => setConfirmedPreview(checked === true ? configured.previewConfirmation : null)} />
                        <Text size="2">确认每日预习新词数</Text>
                      </label>
                    </Flex>
                  </>}
                </Flex>}

                {!practice && !isDailyPlan && <div className="mb-4 rounded-xl border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                        自定义每日词数
                      </div>
                      <p className="mt-1 text-[.72rem] leading-snug text-[var(--wm-text-dim)]">
                        {batchMode
                          ? '开启：按各课程设置的每日词数分配'
                          : '关闭：将所选单词自动均分到计划每天'}
                      </p>
                    </div>
                    <label className="flex shrink-0 items-center gap-3">
                      <Switch
                        aria-label="自定义每日词数"
                        checked={batchMode}
                        onCheckedChange={setBatchMode}
                        color="amber"
                        size="3"
                      />
                    </label>
                  </div>
                </div>}

                {!practice && !isDailyPlan && planDays > 0 && (
                  <div className="mb-4 rounded-xl border border-[rgba(245,158,11,.35)] bg-[rgba(245,158,11,.08)] px-4 py-3 text-[.75rem] font-bold text-[#fbbf24]">
                    {batchMode ? '当前分配' : '自动分批'}：{planDays} 天，每天依次为{' '}
                    {assignment.days.map(day => day.newWordKeys.length).join('、')} 个单词
                    {assignment.unassigned.length + assignment.rolloverKeys.length > 0 && (
                      <span>；另有 {assignment.unassigned.length + assignment.rolloverKeys.length} 词待分配</span>
                    )}
                  </div>
                )}

                {!practice && isDailyPlan && <p className="mb-4 text-sm">全部纳入 · {assignment.days[0]?.newWordKeys.length ?? 0} 个单词</p>}

                {/* 必记: per-lesson daily quota (only when batching) */}
                {!practice && !isDailyPlan && batchMode && consolidateLessons.length > 0 && (
                  <div className="mb-4 rounded-xl border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-4">
                    <div className="mb-3 text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                      每天必记新词数量{consolidateLessons.length > 1 ? '（每课程）' : ''}
                    </div>
                    <div className="flex flex-col gap-4">
                      {consolidateLessons.map((l, gi) => {
                        const lkey = `${l.unit}::${l.lesson}`
                        const q = lessonQuotas[lkey] ?? 3
                        const groupSize = consolidateGroups[gi]?.length ?? 0
                        const totalAssigned = Math.min(q * planDays, groupSize)
                        return (
                          <div key={lkey}>
                            {consolidateLessons.length > 1 && (
                              <div className="mb-1.5 flex items-center gap-2">
                                <span className="text-[.82rem] font-bold text-[var(--wm-text)]">
                                  {l.unit} · {l.lesson}
                                </span>
                                <span className="text-[.68rem] text-[var(--wm-text-dim)]">
                                  共 {groupSize} 词 · {planDays}天可分配 {totalAssigned} 词
                                </span>
                              </div>
                            )}
                            {consolidateLessons.length === 1 && (
                              <div className="mb-1.5 text-[.72rem] text-[var(--wm-text-dim)]">
                                共 {groupSize} 词 · {planDays}天可分配 {totalAssigned} 词
                              </div>
                            )}
                            <QuotaPicker
                              value={q}
                              onChange={(n) => setLessonQuotas((prev) => ({ ...prev, [lkey]: n }))}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* 预习: per-lesson daily quota (only when batching) */}
                {!practice && !isDailyPlan && batchMode && previewLessons.length > 0 && (
                  <div className="mb-4 rounded-xl border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-4">
                    <div className="mb-3 text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                      每天预习新词数量{previewLessons.length > 1 ? '（每课程）' : ''}
                    </div>
                    <div className="flex flex-col gap-4">
                      {previewLessons.map((l, gi) => {
                        const lkey = `${l.unit}::${l.lesson}`
                        const q = lessonQuotas[lkey] ?? 3
                        const groupSize = previewGroups[gi]?.length ?? 0
                        const totalAssigned = Math.min(q * planDays, groupSize)
                        return (
                          <div key={lkey}>
                            {previewLessons.length > 1 && (
                              <div className="mb-1.5 flex items-center gap-2">
                                <span className="text-[.82rem] font-bold text-[var(--wm-text)]">
                                  {l.unit} · {l.lesson}
                                </span>
                                <span className="text-[.68rem] text-[var(--wm-text-dim)]">
                                  共 {groupSize} 词 · {planDays}天可分配 {totalAssigned} 词
                                </span>
                              </div>
                            )}
                            {previewLessons.length === 1 && (
                              <div className="mb-1.5 text-[.72rem] text-[var(--wm-text-dim)]">
                                共 {groupSize} 词 · {planDays}天可分配 {totalAssigned} 词
                              </div>
                            )}
                            <QuotaPicker
                              value={q}
                              onChange={(n) => setLessonQuotas((prev) => ({ ...prev, [lkey]: n }))}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

              </>
            ) : orderedLessons.length > 0 ? (
              <div className="mb-4 text-sm text-[var(--wm-text-dim)]">
                请在上方 Stage / Unit / Lesson 筛选器中选择至少一节课。
              </div>
            ) : (
              <div className="text-sm text-[var(--wm-text-dim)]">
                没有找到课程数据，请先导入单词。
              </div>
            )}

            {saveError && <p role="alert" className="mb-3 text-sm text-red-400">{saveError}</p>}
            {(activeLesson || onlyNameChanged) && (
              <div className="mt-2 flex flex-col items-center gap-4 border-t border-[var(--wm-border)] pt-5 sm:flex-row">
                <Button
                  type="button"
                  onClick={() => router.push('/setting/plans/english')}
                  variant="soft"
                  color="gray"
                  size="3"
                  className="w-full sm:flex-1"
                >
                  取消
                </Button>
                <Button
                  onClick={submit}
                  loading={saving}
                  disabled={saving || (!onlyNameChanged && invalidSettings)}
                  variant="solid"
                  color="amber"
                  highContrast
                  size="3"
                  className="w-full sm:flex-1"
                  style={{ color: '#4A2C00' }}
                >
                  {needsArrange ? '下一步' : isEditingPlan ? '保存修改' : isDailyPlan ? '创建日计划' : '创建多日计划'}
                </Button>
              </div>
            )}
          </div>
        </div>
      </>
    )
  }

  // ── ARRANGE STEP ─────────────────────────────────────────────────────────
  if (step === 'arrange') {
    const totalAssigned = draftDays.reduce((s, d) => s + d.newWordKeys.length, 0)
    const hasSelection = selectedKeys.size > 0
    const rolloverKeySet = new Set<string>(
      typeof window !== 'undefined'
        ? (() => {
            try {
              return JSON.parse(sessionStorage.getItem('rollover_keys') ?? '[]') as string[]
            } catch {
              return []
            }
          })()
        : [],
    )
    const rolloverCount = rolloverKeySet.size
    const isDragging = draggedKeys !== null

    const handleChipDragStart = (e: React.DragEvent<HTMLButtonElement>, key: string) => {
      e.stopPropagation()
      // If the chip the user grabbed is part of a multi-selection, drag the whole batch;
      // otherwise drag just this chip (without disturbing existing selection).
      const keys = selectedKeys.has(key) && selectedKeys.size > 1 ? Array.from(selectedKeys) : [key]
      setDraggedKeys(keys)
      try {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', keys.join(','))
      } catch {
        // Some browsers (older Safari) throw on setData; safe to ignore.
      }
    }

    const handleChipDragEnd = () => {
      setDraggedKeys(null)
      setDragOverIdx(null)
    }

    const handleZoneDragOver = (e: React.DragEvent, idx: number) => {
      if (!draggedKeys) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (dragOverIdx !== idx) setDragOverIdx(idx)
    }

    const handleZoneDrop = (e: React.DragEvent, idx: number) => {
      e.preventDefault()
      e.stopPropagation()
      if (!draggedKeys || draggedKeys.length === 0) return
      handleMoveWords(new Set(draggedKeys), idx)
      setDraggedKeys(null)
      setDragOverIdx(null)
    }

    // WordChip component (inline for brevity)
    const renderChip = (key: string) => {
      const entry = keyToWord.get(key)
      const word = entry?.word ?? key.split('::')[2] ?? key
      const isSelected = selectedKeys.has(key)
      const isRollover = rolloverKeySet.has(key)
      const wordKind: 'consolidate' | 'preview' = entry
        ? (lessonKinds[`${entry.unit}::${entry.lesson}`] ?? 'consolidate')
        : 'consolidate'
      const lessonTag = entry ? lessonChipTag(entry.unit, entry.lesson) : ''
      return (
        <Button
          key={key}
          type="button"
          draggable
          onDragStart={(e) => handleChipDragStart(e, key)}
          onDragEnd={handleChipDragEnd}
          onClick={(e) => {
            e.stopPropagation()
            setSelectedKeys((prev) => {
              const next = new Set(prev)
              if (next.has(key)) next.delete(key)
              else next.add(key)
              return next
            })
          }}
          variant={isSelected ? 'solid' : 'soft'}
          aria-pressed={isSelected}
          style={isSelected ? { color: 'var(--amber-contrast)' } : undefined}
          color={
            isSelected
              ? 'amber'
              : isRollover
                ? 'violet'
                : wordKind === 'preview'
                  ? 'orange'
                  : 'blue'
          }
          size="1"
          radius="full"
        >
          {isRollover && <span className="mr-1 text-[.6rem]">↻</span>}
          {word}
          {lessonTag && (
            <span className="ml-1 rounded-[3px] bg-[rgba(255,255,255,.08)] px-1 py-px align-middle text-[.5rem] leading-none font-extrabold tracking-tight opacity-60">
              {lessonTag}
            </span>
          )}
        </Button>
      )
    }

    return (
      <div className="mx-auto max-w-[680px] px-4 py-6" onClick={() => setSelectedKeys(new Set())}>
        <div
          className="rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-6"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="mb-1 flex items-center justify-between">
            <div className="font-fredoka text-2xl text-[#f59e0b]">
              {batchMode ? '检查单词分配' : '自动分批结果'}
            </div>
            <div className="text-[.72rem] font-bold text-[var(--wm-text-dim)]">
              已分配 {totalAssigned} / {lessonWords.length} 词
            </div>
          </div>
          <div className="mb-2 text-[.72rem] text-[var(--wm-text-dim)]">
            拖拽单词到目标星期块；或点击多选后再点目标日期批量移动
          </div>
          <div className="mb-3 flex items-center gap-3 text-[.68rem]">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[rgba(96,165,250,.6)]" />
              <span className="text-[#93c5fd]">必记</span>
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[rgba(249,115,22,.6)]" />
              <span className="text-[#fb923c]">预习</span>
            </span>
          </div>

          {/* Rollover notice (§3.7) */}
          {rolloverCount > 0 && (
            <div className="mb-3 rounded-[10px] border border-[rgba(167,139,250,.4)] bg-[rgba(167,139,250,.08)] px-4 py-2.5 text-[.75rem] font-bold text-[#c4b5fd]">
              ↻ 上周有 {rolloverCount} 个必记词未达标，已加入待分配池，请安排到合适日子
            </div>
          )}

          {/* Selection status bar */}
          {hasSelection && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.08)] px-3 py-2">
              <span className="text-[.75rem] font-extrabold text-[#fbbf24]">
                已选 {selectedKeys.size} 个单词
              </span>
              <Button
                onClick={(e) => {
                  e.stopPropagation()
                  setSelectedKeys(new Set())
                }}
                variant="outline"
                color="gray"
                size="1"
                className="ml-auto"
              >
                取消选择
              </Button>
            </div>
          )}

          {rolloverCount > 0 && (
            <div className="mb-3 rounded-[14px] border border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.08)] px-4 py-3 text-[.78rem] font-bold text-[#fbbf24]">
              ↻ 上周有 {rolloverCount} 个必记词未达标，已加入下方待分配池，请安排到合适的日子。
            </div>
          )}

          {/* Unassigned pool */}
          {unassignedKeys.length > 0 && (
            <div
              onDragOver={(e) => handleZoneDragOver(e, -1)}
              onDrop={(e) => handleZoneDrop(e, -1)}
              className={`mb-4 rounded-[14px] border transition-all ${
                dragOverIdx === -1
                  ? 'border-[#f87171] bg-[rgba(248,113,113,.14)] shadow-[0_0_0_2px_rgba(248,113,113,.3)]'
                  : hasSelection || isDragging
                    ? 'border-[rgba(248,113,113,.5)] bg-[rgba(248,113,113,.05)]'
                    : 'border-[rgba(248,113,113,.3)] bg-[rgba(248,113,113,.04)]'
              }`}
            >
              <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
                onClick={() => {
                  if (hasSelection) handleMoveWords(selectedKeys, -1)
                }}
                disabled={!hasSelection}
                className={`flex w-full items-center gap-2 rounded-t-[14px] px-4 py-2.5 text-left transition-all ${
                  hasSelection ? 'cursor-pointer hover:bg-[rgba(248,113,113,.1)]' : 'cursor-default'
                }`}
              >
                <span className="text-[.78rem] font-extrabold text-[#f87171]">待分配</span>
                <span className="ml-auto text-[.68rem] font-bold text-[#f87171]">
                  {unassignedKeys.length} 词
                </span>
                {(hasSelection || isDragging) && (
                  <span className="ml-1 rounded-full bg-[rgba(248,113,113,.2)] px-2 py-0.5 text-[.65rem] font-extrabold text-[#f87171]">
                    {isDragging ? '拖到这里' : '移回这里'}
                  </span>
                )}
              </button>
              <div className="flex min-h-[36px] flex-wrap gap-1.5 px-4 pb-3">
                {unassignedKeys.map((key) => renderChip(key))}
              </div>
            </div>
          )}

          {/* Day rows */}
          <div className="flex flex-col gap-3">
            {draftDays.map((day, dayIdx) => (
              <div
                key={day.date}
                onDragOver={(e) => handleZoneDragOver(e, dayIdx)}
                onDrop={(e) => handleZoneDrop(e, dayIdx)}
                className={`rounded-[14px] border transition-all ${
                  dragOverIdx === dayIdx
                    ? 'border-[#f59e0b] bg-[rgba(245,158,11,.14)] shadow-[0_0_0_2px_rgba(245,158,11,.3)]'
                    : hasSelection || isDragging
                      ? 'border-[rgba(245,158,11,.5)] bg-[rgba(245,158,11,.04)]'
                      : 'border-[var(--wm-border)] bg-[var(--wm-surface2)]'
                }`}
              >
                <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
                  onClick={() => {
                    if (hasSelection) handleMoveWords(selectedKeys, dayIdx)
                  }}
                  disabled={!hasSelection}
                  className={`flex w-full items-center gap-2 rounded-t-[14px] px-4 py-2.5 text-left transition-all ${
                    hasSelection
                      ? 'cursor-pointer hover:bg-[rgba(245,158,11,.12)]'
                      : 'cursor-default'
                  }`}
                >
                  <span className="text-[.78rem] font-extrabold text-[var(--wm-text-dim)]">
                    {getDayLabel(day.date)}
                  </span>
                  <span className="text-[.7rem] text-[var(--wm-text-dim)]">
                    {fmtShortDate(day.date)}
                  </span>
                  <span className="ml-auto text-[.68rem] font-bold text-[var(--wm-text-dim)]">
                    {day.newWordKeys.length} 词
                  </span>
                  {(hasSelection || isDragging) && (
                    <span className="ml-1 rounded-full bg-[rgba(245,158,11,.2)] px-2 py-0.5 text-[.65rem] font-extrabold text-[#fbbf24]">
                      {isDragging ? '拖到这里' : '移到这里'}
                    </span>
                  )}
                </button>
                <div className="flex min-h-[36px] flex-wrap gap-1.5 px-4 pb-3">
                  {day.newWordKeys.length === 0 ? (
                    <span className="text-[.7rem] text-[var(--wm-text-dim)] italic opacity-50">
                      休息日
                    </span>
                  ) : (
                    day.newWordKeys.map((key) => renderChip(key))
                  )}
                </div>
              </div>
            ))}
          </div>

          {saveError && <p role="alert" className="mt-3 text-sm text-red-400">{saveError}</p>}

          {/* Actions */}
          <div className="mt-6 flex items-center gap-4 border-t border-[var(--wm-border)] pt-5">
            <Button
              onClick={() => setStep('params')}
              variant="outline"
              color="gray"
              size="2"
              className="flex-1"
            >
              ← 返回
            </Button>
            <Button
              onClick={handleConfirmArrange}
              loading={saving}
              variant="solid"
              color="amber"
              highContrast
              size="2"
              className="flex-1"
              style={{ color: '#4A2C00' }}
            >
              {isEditingPlan ? '保存修改' : '创建多日计划'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return null
}
