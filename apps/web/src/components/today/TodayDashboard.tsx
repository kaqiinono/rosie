'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@rosie/core'
import { findPassage, parseFocusLessonKey, useWordData } from '@rosie/english'
import { planWordIndex } from '@rosie/english/utils/english-helpers'
import WritingToday from '@rosie/english/writing/planning/WritingToday'
import ScheduledPages from '@/components/workbook/ScheduledPages'
import { ChineseDailyCard, setActiveChineseBook } from '@rosie/chinese'
import type { WordEntry } from '@rosie/core'
import AdaptivePlanTodayCard from './AdaptivePlanTodayCard'
import { PlanCompanion } from '../spirit-pets/PlanCompanion'
import { TodayPlanOverviewCards } from './TodayPlanOverview'
import { useTodayPlanOverview } from './TodayPlanSummary'

const SECTION_LABELS: Record<string, string> = {
  lesson: '课堂',
  homework: '课后',
  workbook: '练习册',
  pretest: '课前测',
}

const SECTION_COLORS: Record<string, string> = {
  lesson: '#f97316',
  homework: '#8b5cf6',
  workbook: '#0d9488',
  pretest: '#ec4899',
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center gap-6 py-24">
      <div className="relative flex items-center justify-center">
        <div
          className="absolute h-20 w-20 rounded-full opacity-20"
          style={{
            background: '#fbbf24',
            animation: 'spin 2s linear infinite',
          }}
        />
        <div className="flex gap-1">
          {['⭐', '📖', '📐'].map((e, i) => (
            <span
              key={i}
              className="text-2xl"
              style={{
                animation: 'bounce-slow 1.2s ease-in-out infinite',
                animationDelay: `${i * 0.2}s`,
                display: 'inline-block',
              }}
            >
              {e}
            </span>
          ))}
        </div>
      </div>
      <div className="text-text-muted text-[13px] font-semibold tracking-wide">
        正在加载今日计划…
      </div>
    </div>
  )
}

interface WordCardProps {
  entry: WordEntry
  isNew: boolean
}

function WordCard({ entry, isNew }: WordCardProps) {
  return (
    <div
      className="relative w-[200px] shrink-0 overflow-hidden rounded-2xl"
      style={{
        background: '#0f172a',
        border: '1px solid rgba(99,102,241,.3)',
        boxShadow: '0 3px 0 rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,.06)',
      }}
    >
      {/* Glow accent */}
      <div
        className="absolute -top-4 -right-4 h-16 w-16 rounded-full opacity-30"
        style={{ background: isNew ? '#6366f1' : '#10b981' }}
      />

      {/* Badge */}
      <div className="relative px-4 pt-3 pb-2">
        <span
          className="inline-block rounded-full px-2 py-0.5 text-[9px] font-bold tracking-widest uppercase"
          style={{
            background: isNew ? 'rgba(99,102,241,.2)' : 'rgba(16,185,129,.2)',
            color: isNew ? '#a5b4fc' : '#6ee7b7',
            border: `1px solid ${isNew ? 'rgba(99,102,241,.3)' : 'rgba(16,185,129,.3)'}`,
          }}
        >
          {isNew ? '新词' : '复习'}
        </span>
      </div>

      {/* Word */}
      <div className="px-4 pb-1">
        <div
          className="text-[22px] leading-tight font-black tracking-tight"
          style={{ color: '#f1f5f9', fontFamily: '"Nunito", sans-serif' }}
        >
          {entry.word}
        </div>
        {entry.ipa && (
          <div className="mt-0.5 text-[11px] font-medium" style={{ color: '#94a3b8' }}>
            {entry.ipa}
          </div>
        )}
      </div>

      {/* Divider */}
      <div className="mx-4 my-2 h-px" style={{ background: 'rgba(255,255,255,.07)' }} />

      {/* Explanation */}
      <div className="px-4 pb-2">
        <div className="text-[12px] leading-snug font-bold" style={{ color: '#cbd5e1' }}>
          {entry.explanation}
        </div>
      </div>

      {/* Example */}
      {entry.example && (
        <div
          className="mx-3 mb-3 rounded-xl px-3 py-2"
          style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.06)' }}
        >
          <div className="text-[10px] leading-relaxed italic" style={{ color: '#64748b' }}>
            {entry.example}
          </div>
        </div>
      )}
    </div>
  )
}

interface ThreeStepRowProps {
  index: number
  done: boolean
  /** When true, render in a muted state — used to hint "complete the previous step first". */
  pendingDimmed?: boolean
  icon: string
  title: string
  subtitle?: string
  /** Optional helper text shown below the subtitle in lighter weight. */
  hint?: string
  href: string
  color: 'orange' | 'blue' | 'purple'
}

function ThreeStepRow({
  index,
  done,
  pendingDimmed,
  icon,
  title,
  subtitle,
  hint,
  href,
  color,
}: ThreeStepRowProps) {
  const palette = {
    orange: {
      bg: '#ffedd5',
      border: 'rgba(251,146,60,.3)',
      text: '#c2410c',
      sub: '#9a3412',
      dot: '#f97316',
    },
    blue: {
      bg: '#dbeafe',
      border: 'rgba(59,130,246,.28)',
      text: '#1d4ed8',
      sub: '#1e3a8a',
      dot: '#3b82f6',
    },
    purple: {
      bg: '#ede9fe',
      border: 'rgba(168,85,247,.28)',
      text: '#7c3aed',
      sub: '#5b21b6',
      dot: '#a855f7',
    },
  }[color]

  const greenBg = '#dcfce7'
  const greenBorder = 'rgba(34,197,94,.3)'

  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-2xl px-4 py-3 no-underline transition-all hover:-translate-y-0.5 ${pendingDimmed ? 'opacity-80' : ''}`}
      style={{
        background: done ? greenBg : palette.bg,
        border: `1.5px solid ${done ? greenBorder : palette.border}`,
        boxShadow: done ? '0 3px 0 rgba(34,197,94,.3)' : '0 3px 0 rgba(0,0,0,.3)',
      }}
    >
      <div
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[20px] text-white"
        style={{ background: done ? '#22c55e' : palette.dot }}
      >
        {done ? '✓' : icon}
        <span
          className="absolute -top-1 -left-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
          style={{ background: done ? '#16a34a' : '#1f2937' }}
        >
          {index}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="text-[14px] leading-tight font-extrabold"
          style={{ color: done ? '#166534' : palette.text }}
        >
          {title}
        </div>
        {subtitle && (
          <div
            className="mt-0.5 truncate text-[11px] font-medium"
            style={{ color: done ? '#16a34a' : palette.sub }}
          >
            {subtitle}
          </div>
        )}
        {hint && (
          <div className="mt-0.5 text-[10px]" style={{ color: done ? '#16a34a' : '#a16207' }}>
            💡 {hint}
          </div>
        )}
      </div>
    </Link>
  )
}

export default function TodayDashboard({
  date,
  containerClassName,
}: {
  date?: string
  /** Override the outer column (e.g. match the plan-calendar page's 640px column). */
  containerClassName?: string
}) {
  const { user } = useAuth()
  const [resetToast, setResetToast] = useState<string | null>(null)
  const {
    today,
    isActualToday,
    planSummary,
    overviewCards,
    homeworkDone,
    loadingDetails,
    englishPlan,
    overviewAdaptive,
    englishProgress,
    configured,
    englishDone,
    newWordKeys,
    hasWeeklyEnglish,
    hasEnglish,
    mathProblems,
    mathAllDone,
    hasMath,
    chineseHref,
    chineseFocusBook,
    chineseLoading,
    chineseTodayRun,
    chineseHasTodayRun,
    chineseRunLesson,
    chineseFocusPlan,
    calcAllDone: calcPracticed,
    calcDoneCount,
    calcTargetCount,
    calcAccuracy,
    calcDaily,
  } = useTodayPlanOverview(date)
  const calcAllDone = calcPracticed || homeworkDone.calc
  const { vocab } = useWordData(user)

  useEffect(() => {
    if (!resetToast) return
    const t = window.setTimeout(() => setResetToast(null), 3200)
    return () => window.clearTimeout(t)
  }, [resetToast])

  // English: today's word keys -> full WordEntry objects
  const vocabByKey = useMemo(() => englishPlan ? planWordIndex(englishPlan, vocab) : undefined, [englishPlan, vocab])
  const todayWords = newWordKeys.map(key => vocabByKey?.get(key)).filter((word): word is WordEntry => !!word)

  // Reading prompt (Stage 1 of three-stage loop): surfaces when *any* of
  // today's new-word lessons has a passage available. If the week-plan has a
  // ⭐ focus lesson, prefer that passage; otherwise pick the lesson contributing
  // the most words today.
  const readingDoneToday = !!englishProgress?.readingDone

  const suggestedPassage = (() => {
    if (!todayWords.length) return null
    const focusKey = englishPlan?.focusLessonKey
    // Prefer the ⭐ focus lesson if today's words include it AND it has a passage
    if (focusKey) {
      const parsed = parseFocusLessonKey(focusKey)
      if (parsed) {
        const focusP = findPassage(parsed.stage, parsed.unit, parsed.lesson)
        if (
          focusP &&
          todayWords.some((w) => w.unit === focusP.unit && w.lesson === focusP.lesson)
        ) {
          return focusP
        }
      }
    }
    // Otherwise pick the lesson contributing the most words today that has a passage
    const counts = new Map<string, { stage?: string; unit: string; lesson: string; n: number }>()
    for (const w of todayWords) {
      const k = `${w.stage ?? ''}::${w.unit}::${w.lesson}`
      const cur = counts.get(k)
      if (cur) cur.n += 1
      else counts.set(k, { stage: w.stage, unit: w.unit, lesson: w.lesson, n: 1 })
    }
    const sorted = [...counts.values()].sort((a, b) => b.n - a.n)
    for (const c of sorted) {
      const p = findPassage(c.stage, c.unit, c.lesson)
      if (p) return p
    }
    return null
  })()
  const todayHasFocusWords = !!suggestedPassage

  // Split today's words into consolidate vs preview using wordKinds (the plan's
  // per-word classification). Drives the ②③ counts in the three-step layout.
  const wordKinds = englishPlan?.wordKinds ?? {}
  const consolidateNewCount = newWordKeys.filter(
    (k) => (wordKinds[k] ?? 'consolidate') === 'consolidate',
  ).length
  const previewNewCount = newWordKeys.filter((k) => wordKinds[k] === 'preview').length
  const consolidateDone = !!englishProgress?.consolidateDone
  const previewDone = !!englishProgress?.previewDone

  const details = loadingDetails ? (
    <LoadingState />
  ) : (
    <>
      {/* English weekly section — shown only when a weekly plan has words today */}
      {hasWeeklyEnglish && (
        <section className="mb-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-text-primary flex items-center gap-2 text-[15px] font-extrabold">
              <span className="shadow-sticker-sm inline-flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-500 text-sm">
                📖
              </span>
              {englishPlan?.practice ? '英语单词计划' : '英语单词预习'}
            </h2>
            {englishPlan?.id && (
              <Link
                href={`/english/words/weekly/${englishPlan.id}/practice?date=${today}`}
                className="flex items-center gap-1 text-[12px] font-bold text-teal-700 no-underline transition-opacity hover:opacity-70"
              >
                前往练习
              </Link>
            )}
          </div>

          {hasEnglish ? (
            <>
              {configured?.unit === '题' && (
                <p className="text-text-secondary mb-3 text-sm">{configured.subtitle}</p>
              )}
              {/* Three-step task flow ①②③ (design 1A + 计划页三步式) */}
              <div className="mb-3 space-y-2">
                {todayHasFocusWords && suggestedPassage && (
                  <ThreeStepRow
                    index={1}
                    done={readingDoneToday}
                    pendingDimmed={false}
                    icon="📖"
                    title="读课文"
                    subtitle={
                      readingDoneToday
                        ? `已读 · ${suggestedPassage.title}`
                        : `建议先读 · ${suggestedPassage.title}`
                    }
                    hint={readingDoneToday ? undefined : '先建立语境记忆，再练习效果更好'}
                    href={`/english/words/reading/${suggestedPassage.key}?from=today`}
                    color="orange"
                  />
                )}
                {consolidateNewCount > 0 && englishPlan?.id && (
                  <ThreeStepRow
                    index={todayHasFocusWords ? 2 : 1}
                    done={consolidateDone}
                    pendingDimmed={todayHasFocusWords && !readingDoneToday && !consolidateDone}
                    icon="🆕"
                    title={`必记词练习 ${consolidateNewCount} 个`}
                    subtitle={
                      consolidateDone
                        ? `已完成${englishProgress?.consolidateScore !== undefined ? ` · ${englishProgress.consolidateScore}%` : ''}`
                        : '今日新增的必记单词'
                    }
                    hint={
                      todayHasFocusWords && !readingDoneToday && !consolidateDone
                        ? '建议先读课文'
                        : undefined
                    }
                    href={`/english/words/weekly/${englishPlan.id}`}
                    color="blue"
                  />
                )}
                {previewNewCount > 0 && englishPlan?.id && (
                  <ThreeStepRow
                    index={(todayHasFocusWords ? 1 : 0) + (consolidateNewCount > 0 ? 1 : 0) + 1}
                    done={previewDone}
                    pendingDimmed={false}
                    icon="🔖"
                    title={`预习词练习 ${previewNewCount} 个`}
                    subtitle={
                      previewDone
                        ? `已完成${englishProgress?.previewScore !== undefined ? ` · ${englishProgress.previewScore}%` : ''}`
                        : '提前接触下周内容'
                    }
                    href={`/english/words/weekly/${englishPlan.id}`}
                    color="purple"
                  />
                )}
              </div>

              {todayWords.length > 0 ? (
                <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 pb-3">
                  {todayWords.map((word) => (
                    <WordCard
                      key={word.id ?? JSON.stringify([word.stage, word.unit, word.lesson, word.word])}
                      entry={word}
                      isNew={true}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-text-muted py-3 text-[13px]">今日暂无新词</div>
              )}

              {englishDone && (
                <div
                  className="mt-3 flex items-center gap-2 rounded-xl px-4 py-2.5"
                  style={{ background: '#dcfce7', border: '1px solid rgba(34,197,94,.2)' }}
                >
                  <span className="text-lg">🎉</span>
                  <span className="text-[12px] font-bold text-green-700">
                    今日英语已完成，得分 {englishProgress?.lastScore ?? 0}%
                  </span>
                </div>
              )}
            </>
          ) : null}
        </section>
      )}

      <AdaptivePlanTodayCard user={user} date={today} />

      {/* Chinese section — roadmap current level (same card as /chinese home) */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-text-primary flex items-center gap-2 text-[15px] font-extrabold">
            <span className="shadow-sticker-sm inline-flex h-7 w-7 items-center justify-center rounded-xl bg-orange-400 text-sm">
              📜
            </span>
            今日语文
          </h2>
          {!chineseLoading && (
            <Link
              href={chineseHref}
              onClick={() => { if (chineseFocusBook) setActiveChineseBook(chineseFocusBook) }}
              className="flex items-center gap-1 text-[12px] font-bold text-amber-700 no-underline transition-opacity hover:opacity-70"
            >
              前往学习
            </Link>
          )}
        </div>

        {isActualToday ? (
          <ChineseDailyCard />
        ) : (
          <div
            className="rounded-2xl px-4 py-4"
            style={{
              background: chineseHasTodayRun ? '#dcfce7' : '#fffbeb',
              border: `1.5px solid ${chineseHasTodayRun ? 'rgba(34,197,94,.25)' : 'rgba(245,158,11,.2)'}`,
            }}
          >
            {chineseTodayRun ? (
              <div className="flex items-center gap-2">
                <span className="text-lg">🎉</span>
                <span className="text-[12px] font-bold text-green-700">
                  已完成：{chineseRunLesson?.lessonTitle ?? chineseTodayRun.lessonKey}
                </span>
              </div>
            ) : (
              <div className="text-[12px] font-bold" style={{ color: '#92400e' }}>
                {chineseFocusPlan ? '当天没有语文学习记录' : '当天没有语文计划'}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Calc section */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-text-primary flex items-center gap-2 text-[15px] font-extrabold">
            <span className="shadow-sticker-sm inline-flex h-7 w-7 items-center justify-center rounded-xl bg-fuchsia-500 text-sm">
              🧮
            </span>
            今日口算挑战
          </h2>
          <Link
            href="/calc/session?mode=daily&start=1"
            className="flex items-center gap-1 text-[12px] font-bold text-violet-600 no-underline transition-opacity hover:opacity-70"
          >
            {calcAllDone ? '再练一组' : '前往练习'}
          </Link>
        </div>

        <div
          className="rounded-2xl px-4 py-4"
          style={{
            background: calcAllDone ? '#dcfce7' : '#f5f3ff',
            border: `1.5px solid ${calcAllDone ? 'rgba(34,197,94,.25)' : 'rgba(139,92,246,.2)'}`,
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-[24px]"
              style={{
                background: calcAllDone ? '#22c55e' : '#8b5cf6',
                color: 'white',
                boxShadow: calcAllDone
                  ? '0 3px 0 rgba(34,197,94,.3)'
                  : '0 3px 0 rgba(139,92,246,.3)',
              }}
            >
              {calcAllDone ? '✓' : '🧮'}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-[14px] font-extrabold"
                style={{ color: calcAllDone ? '#15803d' : '#6d28d9' }}
              >
                {calcAllDone && !calcPracticed ? '作业已打卡' : calcAllDone
                  ? `今日完成 ${calcDoneCount} 题`
                  : `进度 ${calcDoneCount} / ${calcTargetCount}`}
              </div>
              <div
                className="mt-0.5 text-[11px]"
                style={{ color: calcAllDone ? '#16a34a' : '#7c3aed' }}
              >
                {calcDoneCount > 0
                  ? `正确率 ${calcAccuracy}%${isActualToday ? ` · 已得 ⭐ ${calcDaily.todayCoins}` : ''}`
                  : calcAllDone ? '暂无口算答题记录' : isActualToday
                    ? '加减乘除闯关，答对得星星兑换奖券'
                    : '当天未练习口算'}
              </div>
            </div>
            {calcAllDone && <span className="text-2xl">🎉</span>}
          </div>
        </div>
      </section>

      {/* Math section */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-text-primary flex items-center gap-2 text-[15px] font-extrabold">
            <span className="shadow-sticker-sm inline-flex h-7 w-7 items-center justify-center rounded-xl bg-amber-400 text-sm">
              📐
            </span>
            今日数学题目
          </h2>
          <Link
            href={mathAllDone ? '/math/ny/plan' : '/math/ny/plan/practice'}
            className="flex items-center gap-1 text-[12px] font-bold text-orange-600 no-underline transition-opacity hover:opacity-70"
          >
            {mathAllDone ? '查看计划' : '前往做题'}
          </Link>
        </div>

        {hasMath ? (
          <div className="grid gap-2 lg:grid-cols-2">
            {mathProblems.map((prob, i) => {
              const done = prob.done
              const sectionColor = SECTION_COLORS[prob.section] ?? '#94a3b8'
              return (
                <Link
                  key={`${prob.planId}::${prob.assignmentId}`}
                  href={isActualToday && !done
                    ? `/math/ny/plan/practice?plan=${encodeURIComponent(prob.planId)}&assignment=${encodeURIComponent(prob.assignmentId)}`
                    : `/math/ny/${prob.lessonId}/${prob.section}/${prob.index}`}
                  className="flex items-center gap-3 rounded-2xl px-3.5 py-3 no-underline transition-all hover:-translate-y-0.5"
                  style={{
                    background: done ? '#f0fdf4' : '#ffffff',
                    border: `1.5px solid ${done ? 'rgba(34,197,94,.25)' : 'rgba(251,146,60,.2)'}`,
                    boxShadow: done ? '0 3px 0 rgba(34,197,94,.3)' : '0 3px 0 rgba(251,146,60,.3)',
                  }}
                >
                  {/* Status circle */}
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[13px] font-black"
                    style={{
                      background: done ? '#22c55e' : '#fff7ed',
                      border: done ? 'none' : '1.5px solid rgba(251,146,60,.3)',
                      color: done ? 'white' : '#c2410c',
                      boxShadow: done ? '0 3px 0 rgba(34,197,94,.3)' : 'none',
                    }}
                  >
                    {done ? '✓' : i + 1}
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-[13px] leading-tight font-semibold"
                      style={{
                        color: done ? '#16a34a' : '#1e293b',
                        textDecoration: done ? 'line-through' : 'none',
                        opacity: done ? 0.7 : 1,
                      }}
                    >
                      {prob.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span
                        className="rounded-full px-1.5 py-px text-[9px] font-bold"
                        style={{ background: `${sectionColor}18`, color: sectionColor }}
                      >
                        {SECTION_LABELS[prob.section] ?? prob.section}
                      </span>
                      <span className="text-text-muted text-[10px]">第 {prob.lessonId} 讲</span>
                    </div>
                  </div>
                </Link>
              )
            })}

            {mathAllDone && (
              <div
                className="mt-2 rounded-2xl px-4 py-3 text-center lg:col-span-2"
                style={{
                  background: '#dcfce7',
                  border: '1.5px solid rgba(34,197,94,.25)',
                }}
              >
                <span className="text-[13px] font-extrabold text-green-700">
                  🎉 今天所有数学题都完成啦！
                </span>
              </div>
            )}
          </div>
        ) : isActualToday ? (
          <div
            className="rounded-2xl border-2 border-dashed px-5 py-6 text-center"
            style={{ borderColor: 'rgba(251,146,60,.25)', background: 'rgba(255,247,237,.5)' }}
          >
            <div className="mb-2 text-3xl">📐</div>
            <div className="text-text-muted mb-3 text-[13px]">还没有本周数学计划</div>
            <Link
              href="/math/ny/plan"
              className="inline-block rounded-xl px-4 py-2 text-[13px] font-bold text-white no-underline transition-opacity hover:opacity-80"
              style={{ background: '#f97316', boxShadow: '0 3px 0 rgba(249,115,22,.3)' }}
            >
              创建数学计划
            </Link>
          </div>
        ) : (
          <div
            className="rounded-2xl border-2 border-dashed px-5 py-6 text-center"
            style={{ borderColor: 'rgba(251,146,60,.25)', background: 'rgba(255,247,237,.5)' }}
          >
            <div className="mb-2 text-3xl">📐</div>
            <div className="text-text-muted text-[13px]">该日期没有数学计划</div>
          </div>
        )}
      </section>
    </>
  )

  return (
    <div className={containerClassName ?? 'mx-auto max-w-[960px] px-4 pb-12 sm:px-6'}>
      {resetToast && (
        <div
          role="status"
          className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
        >
          {resetToast}
        </div>
      )}
      {isActualToday && <PlanCompanion plan={planSummary} />}
      <TodayPlanOverviewCards
        cards={overviewCards}
        weeklyPlan={overviewAdaptive ? null : englishPlan}
        linkable={date === undefined}
        allowReset={isActualToday}
        onResetToast={setResetToast}
        className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
      />
      {user && <WritingToday owner={user.id} date={today} />}
      {user && <ScheduledPages today={today} />}
      {details}
    </div>
  )
}
