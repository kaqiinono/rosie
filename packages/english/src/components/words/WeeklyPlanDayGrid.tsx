'use client'

import type { WeeklyPlan } from '@rosie/core'
import { fmtDate, type WordKind } from '../../utils/english-helpers'
import { configuredPreviewAccess } from '../../utils/configuredEnglishPlan'

type WeeklyPlanDayGridProps = {
  plan: Pick<WeeklyPlan, 'days' | 'progress' | 'practice' | 'wordKinds' | 'dailyLessonModes'>
  today: string
  cnDays: readonly string[]
  planClassification: ReadonlyMap<string, WordKind>
  selectedDate: string | null
  onSelect: (date: string | null) => void
}

const colors = {
  done: {
    normal: { borderColor: '#4ade80', color: '#4ade80', background: 'rgba(74,222,128,.08)' },
    selected: { borderColor: '#4ade80', color: '#6ee7a0', background: 'rgba(74,222,128,.25)', boxShadow: '0 3px 0 rgba(74,222,128,.3)' },
  },
  today: {
    normal: { borderColor: '#f59e0b', color: '#fbbf24', background: 'rgba(245,158,11,.1)' },
    selected: { borderColor: '#f59e0b', color: '#fcd34d', background: 'rgba(245,158,11,.25)', boxShadow: '0 3px 0 rgba(245,158,11,.3)' },
  },
  past: {
    normal: { borderColor: 'rgba(248,113,113,.3)', color: 'rgba(248,113,113,.6)', background: 'rgba(255,255,255,.03)' },
    selected: { borderColor: 'rgba(248,113,113,.8)', color: 'rgba(248,113,113,1)', background: 'rgba(248,113,113,.18)', boxShadow: '0 3px 0 rgba(248,113,113,.3)' },
  },
  future: {
    normal: { borderColor: 'rgba(255,255,255,.07)', color: 'rgba(255,255,255,.35)', background: 'rgba(255,255,255,.03)' },
    selected: { borderColor: 'rgba(255,255,255,.7)', color: 'rgba(255,255,255,.9)', background: 'rgba(255,255,255,.14)', boxShadow: '0 3px 0 rgba(255,255,255,.3)' },
  },
}

export default function WeeklyPlanDayGrid({
  plan, today, cnDays, planClassification, selectedDate, onSelect,
}: WeeklyPlanDayGridProps) {
  // A word introduced more than once contributes only once to the running totals.
  const introduced = new Set<string>()
  let previewCount = 0
  return (
    <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto px-7 py-2 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0 sm:py-0">
      {plan.days.map(({ date, newWordKeys }, index) => {
        for (const key of newWordKeys) {
          if (introduced.has(key)) continue
          introduced.add(key)
          if (planClassification.get(key) === 'preview') previewCount++
        }
        const state = plan.progress[date]?.quizDone === true ? 'done'
          : date === today ? 'today' : date < today ? 'past' : 'future'
        const selected = selectedDate === date
        const access = plan.practice?.mode === 'adaptive' && plan.days.length > 1
          ? configuredPreviewAccess(plan, date) : null
        const label = state === 'done' ? '✓ 完成' : state === 'today' ? '今天'
          : access?.dynamic ? `必记 ${access.required.length} · 已解锁 ${access.unlocked.size}`
          : `必记 ${introduced.size - previewCount} · 预习 ${previewCount}`
        return (
          // native-ok: 周计划日期卡片包含星期、日期和累计词数三行，逐日着色并支持再次点击取消。
          <button
            key={date}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(selected ? null : date)}
            className="flex min-w-[3.6rem] shrink-0 cursor-pointer flex-col items-center gap-1 rounded-[12px] border-[1.5px] px-2 py-3 transition-all select-none motion-reduce:transition-none sm:min-w-0 sm:px-1"
            style={{
              ...colors[state][selected ? 'selected' : 'normal'],
              transform: selected ? 'translateY(-2px) scale(1.05)' : undefined,
            }}
          >
            <span className="text-[.6rem] font-extrabold opacity-70">{cnDays[index]}</span>
            <span className="font-fredoka text-[1.05rem] leading-none">{fmtDate(date)}</span>
            <span className="text-center text-[.58rem] leading-tight font-bold opacity-60">{label}</span>
          </button>
        )
      })}
    </div>
  )
}
