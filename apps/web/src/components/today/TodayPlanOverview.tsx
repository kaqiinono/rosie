'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import {
  useAuth,
  getTodayPlanSyncStatus,
  clearTodayPlanSubjectPending,
  PRACTICE_PENDING_CHANGED_EVENT,
  type TodayPlanSubjectKey,
  type TodayPlanSyncStatus,
} from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'

export type TodayPlanCardModel = {
  key: 'calc' | 'english' | 'math' | 'chinese'
  label: string
  icon: string
  href: string | null
  resumeHref?: string | null
  done: number | string | null
  total: number | null
  subtitle: string
  subtitleRepeatsProgress?: boolean
  pct: number
  allDone?: boolean
  tone: {
    idleBg: string
    idleBorder: string
    idleShadow: string
    label: string
    value: string
    subtitle: string
    bar: string
  }
}

const DONE_TONE = {
  idleBg: '#dcfce7',
  idleBorder: 'rgba(34,197,94,.3)',
  idleShadow: '0 3px 0 rgba(34,197,94,.3)',
  label: '#16a34a',
  value: '#15803d',
  subtitle: '#16a34a',
  bar: '#22c55e',
}

export function checkedHomeworkCard(card: TodayPlanCardModel): TodayPlanCardModel {
  return { ...card, done: '✓', total: null, pct: 100, allDone: true, tone: DONE_TONE,
    subtitle: '作业已打卡', subtitleRepeatsProgress: false }
}

export type BuildTodayPlanCardsInput = {
  calc: {
    done: number
    target: number
    coins: number
    accuracy: number
    allDone: boolean
    href?: string
  }
  english: {
    doneCount: number
    total: number
    lastScore?: number
    allDone: boolean
    href: string
    resumeHref?: string
    /** Overrides default 「N 个新词待学」 when set */
    subtitle?: string
  }
  math: {
    done: number
    total: number
    allDone: boolean
    href?: string
  }
  chinese: {
    done: number | string | null
    total: number | null
    subtitle: string
    pct: number
    allDone: boolean
    href: string
    resumeHref?: string | null
  }
}

/** Shared card models — order: 口算 → 英语 → 数学 → 语文 */
export function buildTodayPlanCards(input: BuildTodayPlanCardsInput): TodayPlanCardModel[] {
  const { calc, english, math, chinese } = input
  return [
    {
      key: 'calc',
      label: '口算',
      icon: '🧮',
      href: calc.href ?? '/calc/session?mode=daily&start=1',
      done: calc.done,
      total: calc.target,
      allDone: calc.allDone,
      subtitle: calc.allDone
        ? calc.coins > 0
          ? `🎉 完成 · 得 ${calc.coins}⭐`
          : '🎉 已完成'
        : calc.done > 0
          ? `正确率 ${calc.accuracy}%`
          : '今日还未练习',
      subtitleRepeatsProgress: !calc.allDone && calc.done === 0,
      pct: calc.target > 0 ? Math.min(100, (calc.done / calc.target) * 100) : 0,
      tone: calc.allDone
        ? DONE_TONE
        : {
            idleBg: '#f3e8ff',
            idleBorder: 'rgba(139,92,246,.25)',
            idleShadow: '0 3px 0 rgba(139,92,246,.3)',
            label: '#7c3aed',
            value: '#8b5cf6',
            subtitle: '#6d28d9',
            bar: '#8b5cf6',
          },
    },
    {
      key: 'english',
      label: '英语',
      icon: '📖',
      href: english.href,
      resumeHref: english.resumeHref,
      done: english.doneCount,
      total: english.total,
      allDone: english.allDone,
      subtitle: english.allDone
        ? english.lastScore !== undefined
          ? `得分 ${english.lastScore}% 🎉`
          : (english.subtitle ?? '今日任务已完成 🎉')
        : (english.subtitle ?? `${english.total} 个词待练`),
      subtitleRepeatsProgress: !english.allDone && english.subtitle === undefined,
      pct: english.allDone
        ? 100
        : english.total > 0
          ? Math.min(100, (english.doneCount / english.total) * 100)
          : 0,
      tone: english.allDone
        ? DONE_TONE
        : {
            idleBg: '#f0fdf4',
            idleBorder: 'rgba(16,185,129,.2)',
            idleShadow: '0 3px 0 rgba(16,185,129,.3)',
            label: '#0f766e',
            value: '#0d9488',
            subtitle: '#115e59',
            bar: '#10b981',
          },
    },
    {
      key: 'math',
      label: '数学',
      icon: '📐',
      href: math.href ?? '/math/ny/plan/practice',
      resumeHref: '/math/ny/plan/practice',
      done: math.done,
      total: math.total,
      allDone: math.allDone,
      subtitle: math.allDone ? '全部完成 🎉' : `还剩 ${Math.max(0, math.total - math.done)} 题`,
      subtitleRepeatsProgress: !math.allDone,
      pct: math.total > 0 ? (math.done / math.total) * 100 : 0,
      tone: math.allDone
        ? DONE_TONE
        : {
            idleBg: '#fff7ed',
            idleBorder: 'rgba(251,146,60,.25)',
            idleShadow: '0 3px 0 rgba(251,146,60,.3)',
            label: '#c2410c',
            value: '#ea580c',
            subtitle: '#9a3412',
            bar: '#f97316',
          },
    },
    {
      key: 'chinese',
      label: '语文',
      icon: '📜',
      href: chinese.href,
      resumeHref: chinese.resumeHref,
      done: chinese.done,
      total: chinese.total,
      allDone: chinese.allDone,
      subtitle: chinese.subtitle,
      pct: chinese.pct,
      tone: chinese.allDone
        ? DONE_TONE
        : {
            idleBg: '#fffbeb',
            idleBorder: 'rgba(245,158,11,.25)',
            idleShadow: '0 3px 0 rgba(245,158,11,.3)',
            label: '#b45309',
            value: '#d97706',
            subtitle: '#92400e',
            bar: '#f59e0b',
          },
    },
  ]
}

/** Flowing-light loading gradient in a subject color — pair with animate-shimmer.
 * `reverse` makes the highlight sweep left→right (the keyframe otherwise moves
 * the oversized background right→left). */
function shimmerStyle(color: string): CSSProperties {
  return {
    background: `${color}80`,
    backgroundSize: '200% 100%',
    animationDirection: 'reverse',
  }
}

type TodayPlanOverviewCardsProps = {
  cards: TodayPlanCardModel[]
  subjectIllustrations?: Record<TodayPlanSubjectKey, string>
  linkable?: boolean
  showProgressPercent?: boolean
  className?: string
  allowReset?: boolean
  onResetToast?: (message: string) => void
}

const SUBJECT_LABEL: Record<TodayPlanSubjectKey, string> = {
  calc: '口算',
  english: '英语',
  math: '数学',
  chinese: '语文',
}

const EMPTY_SYNC: Record<TodayPlanSubjectKey, TodayPlanSyncStatus> = {
  calc: 'none',
  english: 'none',
  math: 'none',
  chinese: 'none',
}

function SyncStatusChip({ status }: { status: TodayPlanSyncStatus }) {
  if (status === 'none') return null
  const unsynced = status === 'unsynced'
  return (
    <span
      className={`pointer-events-none inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${
        unsynced
          ? 'border-amber-200/80 bg-amber-50 text-amber-800'
          : 'border-emerald-200/80 bg-emerald-50 text-emerald-800'
      }`}
      title={unsynced ? '本机有未备份进度' : '进行中进度已备份到云端'}
    >
      {unsynced ? '未备份' : '已备份'}
    </span>
  )
}

export function TodayPlanOverviewCards({
  cards,
  subjectIllustrations,
  linkable = false,
  showProgressPercent = false,
  className,
  allowReset = false,
  onResetToast,
  offlineActions,
}: TodayPlanOverviewCardsProps & { offlineActions?: Partial<Record<TodayPlanSubjectKey, () => void>> }) {
  const { user } = useAuth()
  const [syncBySubject, setSyncBySubject] = useState(EMPTY_SYNC)
  const [resettingKey, setResettingKey] = useState<TodayPlanSubjectKey | null>(null)
  const [confirmSubject, setConfirmSubject] = useState<TodayPlanSubjectKey | null>(null)

  const refreshSync = useCallback(() => {
    setSyncBySubject(getTodayPlanSyncStatus(user?.id))
  }, [user?.id])

  useEffect(() => {
    refreshSync()
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshSync()
    }
    window.addEventListener('storage', refreshSync)
    window.addEventListener(PRACTICE_PENDING_CHANGED_EVENT, refreshSync)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('storage', refreshSync)
      window.removeEventListener(PRACTICE_PENDING_CHANGED_EVENT, refreshSync)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refreshSync])

  const openResetConfirm = (subject: TodayPlanSubjectKey, e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (resettingKey) return
    setConfirmSubject(subject)
  }

  const closeResetConfirm = () => {
    if (resettingKey) return
    setConfirmSubject(null)
  }

  const confirmReset = async () => {
    if (!confirmSubject || resettingKey) return
    const subject = confirmSubject
    setResettingKey(subject)
    try {
      const { cleared, failed } = await clearTodayPlanSubjectPending(user?.id, subject)
      refreshSync()
      if (failed > 0) {
        onResetToast?.('清除失败，请重试')
      } else if (cleared === 0) {
        onResetToast?.('暂无中途进度')
      }
    } catch {
      onResetToast?.('清除失败，请重试')
    } finally {
      setResettingKey(null)
      setConfirmSubject(null)
    }
  }

  return (
    <>
      <div className={className ?? 'grid grid-cols-2 gap-3 sm:grid-cols-4'}>
        {cards.map((card) => {
          const illustration = subjectIllustrations?.[card.key]
          const sync = offlineActions ? 'none' : syncBySubject[card.key]
          const showActions = allowReset && sync !== 'none'
          const resumeHref = card.resumeHref === undefined ? card.href : card.resumeHref
          const style = {
            background: card.tone.idleBg,
            border: `1.5px solid ${card.tone.idleBorder}`,
            boxShadow: card.tone.idleShadow,
          }
          const actionBorder = card.tone.idleBorder
          const progressValue = Math.min(100, Math.max(0, card.pct))
          const pct = Math.floor(progressValue)
          const hasCount = typeof card.done === 'number' && card.total !== null && card.total > 0
          const showSubtitle = !(showProgressPercent && hasCount && card.subtitleRepeatsProgress)
          const progress = (
            <div
              className={`overflow-hidden rounded-full bg-black/10 ${showProgressPercent ? 'h-2 min-w-0 flex-1' : 'mt-auto h-1.5'}`}
              role={showProgressPercent ? 'progressbar' : undefined}
              aria-label={showProgressPercent ? `${card.label}进度` : undefined}
              aria-valuenow={showProgressPercent && card.done !== null ? pct : undefined}
            >
              {card.done === null ? (
                <div className="animate-shimmer h-full w-full rounded-full" style={shimmerStyle(card.tone.bar)} />
              ) : (
                <div
                  className="h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none"
                  style={{ width: `${progressValue}%`, background: card.tone.bar }}
                />
              )}
            </div>
          )

          const content = (
            <>
              {!illustration && (
                <div className="pointer-events-none absolute -right-1 -bottom-1 text-3xl opacity-15">
                  {card.icon}
                </div>
              )}
              <div className="absolute top-1.5 right-1.5 z-[1]">
                <SyncStatusChip status={sync} />
              </div>
              <div
                className={`mb-1 text-[11px] font-bold tracking-widest uppercase ${
                  sync !== 'none' ? 'pr-14' : ''
                } ${illustration ? 'flex items-center gap-1.5' : ''}`}
                style={{ color: card.tone.label }}
              >
                {illustration && <Image src={illustration} alt="" width={22} height={22} unoptimized />}
                {card.label}
              </div>
              {card.done === null ? (
                // Loading: plain skeleton keeps the number row's height so the
                // progress bar stays pinned to the card bottom.
                <div className="h-[26px] w-[72px] animate-pulse rounded-lg bg-black/10" />
              ) : (
                card.done !== '' && (
                  <div
                    className="text-[26px] leading-none font-black"
                    style={{ color: card.tone.value }}
                  >
                    {card.done}
                    {card.total !== null && (
                      <span className="text-[16px] font-semibold opacity-60">/{card.total}</span>
                    )}
                  </div>
                )
              )}
              {showProgressPercent && (hasCount || card.allDone || card.done === null) && (
                <div className="mt-2 flex items-center gap-2">
                  {progress}
                  {card.done !== null && (
                    <span aria-hidden="true" className="shrink-0 text-xs font-semibold tabular-nums"
                      style={{ color: card.allDone ? card.tone.value : card.tone.subtitle }}>
                      {card.allDone ? '已完成' : `${pct}%`}
                    </span>
                  )}
                </div>
              )}
              {showSubtitle && (
                <div
                  className={`mt-1 mb-2 truncate font-medium ${showProgressPercent ? 'text-xs' : 'text-[10px]'}`}
                  style={{ color: card.tone.subtitle }}
                >
                  {card.subtitle}
                </div>
              )}
              {!showProgressPercent && progress}
            </>
          )

          const actionCellClass =
            'inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 px-2 py-2 text-[11px] font-bold transition-opacity hover:opacity-80 disabled:cursor-wait disabled:opacity-60'

          const actionBar = showActions ? (
            <div
              className="relative z-[2] flex"
              style={{
                borderTop: `1px solid ${actionBorder}`,
                background: 'rgba(255,255,255,.45)',
              }}
            >
              {resumeHref && (
                <Link
                  href={resumeHref}
                  className={`${actionCellClass} no-underline`}
                  style={{ color: card.tone.value }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span aria-hidden>▶</span>
                  <span>继续练习</span>
                </Link>
              )}
              {/* native-ok: 卡片底部分段操作条的单元格，需与相邻「继续练习」链接等宽等高并带分隔边线，Radix Button 不适用 */}
              <button
                type="button"
                title="清除本轮中途进度"
                aria-label={`清除${card.label}中途进度`}
                disabled={resettingKey === card.key}
                onClick={(e) => openResetConfirm(card.key, e)}
                className={`${actionCellClass} cursor-pointer`}
                style={{
                  color: '#be123c',
                  borderLeft: `1px solid ${actionBorder}`,
                }}
              >
                <span aria-hidden>{resettingKey === card.key ? '⏳' : '↺'}</span>
                <span>{resettingKey === card.key ? '清除中…' : '清除进度'}</span>
              </button>
            </div>
          ) : null

          const offlineAction = offlineActions?.[card.key]
          if (offlineAction) return (
            <Button key={card.key} variant="ghost" onClick={offlineAction}
              className="relative m-0 h-auto flex-col items-stretch gap-0 overflow-hidden rounded-2xl px-4 py-3.5 text-left"
              style={style}>
              {content}
            </Button>
          )

          // Content-only clickable card when no action strip.
          if (linkable && card.href && !showActions) {
            return (
              <Link
                key={card.key}
                href={card.href}
                className="relative flex flex-col overflow-hidden rounded-2xl px-4 py-3.5 no-underline transition-transform
                  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-8)]
                  motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none"
                style={style}
              >
                {content}
              </Link>
            )
          }

          return (
            <div
              key={card.key}
              className="relative flex flex-col overflow-hidden rounded-2xl transition-all hover:-translate-y-0.5"
              style={style}
            >
              {linkable && card.href ? (
                <Link
                  href={card.href}
                  className="relative flex flex-1 flex-col px-4 py-3.5 no-underline"
                  style={{ color: 'inherit' }}
                >
                  {content}
                </Link>
              ) : (
                <div className="relative flex flex-1 flex-col px-4 py-3.5">{content}</div>
              )}
              {actionBar}
            </div>
          )
        })}
      </div>

      {confirmSubject && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 px-4"
          role="presentation"
          onClick={closeResetConfirm}
        >
          <StickerCard
            radius="md"
            className="w-full max-w-[360px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="today-plan-reset-title"
            aria-describedby="today-plan-reset-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mb-1 text-[15px] font-extrabold tracking-wide text-slate-800"
              id="today-plan-reset-title"
            >
              清除「{SUBJECT_LABEL[confirmSubject]}」中途进度？
            </div>
            <p
              className="mb-5 text-[13px] leading-relaxed font-medium text-slate-500"
              id="today-plan-reset-desc"
            >
              只会丢掉这一轮还没练完的进度，今日已完成的任务不会动。清除后需要重新开始。
            </p>
            <div className="flex gap-2.5">
              <Button
                type="button"
                onClick={closeResetConfirm}
                disabled={!!resettingKey}
                variant="soft"
                color="gray"
                size="2"
                className="flex-1"
              >
                先留着
              </Button>
              <Button
                type="button"
                onClick={() => void confirmReset()}
                disabled={!!resettingKey}
                variant="soft"
                color="ruby"
                size="2"
              >
                {resettingKey ? '清除中…' : '确认清除'}
              </Button>
            </div>
          </StickerCard>
        </div>
      )}
    </>
  )
}
