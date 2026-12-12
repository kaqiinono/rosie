'use client'

import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { useAuth } from '@rosie/core'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import { useMathWrong } from '@rosie/math-kit/hooks/useMathWrong'
import {
  MATH_PLAN_SECTIONS,
  planEndDate,
  planProblemAnswerStatus,
  isPlanProblemDone,
} from '@rosie/math-kit/utils/math-helpers'
import { Check, ChevronDown, Ellipsis, LearningIcon, Star, StickerCard, Trash2 } from '@rosie/ui'
import { Badge, Button, DropdownMenu, IconButton } from '@rosie/ui/themes'
import FavoriteHeart from '@rosie/math-kit/components/shared/FavoriteHeart'
import PracticeViewDraftButton from '@rosie/math/components/shared/practice-queue/PracticeViewDraftButton'
import { resolveMathPlanProblem } from '@rosie/math/utils/practice-queue-from-plan'
import { todayStr } from '@rosie/core'
import { lessonDisplayLabel, lessonDisplayNum } from '@rosie/math-kit/utils/lesson-grade'
import { lessonByKey, routeForLesson } from '@rosie/math-kit/utils/lesson-registry'
import type { MathWeeklyPlan, MathPlanProblem, ProblemSet, Problem } from '@rosie/core'
import type { MathPlanSectionKey } from '@rosie/math-kit/utils/math-helpers'
import { sanitizeRichHtml } from '@rosie/math-kit/utils/sanitize-summary-html'

export function problemDetailHref(lessonId: string, section: string, index: number): string {
  const entry = lessonByKey(lessonId)
  const base = entry ? routeForLesson(entry) : `/math/ny/${lessonId}`
  return `${base}/${section}/${index}`
}

// ── Constants ──────────────────────────────────────────────────────────────────

export const MATH_PLAN_LESSONS = [
  {
    id: '1-12',
    label: '第12讲 · 巧算加减法进阶',
    short: '巧算加减法',
    emoji: '🔢',
    color: 'rgba(249,115,22,1)',
    bg: 'rgba(249,115,22,.08)',
    border: 'rgba(249,115,22,.25)',
    desc: '补数·凑整·连续自然数求和',
  },
  {
    id: '1-13',
    label: '第13讲 · 植树问题',
    short: '植树问题',
    emoji: '🌳',
    color: 'rgba(34,197,94,1)',
    bg: 'rgba(34,197,94,.08)',
    border: 'rgba(34,197,94,.25)',
    desc: '两端植·一端植·环形植',
  },
  {
    id: '1-15',
    label: '第15讲 · 和差问题',
    short: '和差问题',
    emoji: '➕',
    color: 'rgba(14,165,233,1)',
    bg: 'rgba(14,165,233,.08)',
    border: 'rgba(14,165,233,.25)',
    desc: '和差公式·移多补少·隐藏差',
  },
  {
    id: '1-18',
    label: '第18讲 · 和差倍初步',
    short: '和差倍初步',
    emoji: '✖️',
    color: 'rgba(168,85,247,1)',
    bg: 'rgba(168,85,247,.08)',
    border: 'rgba(168,85,247,.25)',
    desc: '和倍·差倍·三量联立',
  },
  {
    id: '1-23',
    label: '第23讲 · 逻辑推理',
    short: '逻辑推理',
    emoji: '🔍',
    color: 'rgba(139,92,246,1)',
    bg: 'rgba(139,92,246,.08)',
    border: 'rgba(139,92,246,.25)',
    desc: '排除法·假设法·对应法',
  },
  {
    id: '1-29',
    label: '第29讲 · 算符大作战',
    short: '算符大作战',
    emoji: '🎮',
    color: 'rgba(244,63,94,1)',
    bg: 'rgba(244,63,94,.08)',
    border: 'rgba(244,63,94,.25)',
    desc: '填算符·24点·奇偶性',
  },
  {
    id: '1-30',
    label: '第30讲 · 和差倍进阶',
    short: '和差倍进阶',
    emoji: '🧮',
    color: 'rgba(245,158,11,1)',
    bg: 'rgba(245,158,11,.08)',
    border: 'rgba(245,158,11,.3)',
    desc: '三量联立·倍比·进阶题',
  },
  {
    id: '1-34',
    label: '第34讲 · 乘法分配律',
    short: '乘法分配律问题',
    emoji: '🍑',
    color: 'rgba(159,130,246,1)',
    bg: 'rgba(159,130,246,.08)',
    border: 'rgba(159,130,246,.25)',
    desc: '装一袋，分多袋，找好朋友',
  },
  {
    id: '1-35',
    label: '第35讲 · 归一问题',
    short: '归一问题',
    emoji: '🐦',
    color: '#3b82f6',
    bg: 'rgba(59,130,246,.08)',
    border: 'rgba(59,130,246,.25)',
    desc: '单归一、双归一、反向归一',
  },
  {
    id: '1-36',
    label: '第36讲 · 星期几问题',
    short: '星期几',
    emoji: '📅',
    color: 'rgba(245,158,11,1)',
    bg: 'rgba(245,158,11,.08)',
    border: 'rgba(245,158,11,.3)',
    desc: '同月/跨月/跨年推算',
  },
  {
    id: '1-37',
    label: '第37讲 · 鸡兔同笼问题',
    short: '鸡兔同笼',
    emoji: '🐰',
    color: 'rgba(133,200,11,1)',
    bg: 'rgba(133,200,11,.08)',
    border: 'rgba(133,200,11,.3)',
    desc: '找头和，腿和，否则分组',
  },
  {
    id: '1-38',
    label: '第38讲 · 一笔画',
    short: '一笔画',
    emoji: '✏️',
    color: 'rgba(236,72,153,1)',
    bg: 'rgba(236,72,153,.08)',
    border: 'rgba(236,72,153,.3)',
    desc: '端点·奇点·偶点判断',
  },
  {
    id: '1-39',
    label: '第39讲 · 盈亏问题',
    short: '盈亏问题',
    emoji: '⚖️',
    color: 'rgba(16,185,129,1)',
    bg: 'rgba(16,185,129,.08)',
    border: 'rgba(16,185,129,.3)',
    desc: '总差额 ÷ 每份差额',
  },
  {
    id: '1-40',
    label: '第40讲 · 周长问题',
    short: '周长问题',
    emoji: '📐',
    color: 'rgba(99,102,241,1)',
    bg: 'rgba(99,102,241,.08)',
    border: 'rgba(99,102,241,.3)',
    desc: '拼图·剪切·平移·标向',
  },
  {
    id: '1-41',
    label: '第41讲 · 间隔趣题',
    short: '间隔趣题',
    emoji: '✂️',
    color: 'rgba(249,115,22,1)',
    bg: 'rgba(249,115,22,.08)',
    border: 'rgba(249,115,22,.3)',
    desc: '锯木头·爬楼·敲钟',
  },
  {
    id: '1-42',
    label: '第42讲 · 生活智力题',
    short: '生活智力题',
    emoji: '🧠',
    color: 'rgba(244,63,94,1)',
    bg: 'rgba(244,63,94,.08)',
    border: 'rgba(244,63,94,.3)',
    desc: '称重·换水·计时·找异物',
  },
  {
    id: '1-43',
    label: '第43讲 · 等差数列初识',
    short: '等差数列',
    emoji: '📊',
    color: 'rgba(6,182,212,1)',
    bg: 'rgba(6,182,212,.08)',
    border: 'rgba(6,182,212,.25)',
    desc: '首项·公差·项数·求和公式',
  },
  {
    id: '1-44',
    label: '第44讲 · 统筹优化',
    short: '统筹优化',
    emoji: '⏱️',
    color: 'rgba(99,102,241,1)',
    bg: 'rgba(99,102,241,.08)',
    border: 'rgba(99,102,241,.3)',
    desc: '排队·过河·路径·烙饼',
  },
  {
    id: '1-45',
    label: '第45讲 · 火柴棒变身',
    short: '火柴棒',
    emoji: '🔥',
    color: 'rgba(99,102,241,1)',
    bg: 'rgba(99,102,241,.08)',
    border: 'rgba(99,102,241,.3)',
    desc: '火柴棒图形·火柴棒算式',
  },
  {
    id: '1-46',
    label: '第46讲 · 抽屉原理与最不利',
    short: '抽屉·最不利',
    emoji: '🗄️',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '抽屉原理·最不利·保证问题',
  },
  {
    id: '1-47',
    label: '第47讲 · 方格中的秘密',
    short: '方格谜题',
    emoji: '🧩',
    color: 'rgba(192,38,211,1)',
    bg: 'rgba(192,38,211,.08)',
    border: 'rgba(192,38,211,.3)',
    desc: '数连·数桥·数方·变型数独',
  },
  {
    id: '2-2',
    label: '第2讲 · 等量代换与归一问题',
    short: '归一问题',
    emoji: '⚖️',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '归一·等量代换·分组统计',
  },
  {
    id: '2-1',
    label: '第1讲 · 加减法速算与巧算',
    short: '速算巧算',
    emoji: '🧮',
    color: 'rgba(99,102,241,1)',
    bg: 'rgba(99,102,241,.08)',
    border: 'rgba(99,102,241,.3)',
    desc: '凑整·去括号·按位相加·基准数',
  },
  {
    id: '2-7',
    label: '第7讲 · 数字谜',
    short: '数字谜',
    emoji: '🔐',
    color: 'rgba(14,165,233,1)',
    bg: 'rgba(14,165,233,.08)',
    border: 'rgba(14,165,233,.3)',
    desc: '加法谜·减法谜·数字和分析',
  },
  {
    id: '2-9',
    label: '第9讲 · 乘除法巧算',
    short: '乘除巧算',
    emoji: '✖️',
    color: 'rgba(217,119,6,1)',
    bg: 'rgba(217,119,6,.08)',
    border: 'rgba(217,119,6,.3)',
    desc: '凑整·抵消·分配律·公因数',
  },
  {
    id: '2-10',
    label: '第10讲 · 鸡兔同笼初步',
    short: '鸡兔同笼',
    emoji: '🐔',
    color: 'rgba(217,119,6,1)',
    bg: 'rgba(217,119,6,.08)',
    border: 'rgba(217,119,6,.3)',
    desc: '假设法·分组法·单位差变型',
  },
  {
    id: '2-11',
    label: '第11讲 · 一笔画与火柴棍问题',
    short: '一笔画与火柴棍',
    emoji: '✏️',
    color: 'rgba(217,119,6,1)',
    bg: 'rgba(217,119,6,.08)',
    border: 'rgba(217,119,6,.3)',
    desc: '奇偶点与最少笔数·火柴棍变形',
  },
  {
    id: '2-12',
    label: '第12讲 · 盈亏问题初步',
    short: '盈亏问题',
    emoji: '⚖️',
    color: 'rgba(217,119,6,1)',
    bg: 'rgba(217,119,6,.08)',
    border: 'rgba(217,119,6,.3)',
    desc: '盈盈·盈亏·亏亏·方案转化',
  },
  {
    id: '2-13',
    label: '第13讲 · 抽屉原理初步与植树问题',
    short: '抽屉与植树',
    emoji: '🌳',
    color: 'rgba(217,119,6,1)',
    bg: 'rgba(217,119,6,.08)',
    border: 'rgba(217,119,6,.3)',
    desc: '抽屉原理·最不利原则·植树间隔',
  },
  {
    id: '2-14',
    label: '第14讲 · 枚举法进阶',
    short: '枚举法进阶',
    emoji: '🔢',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '分类枚举·有序与无序分堆·硬币枚举',
  },
  {
    id: '2-15',
    label: '第15讲 · 几何图形认知',
    short: '几何图形',
    emoji: '📐',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '平面与立体·正方体展开·立体染色',
  },
  {
    id: '2-16',
    label: '第16讲 · 乘除法数字谜',
    short: '数字谜',
    emoji: '🧩',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '乘法部分积·除法试商·文字数字谜',
  },
  {
    id: '2-6',
    label: '第6讲 · 简单枚举',
    short: '简单枚举',
    emoji: '🔢',
    color: 'rgba(20,184,166,1)',
    bg: 'rgba(20,184,166,.08)',
    border: 'rgba(20,184,166,.3)',
    desc: '列举·分堆·组数·隔板',
  },
  {
    id: '2-5',
    label: '第5讲 · 找规律',
    short: '找规律',
    emoji: '🔮',
    color: 'rgba(245,158,11,1)',
    bg: 'rgba(245,158,11,.08)',
    border: 'rgba(245,158,11,.3)',
    desc: '数列·数表·图形编码',
  },
  {
    id: '2-4',
    label: '第4讲 · 差倍问题',
    short: '差倍问题',
    emoji: '📊',
    color: 'rgba(14,165,233,1)',
    bg: 'rgba(14,165,233,.08)',
    border: 'rgba(14,165,233,.3)',
    desc: '差倍·移多补少·年龄·和倍',
  },
  {
    id: '2-3',
    label: '第3讲 · 等量代换与归一问题',
    short: '代换归一',
    emoji: '⚖️',
    color: 'rgba(16,185,129,1)',
    bg: 'rgba(16,185,129,.08)',
    border: 'rgba(16,185,129,.3)',
    desc: '等量代换·消元·归一·反比例',
  },
]

export const CN_DAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
export const SECTION_EMOJI: Record<string, string> = {
  lesson: '📖',
  homework: '✏️',
  workbook: '📚',
  pretest: '📝',
  supplement: '📒',
}
export const SECTION_COLOR: Record<string, { bg: string; text: string; border: string }> = {
  lesson: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
  homework: { bg: '#fefce8', text: '#854d0e', border: '#fde68a' },
  workbook: { bg: '#f0fdf4', text: '#166534', border: '#bbf7d0' },
  pretest: { bg: '#fdf4ff', text: '#6b21a8', border: '#e9d5ff' },
  supplement: { bg: '#fffbeb', text: '#92400e', border: '#fde68a' },
}

// ── Helpers ───────────────────────────────────────────────────────────────────

export function fmtDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-')
  return `${Number(m)}/${Number(d)}`
}

/** Monday–Sunday ISO dates for the week that contains `isoDate` (local calendar). */
export function mondayWeekDates(isoDate: string): string[] {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  const dow = dt.getDay() // 0 = Sunday
  const toMonday = dow === 0 ? -6 : 1 - dow
  dt.setDate(dt.getDate() + toMonday)
  const out: string[] = []
  for (let i = 0; i < 7; i++) {
    const yy = dt.getFullYear()
    const mm = String(dt.getMonth() + 1).padStart(2, '0')
    const dd = String(dt.getDate()).padStart(2, '0')
    out.push(`${yy}-${mm}-${dd}`)
    dt.setDate(dt.getDate() + 1)
  }
  return out
}

export function countPlanDays(start: string, end: string): number {
  if (!start || !end || end < start) return 0
  const [y, m, d] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const cur = new Date(y, m - 1, d)
  const endDt = new Date(ey, em - 1, ed)
  let n = 0
  while (cur <= endDt) {
    n += 1
    cur.setDate(cur.getDate() + 1)
  }
  return n
}

export function availableSections(ps: ProblemSet): string[] {
  return MATH_PLAN_SECTIONS.filter(({ key }) => {
    if (key === 'supplement') return (ps.supplement?.length ?? 0) > 0
    if (key === 'workbook') return ps.workbook.length > 0
    if (key === 'lesson') return ps.lesson.length > 0
    if (key === 'homework') return ps.homework.length > 0
    if (key === 'pretest') return ps.pretest.length > 0
    return false
  }).map((s) => s.key)
}

export function defaultSectionsForLesson(ps: ProblemSet | undefined): string[] {
  if (!ps) return ['lesson', 'homework', 'pretest']
  const avail = availableSections(ps)
  const preferred = ['lesson', 'homework', 'pretest'].filter((s) => avail.includes(s))
  return preferred.length > 0 ? preferred : avail
}

export function fmtPlanRange(start: string, end: string): string {
  return `${fmtDate(start)} — ${fmtDate(end)}`
}

/** Prefer parent-set name; otherwise single-lesson short label or "N 个关卡". */
export function mathPlanDisplayName(plan: MathWeeklyPlan): string {
  const trimmed = plan.name?.trim()
  if (trimmed) return trimmed
  if (plan.randomMode) return plan.randomMode === 'rotation' ? '讲次轮换' : '每讲一题'
  const ids = plan.lessonIds ?? [plan.lessonId]
  if (ids.length === 1) {
    return (
      MATH_PLAN_LESSONS.find((l) => l.id === ids[0])?.short ??
      MATH_PLAN_LESSONS.find((l) => l.id === plan.lessonId)?.short ??
      ids[0]!
    )
  }
  return `${ids.length} 个关卡`
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const LOOKUP_SECTIONS: MathPlanSectionKey[] = [
  'lesson',
  'homework',
  'pretest',
  'workbook',
  'supplement',
]

function monthsCoveredByPlan(start: string, end: string): string[] {
  const keys: string[] = []
  let y = Number(start.slice(0, 4))
  let m = Number(start.slice(5, 7))
  const ey = Number(end.slice(0, 4))
  const em = Number(end.slice(5, 7))
  while (y < ey || (y === ey && m <= em)) {
    keys.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return keys.length > 0 ? keys : [start.slice(0, 7)]
}

function sectionProblems(ps: ProblemSet, section: MathPlanSectionKey): Problem[] {
  if (section === 'supplement') return ps.supplement ?? []
  if (section === 'lesson') return ps.lesson
  if (section === 'homework') return ps.homework
  if (section === 'pretest') return ps.pretest
  if (section === 'workbook') return ps.workbook
  return []
}

function resolveTagLabel(
  prob: MathPlanProblem,
  problemSets?: Record<string, ProblemSet>,
): string | undefined {
  if (prob.tagLabel?.trim()) return prob.tagLabel.trim()
  const ps = problemSets?.[prob.lessonId]
  if (!ps) return undefined
  for (const section of LOOKUP_SECTIONS) {
    const found = sectionProblems(ps, section).find((p) => p.id === prob.problemId)
    if (found?.tagLabel) return found.tagLabel
  }
  return undefined
}

/** e.g. "12巧算加减法" — lesson seq + short title only */
export function mathPlanLessonChip(prob: MathPlanProblem): string {
  const seq = lessonDisplayNum(prob.lessonId)
  const short = MATH_PLAN_LESSONS.find((l) => l.id === prob.lessonId)?.short ?? ''
  return seq != null ? `${seq}${short}` : short || prob.lessonId
}

/** e.g. "12巧算加减法-凑整法"；`compact` omits the specific tagLabel (mobile calendar). */
export function mathPlanProblemTypeChip(
  prob: MathPlanProblem,
  problemSets?: Record<string, ProblemSet>,
  opts?: { compact?: boolean },
): string {
  const head = mathPlanLessonChip(prob)
  if (opts?.compact) return head
  const tag = resolveTagLabel(prob, problemSets)
  return tag ? `${head}-${tag}` : head
}

export function uniqueDayTypeChips(
  problems: MathPlanProblem[],
  problemSets?: Record<string, ProblemSet>,
  opts?: { compact?: boolean },
): string[] {
  const seen = new Set<string>()
  const chips: string[] = []
  for (const p of problems) {
    const chip = mathPlanProblemTypeChip(p, problemSets, opts)
    if (seen.has(chip)) continue
    seen.add(chip)
    chips.push(chip)
  }
  return chips
}

function resolveFullProblem(
  prob: MathPlanProblem,
  problemSets?: Record<string, ProblemSet>,
): Problem | undefined {
  const ps = problemSets?.[prob.lessonId]
  if (!ps) return undefined
  for (const section of LOOKUP_SECTIONS) {
    const found = sectionProblems(ps, section).find((p) => p.id === prob.problemId)
    if (found) return found
  }
  return undefined
}

export type PlanPreviewCalendarProps = {
  plan: MathWeeklyPlan
  problemSets?: Record<string, ProblemSet>
  /** Controlled selection (learner map). When omitted with no onSelectDate, uses internal state. */
  selectedDate?: string | null
  onSelectDate?: (date: string | null) => void
  /** Reuse the learner's week cells without changing the management preview. */
  renderDayCell?: (date: string) => ReactNode
  /** Admin preview embeds a read-only problem list; learner map sets false. Default true. */
  showDayDetail?: boolean
  /** Learner: start practice for an unfinished problem on the selected day. */
  onPracticeProblem?: (prob: MathPlanProblem, dayProblems: MathPlanProblem[]) => void
}

function StatusChip({
  label,
  bg,
  color,
  border,
}: {
  label: string
  bg: string
  color: string
  border: string
}) {
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
      style={{ background: bg, color, border: `1px solid ${border}` }}
    >
      {label}
    </span>
  )
}

function DayCellChipStack({
  chips,
  className,
  chipClassName,
  chipStyle,
  max = 4,
}: {
  chips: string[]
  className?: string
  chipClassName?: string
  chipStyle?: CSSProperties
  max?: number
}) {
  const shown = chips.slice(0, max)
  const extra = chips.length - shown.length
  return (
    <div className={className}>
      {shown.map((chip) => (
        <div
          key={chip}
          className={chipClassName}
          style={{ background: 'rgba(255,255,255,.85)', ...chipStyle }}
          title={chip}
        >
          {chip}
        </div>
      ))}
      {extra > 0 && <div className="text-[9px] font-bold text-orange-500">+{extra}</div>}
    </div>
  )
}

export function PlanPreviewCalendar({
  plan,
  problemSets,
  selectedDate: controlledSelected,
  onSelectDate,
  renderDayCell,
  showDayDetail = true,
  onPracticeProblem,
}: PlanPreviewCalendarProps) {
  const { user } = useAuth()
  const { practiceCount } = useMathPracticeStats(user)
  const { wrongIds } = useMathWrong(user)
  const controlled = onSelectDate != null
  const end = planEndDate(plan)
  const months = useMemo(() => monthsCoveredByPlan(plan.weekStart, end), [plan.weekStart, end])
  const [monthIdx, setMonthIdx] = useState(0)
  const [internalSelected, setInternalSelected] = useState<string | null>(null)
  const selectedDate = controlled ? (controlledSelected ?? null) : internalSelected
  const selectedDoneKeys = useMemo(() => {
    if (!selectedDate) return new Set<string>()
    return new Set((plan.progress[selectedDate] ?? { doneKeys: [] }).doneKeys)
  }, [plan.progress, selectedDate])

  const setSelectedDate = (next: string | null) => {
    if (controlled) onSelectDate(next)
    else setInternalSelected(next)
  }

  const learner = Boolean(renderDayCell)
  const monthsKey = months.join(',') + (learner ? `:${controlledSelected?.slice(0, 7) ?? ''}` : '')
  const [syncedMonthsKey, setSyncedMonthsKey] = useState('')
  if (syncedMonthsKey !== monthsKey) {
    setSyncedMonthsKey(monthsKey)
    const prefer = (controlledSelected ?? todayStr()).slice(0, 7)
    const idx = months.indexOf(prefer)
    setMonthIdx(idx >= 0 ? idx : 0)
  }

  const viewMonth = months[Math.min(monthIdx, months.length - 1)] ?? months[0]!
  const [year, month] = viewMonth.split('-').map(Number) as [number, number]

  const dayMap = useMemo(() => {
    const map = new Map<string, MathPlanProblem[]>()
    for (const day of plan.days) map.set(day.date, day.problems)
    return map
  }, [plan.days])

  // Match the learner's Monday-first week view. The admin preview starts on Sunday.
  const weekdays = learner ? [...CN_DAYS.slice(1), CN_DAYS[0]!] : WEEKDAY_LABELS
  const cells = useMemo(() => {
    const prefix = `${year}-${String(month).padStart(2, '0')}-`
    const planDates = plan.days
      .map((d) => d.date)
      .filter((date) => date.startsWith(prefix))
      .sort()
    const list: { date: string | null; dayNum: number | null }[] = []
    if (planDates.length === 0) return list

    const first = planDates[0]!
    const weekday = new Date(`${first}T00:00:00`).getDay()
    const leadPad = learner ? (weekday + 6) % 7 : weekday
    for (let i = 0; i < leadPad; i++) list.push({ date: null, dayNum: null })

    // Keep sparse learner schedules under their actual weekdays.
    const firstDay = Number(first.slice(8, 10))
    for (const date of planDates) {
      const dayNum = Number(date.slice(8, 10))
      if (learner) {
        while (list.length < leadPad + dayNum - firstDay) list.push({ date: null, dayNum: null })
      }
      list.push({ date, dayNum })
    }

    const trailNeeded = (7 - (list.length % 7)) % 7
    for (let i = 0; i < trailNeeded; i++) list.push({ date: null, dayNum: null })
    return list
  }, [year, month, plan.days, learner])

  const selectedProblems = selectedDate ? (dayMap.get(selectedDate) ?? []) : []

  const canPrev = monthIdx > 0
  const canNext = monthIdx < months.length - 1

  const shiftMonth = (delta: number) => {
    setMonthIdx((i) => {
      const next = Math.min(months.length - 1, Math.max(0, i + delta))
      return next
    })
    if (!controlled) setInternalSelected(null)
  }

  return (
    <div
      className={learner ? undefined : 'mt-3 rounded-xl px-3 py-3 md:px-4 md:py-4'}
      style={learner ? undefined : { background: 'rgba(255,255,255,.7)', border: '1px solid rgba(0,0,0,.06)' }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <Button
          type="button"
          disabled={!canPrev}
          onClick={() => shiftMonth(-1)}
          variant="soft"
          color={learner ? 'indigo' : 'gray'}
          size={learner ? '3' : '1'}
          radius="full"
          aria-label="上个月"
        >
          ‹
        </Button>
        <span className={learner ? 'text-base font-bold text-indigo-950' : 'text-[13px] font-extrabold text-gray-700'}>
          {year}年{month}月
        </span>
        <Button
          type="button"
          disabled={!canNext}
          onClick={() => shiftMonth(1)}
          variant="soft"
          color={learner ? 'indigo' : 'gray'}
          size={learner ? '3' : '1'}
          radius="full"
          aria-label="下个月"
        >
          ›
        </Button>
      </div>
      <div className={learner
        ? 'text-text-secondary mb-2 grid grid-cols-7 gap-0.5 text-center text-xs font-bold sm:gap-2 sm:text-sm'
        : 'mb-1.5 grid grid-cols-7 gap-1.5'}
      >
        {weekdays.map((w) => (
          <div key={w} className={learner ? undefined : 'py-1 text-center text-[11px] font-bold text-gray-400'}>
            {w}
          </div>
        ))}
      </div>
      {cells.length === 0 ? (
        <div className="text-text-secondary py-6 text-center text-sm font-bold">本月无计划日</div>
      ) : (
        <div className={learner ? 'grid grid-cols-7 gap-x-0.5 gap-y-1.5 sm:gap-2' : 'grid grid-cols-7 gap-1.5'}>
          {cells.map((cell, i) => {
            if (!cell.date) {
              return <div key={`e-${i}`} className="min-h-2" />
            }
            if (renderDayCell) {
              return <Fragment key={cell.date}>{renderDayCell(cell.date)}</Fragment>
            }
            const problems = dayMap.get(cell.date) ?? []
            const compactChips = uniqueDayTypeChips(problems, problemSets, { compact: true })
            const fullChips = uniqueDayTypeChips(problems, problemSets)
            const isSelected = selectedDate === cell.date
            const dayDoneKeys = plan.progress[cell.date]?.doneKeys ?? []
            const doneCount = problems.filter((problem) =>
              isPlanProblemDone(problem, cell.date!, dayDoneKeys),
            ).length
            const isComplete = problems.length > 0 && doneCount === problems.length
            const isOverdueDay = !plan.randomMode && cell.date < todayStr() && !isComplete
            const isDeferredDay = problems.some((problem) => problem.isDeferred)
            const deferredSourceIds = new Set(
              (plan.deferredBatches ?? []).flatMap((batch) => batch.sourceAssignmentIds),
            )
            const isDeferredSourceDay = problems.some((problem) =>
              deferredSourceIds.has(problem.assignmentId ?? `${cell.date}::${problem.key}`),
            )
            return (
              // native-ok: 月历日格，多块内容（日期 + 进度 + 标签栈）按完成状态着色
              <button
                type="button"
                key={cell.date}
                onClick={() => {
                  if (controlled && !showDayDetail) {
                    setSelectedDate(cell.date)
                    return
                  }
                  setSelectedDate(selectedDate === cell.date ? null : cell.date)
                }}
                className="min-h-24 cursor-pointer rounded-lg px-1 py-1 text-left transition-all md:min-h-32 md:px-1.5 md:py-1.5"
                style={{
                  background: isSelected
                    ? 'rgba(251,146,60,.22)'
                    : isComplete
                      ? 'rgba(134,239,172,.45)'
                      : isOverdueDay
                        ? 'rgba(254,202,202,.55)'
                        : isDeferredDay
                          ? 'rgba(221,214,254,.6)'
                          : problems.length > 0
                            ? 'rgba(251,146,60,.1)'
                            : 'rgba(251,146,60,.04)',
                  border: isSelected
                    ? '2px solid rgba(234,88,12,.55)'
                    : isComplete
                      ? '1.5px solid rgba(34,197,94,.55)'
                      : isOverdueDay
                        ? '1.5px solid rgba(239,68,68,.5)'
                        : isDeferredDay
                          ? '1.5px solid rgba(124,58,237,.45)'
                          : '1px solid rgba(251,146,60,.22)',
                  boxShadow: isSelected ? '0 3px 0 rgba(249,115,22,.3)' : 'none',
                }}
              >
                <div className="text-[11px] font-bold text-orange-700 md:text-[12px]">
                  {cell.dayNum}
                  {problems.length > 0 && (
                    <span className="ml-1 text-[9px] font-medium text-orange-500/80">
                      {problems.length}题
                    </span>
                  )}
                </div>
                {problems.length > 0 && (
                  <div
                    className="mt-0.5 text-[8px] font-extrabold"
                    style={{
                      color: isComplete
                        ? '#15803d'
                        : isOverdueDay
                          ? '#dc2626'
                          : isDeferredDay
                            ? '#7c3aed'
                            : '#c2410c',
                    }}
                  >
                    {isComplete
                      ? isDeferredDay
                        ? '延期完成'
                        : '已完成'
                      : isDeferredSourceDay
                        ? '过期·已延期'
                        : isOverdueDay
                          ? '已过期'
                          : isDeferredDay
                            ? '延期任务'
                            : `未执行 ${doneCount}/${problems.length}`}
                  </div>
                )}
                {/* Mobile: lesson only (e.g. 7数字谜). Desktop: include tagLabel. */}
                <DayCellChipStack
                  chips={compactChips}
                  className="mt-1 flex flex-col gap-0.5 md:hidden"
                  chipClassName="rounded px-1 py-0.5 text-[9px] leading-snug font-bold break-words text-orange-900"
                />
                <DayCellChipStack
                  chips={fullChips}
                  className="mt-1 hidden flex-col gap-1 md:flex"
                  chipClassName="rounded px-1 py-0.5 text-[10px] leading-snug font-bold break-words text-orange-900"
                />
              </button>
            )
          })}
        </div>
      )}

      {showDayDetail && selectedDate && (
        <div
          className="mt-4 space-y-3 rounded-xl px-3 py-3 md:px-4"
          style={{ background: 'rgba(255,248,240,.9)', border: '1.5px solid rgba(251,146,60,.25)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="text-[13px] font-extrabold text-orange-900">
              {dayLabel(selectedDate)} · {fmtDate(selectedDate)}
              <span className="ml-2 text-[11px] font-bold text-orange-500">
                {selectedProblems.length} 道题
              </span>
            </div>
            <Button
              type="button"
              onClick={() => setSelectedDate(null)}
              variant="soft"
              color="gray"
              size="1"
              radius="full"
            >
              关闭
            </Button>
          </div>
          {selectedProblems.length === 0 ? (
            <div className="py-4 text-center text-[12px] font-bold text-gray-400">当日无必做题</div>
          ) : (
            selectedProblems.map((prob, idx) => {
              const full = resolveFullProblem(prob, problemSets)
              const typeChip = mathPlanProblemTypeChip(prob, problemSets)
              const sc = SECTION_COLOR[prob.section] ?? SECTION_COLOR.lesson
              const exec = isPlanProblemDone(prob, selectedDate!, selectedDoneKeys)
                ? 'done'
                : 'pending'
              const answer = planProblemAnswerStatus(prob.problemId, {
                wrongIds,
                practiceCount,
              })
              const isOverdue = Boolean(
                selectedDate && selectedDate < todayStr() && exec === 'pending',
              )
              return (
                <article
                  key={prob.key}
                  className="rounded-xl px-3.5 py-3"
                  style={{
                    background: 'rgba(255,255,255,.92)',
                    border: '1.5px solid rgba(0,0,0,.06)',
                  }}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-extrabold text-gray-500">{idx + 1}.</span>
                    <span className="text-[13px] font-extrabold text-gray-800">{prob.title}</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        background: sc.bg,
                        color: sc.text,
                        border: `1px solid ${sc.border}`,
                      }}
                    >
                      {MATH_PLAN_SECTIONS.find((s) => s.key === prob.section)?.label ??
                        prob.section}
                    </span>
                    <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                      {typeChip}
                    </span>
                    <StatusChip
                      label={
                        exec === 'done' ? '执行·已完成' : isOverdue ? '执行·过期未做' : '执行·未做'
                      }
                      bg={exec === 'done' ? 'rgba(34,197,94,.12)' : 'rgba(249,115,22,.12)'}
                      color={exec === 'done' ? '#15803d' : '#c2410c'}
                      border={exec === 'done' ? 'rgba(34,197,94,.35)' : 'rgba(249,115,22,.35)'}
                    />
                    {prob.isDeferred && (
                      <StatusChip
                        label={`延期自 ${fmtDate(prob.deferredFromDate ?? '')}`}
                        bg="rgba(124,58,237,.12)"
                        color="#6d28d9"
                        border="rgba(124,58,237,.3)"
                      />
                    )}
                    <StatusChip
                      label={
                        answer === 'wrong'
                          ? '答题·错题'
                          : answer === 'practiced'
                            ? '答题·已练'
                            : '答题·未练'
                      }
                      bg={
                        answer === 'wrong'
                          ? 'rgba(239,68,68,.12)'
                          : answer === 'practiced'
                            ? 'rgba(59,130,246,.12)'
                            : 'rgba(0,0,0,.05)'
                      }
                      color={
                        answer === 'wrong'
                          ? '#dc2626'
                          : answer === 'practiced'
                            ? '#1d4ed8'
                            : '#6b7280'
                      }
                      border={
                        answer === 'wrong'
                          ? 'rgba(239,68,68,.35)'
                          : answer === 'practiced'
                            ? 'rgba(59,130,246,.35)'
                            : 'rgba(0,0,0,.1)'
                      }
                    />
                  </div>
                  {full?.text ? (
                    <div
                      className="text-[13px] leading-relaxed text-gray-700 [&_strong]:font-extrabold [&_strong]:text-orange-800"
                      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(full.text) }}
                    />
                  ) : (
                    <div className="text-[12px] font-medium text-gray-400">
                      暂无题目正文（缺少题库数据）
                    </div>
                  )}
                  {full && (
                    <div className="mt-2 text-[11px] font-bold text-gray-400">
                      问：{full.finalQ}
                      {full.finalUnit ? `（${full.finalUnit}）` : ''}
                    </div>
                  )}
                  {onPracticeProblem && exec === 'pending' && (
                    <Button
                      type="button"
                      onClick={() => onPracticeProblem(prob, selectedProblems)}
                      variant="solid"
                      color="orange"
                      size="2"
                      radius="full"
                      className="mt-3"
                    >
                      做题 ✨
                    </Button>
                  )}
                </article>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}

export function dayLabel(dateStr: string): string {
  return CN_DAYS[new Date(dateStr + 'T00:00:00').getDay()]
}

// ── Sub-components ─────────────────────────────────────────────────────────────

// ── Sub-components ─────────────────────────────────────────────────────────────

export function SectionHeader({
  icon,
  label,
  count,
  accent = '#6b7280',
}: {
  icon: string
  label: string
  count: number
  accent?: string
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <span className="text-base">{icon}</span>
      <span
        className="text-[12px] font-extrabold tracking-wider uppercase"
        style={{ color: accent }}
      >
        {label}
      </span>
      <span
        className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
        style={{ background: `${accent}15`, color: accent }}
      >
        {count} 题
      </span>
      <div className="h-px flex-1" style={{ background: `${accent}20` }} />
    </div>
  )
}

export function CollapsibleSection({
  icon,
  label,
  count,
  doneCount,
  doneLabel = '已做',
  color = 'indigo',
  defaultExpanded = true,
  headerRight,
  children,
}: {
  icon: ReactNode
  label: string
  count: number
  doneCount?: number
  doneLabel?: string
  color?: 'indigo' | 'red' | 'amber' | 'violet'
  defaultExpanded?: boolean
  headerRight?: ReactNode
  children: ReactNode
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  return (
    <StickerCard as="section" elevation="sm" size="none" className="min-w-0 px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {/* native-ok: 整行折叠开关含标题、进度徽章和箭头，右侧的操作按钮独立。 */}
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="text-text-primary flex min-h-11 min-w-0 flex-1 basis-full cursor-pointer items-center gap-2 rounded-xl text-left hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-700 sm:basis-60"
        >
          <span aria-hidden className="shrink-0">{icon}</span>
          <span className="text-base leading-snug font-bold sm:text-lg">{label}</span>
          <Badge
            color={doneCount === count ? 'green' : color}
            variant="soft"
            radius="full"
            size="2"
            className="shrink-0 tabular-nums"
          >
            {doneCount != null ? `${doneLabel} ${doneCount}/${count}` : `${count} 题`}
          </Badge>
          <ChevronDown
            aria-hidden
            size={18}
            className={`text-text-secondary ml-auto shrink-0 transition-transform duration-200 motion-reduce:transition-none ${expanded ? 'rotate-180' : ''}`}
          />
        </button>
        {headerRight && <div className="w-full pb-2 sm:w-auto sm:pb-0">{headerRight}</div>}
      </div>
      {expanded && <div className="mt-1 mb-1.5">{children}</div>}
    </StickerCard>
  )
}

export function EmptyDay() {
  return (
    <StickerCard variant="soft" tone="paper" radius="md" className="flex items-center justify-center gap-2">
      <Star aria-hidden className="fill-amber-300 text-amber-700" size={20} />
      <p className="text-text-secondary text-sm font-bold">这天没有必做题。</p>
    </StickerCard>
  )
}

function PlanProblemRow({
  problem,
  done,
  problemSets,
  hasDraft,
  onPractice,
  secondaryAction,
  isWrong,
  children,
}: {
  problem: MathPlanProblem
  done: boolean
  problemSets?: Record<string, ProblemSet>
  hasDraft?: boolean
  onPractice?: () => void
  secondaryAction?: ReactNode
  isWrong?: boolean
  children: ReactNode
}) {
  const draftProblem = problemSets ? resolveMathPlanProblem(problem, problemSets) : undefined
  const lesson = MATH_PLAN_LESSONS.find((entry) => entry.id === problem.lessonId)
  const section = MATH_PLAN_SECTIONS.find((entry) => entry.key === problem.section)
  const tag = problem.tagLabel || draftProblem?.tagLabel
  const topic = tag && !problem.title.includes(tag) && tag !== lesson?.short ? tag : null

  return (
    <StickerCard
      as="article"
      tone={done ? 'success' : isWrong ? 'danger' : problem.isDeferred ? 'violet' : 'paper'}
      variant="soft"
      radius="md"
      size="sm"
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 sm:px-4"
    >
      <div className="col-span-2 min-w-0 wrap-anywhere sm:col-span-1">
        <h3 className="text-text-primary text-base leading-snug font-bold">{problem.title}</h3>
        <p className="text-text-secondary mt-1 text-sm leading-snug">
          {lessonDisplayLabel(problem.lessonId, true)}
          {lesson?.short && ` · ${lesson.short}`}
          {section && ` · ${section.label}`}
          {topic && ` · ${topic}`}
        </p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:col-start-1 sm:row-start-2">
        {children}
      </div>
      <div className="flex items-center gap-2 sm:col-start-2 sm:row-span-2 sm:row-start-1">
        {secondaryAction}
        {done ? (
          <PracticeViewDraftButton
            problem={draftProblem ?? undefined}
            problemId={problem.problemId}
            section={problem.section}
            hasDraft={hasDraft}
            className="min-h-11"
          />
        ) : onPractice ? (
          <Button type="button" onClick={onPractice} color="indigo" size="3" className="min-h-11">
            做题
          </Button>
        ) : (
          <Button asChild color="indigo" size="3" className="min-h-11">
            <Link href={problemDetailHref(problem.lessonId, problem.section, problem.index)}>做题</Link>
          </Button>
        )}
      </div>
    </StickerCard>
  )
}

export function ProblemCard({
  prob,
  done,
  isReview,
  isWrong,
  onPractice,
  problemSets,
  hasDraft,
  overdueDate,
  deferredSource,
}: {
  prob: MathPlanProblem
  done: boolean
  isReview?: boolean
  isWrong?: boolean
  /** When set,「做题」starts immersive practice instead of navigating to detail. */
  onPractice?: () => void
  /** Resolve live Problem for draft pad (plan page). */
  problemSets?: Record<string, ProblemSet>
  /** Batched draft presence from plan page — avoids per-card fetches. */
  hasDraft?: boolean
  /** ISO date when this card is an overdue make-up item. */
  overdueDate?: string
  /** Historical occurrence already copied to a later independent assignment. */
  deferredSource?: boolean
}) {
  const { user } = useAuth()
  const { practiceCount } = useMathPracticeStats(user)
  const problemPracticeCount = practiceCount[prob.problemId] ?? 0
  const deferred = prob.isDeferred && prob.deferredFromDate
    ? `延期自 ${fmtDate(prob.deferredFromDate)}`
    : '延期任务'

  return (
    <PlanProblemRow
      problem={prob}
      done={done}
      problemSets={problemSets}
      hasDraft={hasDraft}
      onPractice={onPractice}
      isWrong={isWrong}
      secondaryAction={<FavoriteHeart problemId={prob.problemId} variant="toolbar" />}
    >
      {done ? (
        <Badge color="green" radius="full">
          <Check aria-hidden size={14} />{prob.isDeferred ? '延期完成' : '已完成'}
        </Badge>
      ) : deferredSource ? (
        <Badge color="violet" radius="full">已延期</Badge>
      ) : overdueDate ? (
        <Badge color="red" radius="full">{fmtDate(overdueDate)} 待补做</Badge>
      ) : (
        <Badge color="indigo" radius="full">待做</Badge>
      )}
      {prob.isDeferred && <Badge color="violet" radius="full">{deferred}</Badge>}
      {isWrong && <Badge color="red" radius="full">错题</Badge>}
      {isReview && <Badge color="amber" radius="full">复习</Badge>}
      {problemPracticeCount > 0 && (
        <span className="text-text-secondary text-xs font-medium">练过 {problemPracticeCount} 次</span>
      )}
      {!done && !problemPracticeCount && <span className="text-text-secondary text-xs">未练过</span>}
    </PlanProblemRow>
  )
}

export function WeeklyLessonSection({
  problem,
  lessonId,
  reviewCount,
  coveredCount,
  totalCount,
  isDone,
  onSkip,
  onPractice,
  problemSets,
  hasDraft,
}: {
  problem: MathPlanProblem
  lessonId: string
  reviewCount: number
  coveredCount: number
  totalCount: number
  isDone: boolean
  onSkip: () => void
  onPractice?: () => void
  problemSets?: Record<string, ProblemSet>
  hasDraft?: boolean
}) {
  return (
    <CollapsibleSection
      icon={<LearningIcon name="focus" size={22} />}
      label={`本周旧讲 · ${lessonDisplayLabel(lessonId, true)}`}
      count={totalCount}
      doneCount={coveredCount}
      doneLabel="已覆盖"
      color="violet"
    >
      <PlanProblemRow
        problem={problem}
        done={isDone}
        problemSets={problemSets}
        hasDraft={hasDraft}
        onPractice={onPractice}
        secondaryAction={!isDone && (
          <Button type="button" onClick={onSkip} color="gray" variant="soft" size="3" className="min-h-11">
            跳过
          </Button>
        )}
      >
        <Badge color={isDone ? 'green' : 'violet'} radius="full">{isDone ? '已完成' : '旧讲复习'}</Badge>
        {reviewCount > 0 && <span className="text-text-secondary text-xs">已复习 {reviewCount} 次</span>}
      </PlanProblemRow>
    </CollapsibleSection>
  )
}

export function OptionalSection({
  problems,
  doneKeys,
  date,
  onPractice,
  problemSets,
  draftProblemIds,
}: {
  problems: MathPlanProblem[]
  doneKeys: Set<string>
  date: string
  onPractice?: (prob: MathPlanProblem) => void
  problemSets?: Record<string, ProblemSet>
  draftProblemIds?: Set<string>
}) {
  const doneCount = problems.filter((p) => isPlanProblemDone(p, date, doneKeys)).length

  return (
    <CollapsibleSection
      icon={<Star aria-hidden size={21} className="fill-amber-300 text-amber-800" />}
      label="选做题"
      count={problems.length}
      doneCount={doneCount}
      color="amber"
      defaultExpanded={false}
    >
      <div className="space-y-2.5">
        {problems.map((prob) => (
          <ProblemCard
            key={prob.key}
            prob={prob}
            done={isPlanProblemDone(prob, date, doneKeys)}
            problemSets={problemSets}
            hasDraft={draftProblemIds?.has(prob.problemId) ?? false}
            onPractice={
              isPlanProblemDone(prob, date, doneKeys) || !onPractice
                ? undefined
                : () => onPractice(prob)
            }
          />
        ))}
      </div>
    </CollapsibleSection>
  )
}

export function AllPlansList({
  plans,
  currentWeekStart: _currentWeekStart,
  onDelete,
  onEdit,
  onActivate,
  defaultExpanded = false,
  problemSets,
}: {
  plans: MathWeeklyPlan[]
  currentWeekStart: string
  onDelete: (weekStart: string) => void
  onActivate: (id: string, active: boolean) => void
  onEdit: (plan: MathWeeklyPlan) => void
  /** 管理页应设为 true，避免计划列表默认折叠看不见 */
  defaultExpanded?: boolean
  /** Used to resolve tagLabel for legacy plans missing it on stored problems */
  problemSets?: Record<string, ProblemSet>
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const [openDays, setOpenDays] = useState<Set<string>>(() => new Set())
  const today = todayStr()

  const toggleDayPreview = (weekStart: string) => {
    setOpenDays((prev) => {
      const next = new Set(prev)
      if (next.has(weekStart)) next.delete(weekStart)
      else next.add(weekStart)
      return next
    })
  }

  return (
    <section aria-label="计划列表">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-text-primary text-lg font-bold">计划列表</h2>
        <Badge radius="full" color="blue">{plans.length} 个</Badge>
        <Button
          type="button"
          variant="ghost"
          color="gray"
          className="ml-auto"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? '收起列表' : '展开列表'}
        </Button>
      </div>
      {expanded && (
        <ul className="space-y-3">
          {plans.map((plan) => {
            const title = mathPlanDisplayName(plan)
            const id = plan.id ?? plan.weekStart
            const endDate = planEndDate(plan)
            const isCurrent = plan.randomMode
              ? plan.randomStatus === 'active'
              : plan.weekStart <= today && today <= endDate
            let status = '未开始'
            if (plan.randomMode) {
              if (isCurrent) status = '已启用'
              else if (plan.randomStatus === 'completed') status = '已完成'
              else status = (plan.batchIndex ?? -1) >= 0 ? '已暂停' : '待启用'
            } else if (isCurrent) status = '进行中'
            else if (endDate < today) status = '已过期'
            const totalProblems = plan.days.reduce((sum, d) => sum + d.problems.length, 0)
            const dayCount = plan.days.length
            const daysOpen = openDays.has(id)
            return (
              <StickerCard as="li" key={id} tone={isCurrent ? 'sky' : 'white'} size="sm" elevation="sm">
                <div className="flex items-center gap-2.5">
                  <LearningIcon name={plan.randomMode ? 'wordCards' : 'plan'} size={28} />
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-text-primary text-lg font-bold wrap-anywhere">{title}</h3>
                    <div className="flex items-center gap-1.5">
                      <Badge radius="full" color={plan.randomMode ? 'violet' : 'blue'}>
                        {plan.randomMode ? '随机计划' : '常规计划'}
                      </Badge>
                      <Badge radius="full" color={isCurrent ? 'green' : 'gray'}>{status}</Badge>
                    </div>
                  </div>
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger>
                      <IconButton
                        type="button"
                        variant="ghost"
                        color={isCurrent ? 'blue' : 'gray'}
                        size="2"
                        className="relative m-1.5 box-border size-8 shrink-0 after:absolute after:-inset-1.5 after:rounded-full"
                        aria-label={`${title}的更多操作`}
                      >
                        <Ellipsis size={20} aria-hidden="true" />
                      </IconButton>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Content align="end">
                      <DropdownMenu.Item color="red" onSelect={() => onDelete(id)}>
                        <Trash2 size={16} aria-hidden="true" />
                        删除
                      </DropdownMenu.Item>
                    </DropdownMenu.Content>
                  </DropdownMenu.Root>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2 sm:pl-[38px]">
                  <p className="text-text-secondary flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-sm">
                    {plan.randomMode ? (
                      <span>{plan.randomMode === 'all' ? '每个讲次各出一题' : `每批轮换 ${plan.problemsPerDay} 讲`}</span>
                    ) : (
                      <>
                        <span>{fmtPlanRange(plan.weekStart, endDate)}</span>
                        <span>{dayCount} 天 · 共 {totalProblems} 题 · 每天约 {plan.problemsPerDay} 题</span>
                      </>
                    )}
                  </p>
                  <div
                    className="ml-auto flex flex-wrap items-center justify-end gap-2 [&>button]:min-h-11 [&>button]:min-w-16"
                    role="group"
                    aria-label={`${title}的操作`}
                  >
                    <Button
                      type="button"
                      size="2"
                      disabled={plan.days.length === 0}
                      onClick={() => toggleDayPreview(id)}
                      variant="soft"
                      color="blue"
                      radius="full"
                      aria-expanded={daysOpen}
                    >
                      {daysOpen ? '收起' : '预览'}
                    </Button>
                    {plan.randomMode && plan.randomStatus !== 'completed' && (
                      <Button
                        type="button"
                        size="2"
                        variant="soft"
                        radius="full"
                        color={isCurrent ? 'gray' : 'indigo'}
                        onClick={() => onActivate(id, !isCurrent)}
                      >
                        {plan.randomStatus === 'active' ? '暂停' : '启用'}
                      </Button>
                    )}
                    {(!plan.randomMode || plan.batchIndex === -1) && (
                      <Button
                        type="button"
                        size="2"
                        onClick={() => onEdit(plan)}
                        variant="soft"
                        color="gray"
                        radius="full"
                      >
                        编辑
                      </Button>
                    )}
                  </div>
                </div>
                {daysOpen && <PlanPreviewCalendar plan={plan} problemSets={problemSets} />}
              </StickerCard>
            )
          })}
        </ul>
      )}
    </section>
  )
}
