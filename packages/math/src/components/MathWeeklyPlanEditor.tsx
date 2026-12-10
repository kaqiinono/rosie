'use client'

import { useState, useCallback, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import {
  buildMathFlexiblePlan,
  countFilteredPlanProblems,
  MATH_PLAN_SECTIONS,
  addPlanDays,
  getLessonTagStats,
  getLessonSectionStats,
  planEndDate,
} from '@rosie/math-kit/utils/math-helpers'
import { drawMathPlanBatches } from '@rosie/math-kit/utils/math-random-plan'
import { Button, Select, TextField } from '@rosie/ui/themes'
import PlanDateRangePicker from './PlanDateRangePicker'
import ProblemMasteryPanel from './ProblemMasteryPanel'
import { useProblemMastery } from '@rosie/math-kit/hooks/useProblemMastery'
import { todayStr } from '@rosie/core'
import { gradeOf, GRADE_LABEL, gradesInOrder } from '@rosie/math-kit/utils/lesson-grade'
import type { MathWeeklyPlan, MathPlanProblem, ProblemSet } from '@rosie/core'
import type { MathPlanSectionKey } from '@rosie/math-kit/utils/math-helpers'
import {
  MATH_PLAN_LESSONS,
  countPlanDays,
  availableSections,
  defaultSectionsForLesson,
  fmtPlanRange,
  SECTION_EMOJI,
} from './math-weekly-plan-shared'

interface Props {
  problemSets: Record<string, ProblemSet>
  random?: boolean
  editWeekStart?: string
}

export default function MathWeeklyPlanEditor({ problemSets, editWeekStart, random = false }: Props) {
  const router = useRouter()
  const { user } = useAuth()
  const { allPlans, priorProblemMap, defaultParams, savePlan, isLoading, error: loadError } =
    useMathWeeklyPlan(user)
  const { masteryMap } = useProblemMastery(user)

  const { practiceCount } = useMathPracticeStats(user)

  const today = todayStr()
  const [selectedLessons, setSelectedLessons] = useState<Set<string>>(
    () => new Set([MATH_PLAN_LESSONS.slice(-1)[0]?.id ?? '1-37']),
  )
  const [sectionFilters, setSectionFilters] = useState<Record<string, string[]>>({})
  const [tagFilters, setTagFilters] = useState<Record<string, string[]>>({})
  const [planStartDate, setPlanStartDate] = useState(today)
  const [planEndDateStr, setPlanEndDateStr] = useState(() => addPlanDays(today, 6))
  const [planName, setPlanName] = useState('')
  const [editingPlanStart, setEditingPlanStart] = useState<string | null>(editWeekStart ?? null)
  const [collapsedGrades, setCollapsedGrades] = useState<Set<number>>(() => new Set())

  const toggleGradeCollapsed = useCallback((grade: number) => {
    setCollapsedGrades((prev) => {
      const next = new Set(prev)
      if (next.has(grade)) next.delete(grade)
      else next.add(grade)
      return next
    })
  }, [])

  const sourcePlan = editWeekStart
    ? allPlans.find((p) => p.id === editWeekStart || p.legacyStart === editWeekStart)
    : undefined
  const isRandom = random || Boolean(sourcePlan?.randomMode)
  const [mode, setMode] = useState<'rotation' | 'all'>('rotation')
  const [quantity, setQuantity] = useState('3')
  const newPlanId = useRef<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const dailyCount = mode === 'all' ? selectedLessons.size : Number(quantity)

  const selectedLessonIds = useMemo(
    () => [...selectedLessons].sort((a, b) => Number(a) - Number(b)),
    [selectedLessons],
  )

  const previewTotal = useMemo(
    () => countFilteredPlanProblems(selectedLessonIds, sectionFilters, problemSets, tagFilters),
    [selectedLessonIds, sectionFilters, problemSets, tagFilters],
  )
  const previewDays = useMemo(
    () => countPlanDays(planStartDate, planEndDateStr),
    [planStartDate, planEndDateStr],
  )
  const previewProblemsPerDay =
    previewDays > 0 ? Math.max(1, Math.ceil(previewTotal / previewDays)) : 0

  const syncTagsForLesson = useCallback(
    (lessonId: string, sections: string[]) => {
      const ps = problemSets[lessonId]
      if (!ps) return
      const available = getLessonTagStats(ps, sections as MathPlanSectionKey[], practiceCount).map(
        (t) => t.tag,
      )
      setTagFilters((prev) => {
        const current = prev[lessonId] ?? available
        const kept = current.filter((t) => available.includes(t))
        return { ...prev, [lessonId]: kept.length > 0 ? kept : available }
      })
    },
    [problemSets, practiceCount],
  )

  const toggleLesson = useCallback(
    (lessonId: string) => {
      setSelectedLessons((prev) => {
        const next = new Set(prev)
        if (next.has(lessonId)) {
          if (next.size > 1) next.delete(lessonId)
        } else {
          next.add(lessonId)
          const sections =
            sectionFilters[lessonId] ?? defaultSectionsForLesson(problemSets[lessonId])
          setSectionFilters((sf) => ({
            ...sf,
            [lessonId]: sf[lessonId] ?? defaultSectionsForLesson(problemSets[lessonId]),
          }))
          syncTagsForLesson(lessonId, sections)
        }
        return next
      })
    },
    [problemSets, sectionFilters, syncTagsForLesson],
  )

  const toggleSection = useCallback(
    (lessonId: string, section: string) => {
      setSectionFilters((prev) => {
        const current = prev[lessonId] ?? defaultSectionsForLesson(problemSets[lessonId])
        const next = current.includes(section)
          ? current.filter((s) => s !== section)
          : [...current, section]
        const resolved = next.length > 0 ? next : current
        syncTagsForLesson(lessonId, resolved)
        return { ...prev, [lessonId]: resolved }
      })
    },
    [problemSets, syncTagsForLesson],
  )

  const toggleTag = useCallback(
    (lessonId: string, tag: string) => {
      setTagFilters((prev) => {
        const ps = problemSets[lessonId]
        if (!ps) return prev
        const sections = sectionFilters[lessonId] ?? defaultSectionsForLesson(ps)
        const allTags = getLessonTagStats(ps, sections as MathPlanSectionKey[], practiceCount).map(
          (t) => t.tag,
        )
        const current = prev[lessonId] ?? allTags
        const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]
        return { ...prev, [lessonId]: next.length > 0 ? next : current }
      })
    },
    [problemSets, sectionFilters, practiceCount],
  )

  const handleCreatePlan = useCallback(async () => {
    if (selectedLessonIds.length === 0 || previewDays <= 0 || previewTotal <= 0) return
    if (!isRandom && planEndDateStr < planStartDate) return

    const existingPlan = sourcePlan
    const primaryLesson = selectedLessonIds[selectedLessonIds.length - 1] ?? selectedLessonIds[0]!

    if (editWeekStart && !existingPlan) return
    newPlanId.current ??= crypto.randomUUID()
    const id = existingPlan?.id ?? newPlanId.current
    const base = {
      id, updatedAt: existingPlan?.updatedAt, name: planName.trim() || undefined,
      lessonId: primaryLesson, lessonIds: selectedLessonIds, sectionFilters, tagFilters,
      weekStartDay: existingPlan?.weekStartDay ?? defaultParams.weekStartDay,
    }
    if (isRandom) {
      if (existingPlan && existingPlan.batchIndex !== -1) return
      const batches = drawMathPlanBatches(id, mode, dailyCount, selectedLessonIds, sectionFilters, tagFilters, problemSets)
      if (!batches.length) return
      await savePlan({
        ...base, weekStart: existingPlan?.weekStart ?? today, days: [], progress: {},
        randomMode: mode, problemsPerDay: dailyCount,
      }, batches)
      router.push('/setting/plans/math')
      return
    }

    // Edit: freeze today, past, and completed future days; rebuild only open days from the *current*
    // filter pool, excluding problems already scheduled on kept frozen days.
    const { days, problemsPerDay } = buildMathFlexiblePlan(
      selectedLessonIds,
      sectionFilters,
      problemSets,
      planStartDate,
      planEndDateStr,
      tagFilters,
      practiceCount,
      existingPlan
        ? {
            existingDays: existingPlan.days,
            freezeDate: today,
            progress: existingPlan.progress,
          }
        : {},
    )

    const keepDates = new Set(days.map((d) => d.date))
    const progress = existingPlan
      ? Object.fromEntries(
          Object.entries(existingPlan.progress ?? {}).filter(([date]) => keepDates.has(date)),
        )
      : {}

    const plan: MathWeeklyPlan = {
      ...base,
      weekStart: planStartDate,
      planEnd: planEndDateStr,
      originalPlanEnd: existingPlan?.originalPlanEnd ?? planEndDateStr,
      deferredBatches: existingPlan?.deferredBatches,
      problemsPerDay,
      days,
      progress,
    }

    await savePlan(plan)
    setEditingPlanStart(null)
    router.push('/setting/plans/math')
  }, [
    selectedLessonIds,
    sectionFilters,
    tagFilters,
    problemSets,
    planStartDate,
    planEndDateStr,
    planName,
    previewDays,
    previewTotal,
    defaultParams.weekStartDay,
    savePlan,
    sourcePlan, editWeekStart, isRandom, mode, dailyCount,
    practiceCount,
    today,
    router,
  ])

  const allPlanProblems: MathPlanProblem[] = useMemo(() => {
    const prior = Object.values(priorProblemMap)
    const seen = new Set<string>()
    return prior.filter((p) => {
      if (seen.has(p.key)) return false
      seen.add(p.key)
      return true
    })
  }, [priorProblemMap])

  const [loadedId, setLoadedId] = useState<string>()
  if (sourcePlan && sourcePlan.id !== loadedId) {
    setLoadedId(sourcePlan.id)
    setMode(sourcePlan.randomMode ?? 'rotation')
    setQuantity(String(sourcePlan.problemsPerDay))
    const ids = sourcePlan.lessonIds ?? [sourcePlan.lessonId]
    setSelectedLessons(new Set(ids))
    setSectionFilters(
      sourcePlan.sectionFilters ??
        Object.fromEntries(ids.map((id) => [id, defaultSectionsForLesson(problemSets[id])])),
    )
    setTagFilters(sourcePlan.tagFilters ?? {})
    for (const id of ids) {
      const sections =
        sourcePlan.sectionFilters?.[id] ?? defaultSectionsForLesson(problemSets[id])
      if (!sourcePlan.tagFilters?.[id]) syncTagsForLesson(id, sections)
    }
    setPlanStartDate(sourcePlan.weekStart)
    setPlanEndDateStr(planEndDate(sourcePlan))
    setPlanName(sourcePlan.name ?? '')
    setEditingPlanStart(sourcePlan.weekStart)
  }

  // ── Loading overlay ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div
        className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4"
        style={{ background: 'rgba(255,248,240,0.75)' }}
      >
        <div className="animate-bounce-slow text-5xl">⭐</div>
        <div className="text-[14px] font-bold text-orange-400">正在加载中…</div>
      </div>
    )
  }

  if (loadError || (editWeekStart && !sourcePlan)) return <p role="alert">无法读取计划，请刷新后重试。</p>
  if (sourcePlan?.randomMode && sourcePlan.batchIndex !== -1) return <p>此计划已开始，可在计划列表暂停或继续。</p>
  const isEditing = !!editingPlanStart
  const canCreate =
    selectedLessonIds.length > 0 &&
    previewDays > 0 &&
    previewTotal > 0 &&
    (isRandom ? Number.isSafeInteger(dailyCount) && dailyCount > 0 : planEndDateStr >= planStartDate)

  return (
    <div className="mx-auto max-w-130 px-4 py-8">
      {/* Top nav */}
      <div className="mb-5 flex items-center justify-between">
        <Button
          type="button"
          onClick={() => router.push('/setting/plans/math')}
          variant="soft"
          color="orange"
          size="2"
          radius="full"
        >
          <span>←</span>
          <span>返回</span>
        </Button>
        <Button
          type="button"
          onClick={() => router.push('/setting/plans/math')}
          variant="soft"
          color="gray"
          size="2"
          radius="full"
        >
          取消
        </Button>
      </div>

      <div className="mb-6 text-center">
        <div className="mb-2 inline-flex items-center gap-3">
          <span className="animate-wiggle inline-block text-4xl">🚀</span>
          <div className="text-[22px] leading-tight font-extrabold text-orange-800">
            {isEditing ? '修改计划' : isRandom ? '新建随机计划' : '新建常规计划'}
          </div>
        </div>
      </div>

      {/* Date range */}
      <div
        className="mb-5 rounded-xl px-4 py-4"
        style={{ background: 'rgba(255,255,255,.7)', border: '1.5px solid rgba(0,0,0,.06)' }}
      >
        <div className="mb-3">
          <label
            className="mb-1.5 block text-[11px] font-extrabold tracking-widest text-gray-400 uppercase"
            htmlFor="math-plan-name"
          >
            计划名称（选填）
          </label>
          <TextField.Root
            id="math-plan-name"
            type="text"
            size="2"
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            placeholder="例如：暑假第 1 周 · 表内除法"
            maxLength={40}
            className="w-full"
          />
        </div>
        {isRandom ? (
          <div className="grid gap-3">
            <label className="grid gap-1">
              随机类型
              <Select.Root value={mode} onValueChange={(v) => setMode(v === 'all' ? 'all' : 'rotation')}>
                <Select.Trigger aria-label="随机类型" />
                <Select.Content>
                  <Select.Item value="rotation">讲次轮换</Select.Item>
                  <Select.Item value="all">每讲一题</Select.Item>
                </Select.Content>
              </Select.Root>
            </label>
            {mode === 'rotation' && <label className="grid gap-1">
              随机数量（每批题数）
              <TextField.Root type="number" min={1} step={1} value={quantity}
                onChange={(e) => setQuantity(e.target.value)} />
            </label>}
          </div>
        ) : <>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[11px] font-extrabold tracking-widest text-gray-400 uppercase">
            计划时间段
          </span>
          <span className="text-[12px] font-bold text-orange-600">
            {fmtPlanRange(planStartDate, planEndDateStr)} · {previewDays} 天
          </span>
        </div>
        <PlanDateRangePicker
          key={editingPlanStart ?? 'new'}
          startDate={planStartDate}
          endDate={planEndDateStr}
          occupiedDates={new Set<string>()}
          onRangeChange={(start, end) => {
            setPlanStartDate(start)
            setPlanEndDateStr(end)
          }}
        />
        </>}

      </div>

      {/* Lesson multi-select */}
      <div className="mb-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="text-[11px] font-extrabold tracking-widest text-orange-400 uppercase">
            选择关卡（可多选）
          </span>
          <div className="h-px flex-1 bg-orange-100" />
        </div>
        <div className="flex flex-col gap-5">
          {gradesInOrder().map((g) => {
            const gradeLessons = MATH_PLAN_LESSONS.filter((l) => gradeOf(l.id) === g)
            if (gradeLessons.length === 0) return null
            const isCollapsed = collapsedGrades.has(g)
            const selectedInGrade = gradeLessons.filter((l) => selectedLessons.has(l.id)).length
            return (
              <div key={g}>
                <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
                  type="button"
                  onClick={() => toggleGradeCollapsed(g)}
                  className="mb-2 flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-left transition-all hover:bg-orange-50/80"
                >
                  <span
                    className="text-[12px] text-orange-400 transition-transform"
                    style={{ transform: isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}
                  >
                    ▾
                  </span>
                  <span className="text-[11px] font-extrabold tracking-wide text-orange-500/80">
                    {GRADE_LABEL[g] ?? `${g} 年级`}
                  </span>
                  <span className="text-[10px] font-bold text-gray-400">
                    {gradeLessons.length} 讲
                  </span>
                  {selectedInGrade > 0 && (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-600">
                      已选 {selectedInGrade}
                    </span>
                  )}
                  <span className="ml-auto text-[10px] font-bold text-gray-400">
                    {isCollapsed ? '展开' : '收起'}
                  </span>
                </button>
                {!isCollapsed && (
                  <div className="flex flex-col gap-3">
                    {gradeLessons.map((l) => {
                      const isSelected = selectedLessons.has(l.id)
                      const ps = problemSets[l.id]
                      const availSections = ps ? availableSections(ps) : []
                      const enabledSections =
                        sectionFilters[l.id] ?? (isSelected ? defaultSectionsForLesson(ps) : [])
                      const tagStats =
                        ps && isSelected
                          ? getLessonTagStats(
                              ps,
                              enabledSections as MathPlanSectionKey[],
                              practiceCount,
                            )
                          : []
                      const sectionStats = ps
                        ? getLessonSectionStats(
                            ps,
                            availSections as MathPlanSectionKey[],
                            practiceCount,
                          )
                        : []
                      const sectionStatMap = Object.fromEntries(
                        sectionStats.map((s) => [s.section, s]),
                      )
                      const enabledTags = tagFilters[l.id] ?? tagStats.map((t) => t.tag)
                      const lessonPracticeTotal = sectionStats.reduce((n, s) => n + s.total, 0)
                      const lessonPracticeDone = sectionStats.reduce((n, s) => n + s.practiced, 0)
                      return (
                        <div key={l.id}>
                          {/* native-ok: 关卡选择大卡片，多块内容（图标 + 标题 + 进度 + 勾选框），Radix Button 会居中挤压 */}
                          <button
                            type="button"
                            onClick={() => toggleLesson(l.id)}
                            className="group relative flex w-full cursor-pointer items-center gap-4 rounded-xl px-4 py-4 text-left transition-all duration-200"
                            style={{
                              background: isSelected ? l.bg : 'rgba(255,255,255,.7)',
                              border: `2px solid ${isSelected ? l.border : 'rgba(0,0,0,.06)'}`,
                              boxShadow: isSelected
                                ? `0 4px 20px ${l.color}20`
                                : '0 3px 0 rgba(0,0,0,.3)',
                            }}
                          >
                            <div
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-2xl"
                              style={{ background: l.bg, border: `1.5px solid ${l.border}` }}
                            >
                              {l.emoji}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[14px] leading-tight font-extrabold text-gray-800">
                                {l.label}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
                                <span>{l.desc}</span>
                                {lessonPracticeTotal > 0 && (
                                  <span
                                    className="font-extrabold"
                                    style={{
                                      color:
                                        lessonPracticeDone >= lessonPracticeTotal
                                          ? '#16a34a'
                                          : lessonPracticeDone > 0
                                            ? '#ea580c'
                                            : '#9ca3af',
                                    }}
                                  >
                                    已练 {lessonPracticeDone}/{lessonPracticeTotal}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[13px] font-extrabold"
                              style={{
                                background: isSelected ? l.color : 'rgba(0,0,0,.06)',
                                color: isSelected ? 'white' : 'transparent',
                              }}
                            >
                              {isSelected ? '✓' : ''}
                            </div>
                          </button>
                          {isSelected && availSections.length > 0 && (
                            <div
                              className="mt-2 ml-2 rounded-lg px-3 py-2.5"
                              style={{
                                background: 'rgba(255,255,255,.85)',
                                border: '1px solid rgba(0,0,0,.06)',
                              }}
                            >
                              <div className="mb-2 text-[10px] font-extrabold tracking-wide text-gray-400 uppercase">
                                📂 题目来源
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {MATH_PLAN_SECTIONS.filter((s) =>
                                  availSections.includes(s.key),
                                ).map((s) => {
                                  const on = enabledSections.includes(s.key)
                                  const stat = sectionStatMap[s.key]
                                  const allDone =
                                    stat && stat.total > 0 && stat.practiced >= stat.total
                                  const noneDone = !stat || stat.practiced === 0
                                  return (
                                    <Button
                                      key={s.key}
                                      type="button"
                                      onClick={() => toggleSection(l.id, s.key)}
                                      variant={on ? 'solid' : 'soft'}
                                      color={on ? (allDone ? 'green' : 'orange') : 'gray'}
                                      size="1"
                                      radius="full"
                                    >
                                      {SECTION_EMOJI[s.key]} {s.label}
                                      {stat && (
                                        <span className={noneDone && !on ? 'opacity-60' : ''}>
                                          已练 {stat.practiced}/{stat.total}
                                        </span>
                                      )}
                                    </Button>
                                  )
                                })}
                              </div>
                            </div>
                          )}
                          {isSelected && tagStats.length > 0 && (
                            <div
                              className="mt-2 ml-2 rounded-lg px-3 py-2.5"
                              style={{
                                background: 'rgba(255,255,255,.85)',
                                border: '1px solid rgba(0,0,0,.06)',
                              }}
                            >
                              <div className="mb-2 text-[10px] font-extrabold tracking-wide text-gray-400 uppercase">
                                🏷️ 题型筛选
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {tagStats.map((stat) => {
                                  const on = enabledTags.includes(stat.tag)
                                  const allDone = stat.total > 0 && stat.practiced >= stat.total
                                  const noneDone = stat.practiced === 0
                                  return (
                                    <Button
                                      key={stat.tag}
                                      type="button"
                                      onClick={() => toggleTag(l.id, stat.tag)}
                                      variant={on ? 'solid' : 'soft'}
                                      color={on ? (allDone ? 'green' : 'orange') : 'gray'}
                                      size="1"
                                      radius="full"
                                    >
                                      {stat.tagLabel}
                                      <span className={noneDone && !on ? 'opacity-60' : ''}>
                                        已练 {stat.practiced}/{stat.total}
                                      </span>
                                    </Button>
                                  )
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Preview card */}
      <div
        className="mb-5 rounded-[14px] px-4 py-3.5"
        style={{
          background: 'rgba(251,146,60,.08)',
          border: '1.5px dashed rgba(251,146,60,.4)',
        }}
      >
        <div className="mb-1 flex items-center gap-2">
          <span className="text-[14px]">🗺️</span>
          <span className="text-[11px] font-extrabold tracking-wider text-orange-600 uppercase">
            计划预览
          </span>
        </div>
        <div className="text-[13px] font-medium text-orange-800">
          共 <span className="text-[15px] font-extrabold">{previewTotal}</span> 道题
          {isRandom ? <span> · {mode === 'all' ? '每讲各抽 1 题' : `每批最多 ${dailyCount || 0} 讲，各抽 1 题`} · 由易到难</span> : <>
          <span className="mx-1.5 text-orange-300">·</span>
          <span className="text-[15px] font-extrabold">{previewDays}</span> 天
          <span className="mx-1.5 text-orange-300">·</span>
          每天约 <span className="text-[15px] font-extrabold">{previewProblemsPerDay}</span> 题
          <span className="mx-1.5 text-orange-300">·</span>
          按题型均衡分配（易→难）
          </>}
        </div>
        {isEditing && !isRandom && (
          <div className="mt-2 text-[12px] font-medium text-orange-600/90">
            保存时：今天及以前与已完成的天保持原题单；仅把当前筛选下、尚未排过的题重新分到余下未完成的天。
          </div>
        )}
        {previewTotal === 0 && (
          <div className="mt-2 text-[12px] font-medium text-red-400">
            请至少选择一个关卡并勾选题目来源
          </div>
        )}
        {!isRandom && planEndDateStr < planStartDate && (
          <div className="mt-2 text-[12px] font-medium text-red-400">结束日期不能早于开始日期</div>
        )}
      </div>

      {isRandom && <p className="mb-3 text-sm">在计划列表启用后开始出题。当天剩余题次日继续，整批完成后隔天进入下一批。</p>}
      {saveError && <p role="alert">{saveError}</p>}
      {/* CTA */}
      <div className="flex gap-3">
        <Button
          type="button"
          onClick={async () => {
            setSaving(true)
            setSaveError('')
            try { await handleCreatePlan() }
            catch (e) { setSaveError(e instanceof Error ? e.message : '保存失败，请重试') }
            finally { setSaving(false) }
          }}
          disabled={!canCreate || saving}
          variant="solid"
          color="orange"
          size="3"
          radius="full"
          className="flex-1"
        >
          <span className="inline-block text-xl">🚀</span>
          {isEditing ? '保存修改' : '创建计划'}
        </Button>
      </div>

      {allPlanProblems.length > 0 && (
        <ProblemMasteryPanel
          problems={allPlanProblems}
          masteryMap={masteryMap}
          problemSets={problemSets}
        />
      )}
    </div>
  )
}
