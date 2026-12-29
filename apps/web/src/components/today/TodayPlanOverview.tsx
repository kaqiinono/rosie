'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import {
  useAuth,
  useTodayStr,
  todayStr,
  isActiveAccount,
  isPendingUnsynced,
  listTodayPendingBySubject,
  weeklyPendingForDay,
  type WeeklyPlan,
  clearTodayPlanSubjectPending,
  PRACTICE_PENDING_CHANGED_EVENT,
  type TodayPlanSubjectKey,
  type TodayPlanSyncStatus,
} from '@rosie/core'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { exchangeSessionCodes } from '@rosie/english/utils/englishQuizCodec'
import { clearOfflineEnglishDraft, offlineEnglishDraft } from '@/lib/offline/englishAssignment'
import { OFFLINE_CHANGED, readOfflineState } from '@/lib/offline/store'
import { Button } from '@rosie/ui/themes'
import { AppDialog } from '@rosie/ui'
import { HomePlanCard } from './HomePlanCard'

export type TodayPlanCardModel = {
  key: 'calc' | 'english' | 'math' | 'chinese'
  label: string
  icon: string
  href: string | null
  resumeHref?: string | null
  done: number | string | null
  total: number | null
  unit?: '题' | '词'
  subtitle: string
  subtitleRepeatsProgress?: boolean
  pct: number
  allDone?: boolean
  homeworkChecked?: boolean
  loading?: boolean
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
  return { ...card, done: '✓', total: null, pct: 100, allDone: true, homeworkChecked: true, tone: DONE_TONE,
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
    unit?: '题' | '词'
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
      subtitleRepeatsProgress: calc.allDone ? calc.coins === 0 : calc.done === 0,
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
      unit: english.unit,
      allDone: english.allDone,
      subtitle: english.allDone
        ? english.lastScore !== undefined
          ? `得分 ${english.lastScore}% 🎉`
          : (english.subtitle ?? '今日任务已完成 🎉')
        : (english.subtitle ?? `${english.total} 个词待练`),
      subtitleRepeatsProgress: english.subtitle === undefined && (!english.allDone || english.lastScore === undefined),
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
      subtitleRepeatsProgress: true,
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
  weeklyPlan?: WeeklyPlan | null
  subjectIllustrations?: Record<TodayPlanSubjectKey, string>
  linkable?: boolean
  compactHome?: boolean
  homeDetails?: Partial<Record<TodayPlanSubjectKey, ReactNode>>
  renderTrailingCard?: (footerDisplay?: string) => ReactNode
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

type PendingGroups = ReturnType<typeof listTodayPendingBySubject>
type ResetRequest = {
  owner: string
  day: string
  subject: TodayPlanSubjectKey
  entries: PendingGroups[TodayPlanSubjectKey]
  offline?: ReturnType<typeof offlineEnglishDraft>
}

const pendingNames = {
  english_weekly: '英语计划', english_adaptive: '英语自适应',
  math: '数学计划', calc: '口算日练', chinese: '语文计划',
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
  weeklyPlan,
  subjectIllustrations,
  linkable = false,
  compactHome = false,
  homeDetails,
  renderTrailingCard,
  showProgressPercent = false,
  className,
  allowReset = false,
  onResetToast,
  offlineActions,
}: TodayPlanOverviewCardsProps & { offlineActions?: Partial<Record<TodayPlanSubjectKey, () => void>> }) {
  const userId = useAuth().user?.id
  const day = useTodayStr()
  const [pending, setPending] = useState<PendingGroups | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [resettingKey, setResettingKey] = useState<TodayPlanSubjectKey | null>(null)
  const [request, setRequest] = useState<ResetRequest | null>(null)
  const [offlineDraft, setOfflineDraft] = useState<ResetRequest['offline']>()
  const planId = weeklyPlan?.id
  const offline = offlineDraft && offlineDraft.planId === planId && offlineDraft.day === day ? offlineDraft : undefined

  useEffect(() => {
    if (!allowReset || !userId || !planId) return
    let revision = 0
    const reload = () => {
      const read = ++revision
      void readOfflineState(userId).then(state => {
        if (read === revision) setOfflineDraft(offlineEnglishDraft(state, planId, day))
      }).catch(() => undefined)
    }
    reload()
    window.addEventListener(OFFLINE_CHANGED, reload)
    document.addEventListener('visibilitychange', reload)
    return () => {
      revision++
      window.removeEventListener(OFFLINE_CHANGED, reload)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [allowReset, userId, planId, day])

  const readPending = useCallback(() => {
    const groups = listTodayPendingBySubject(userId, day)
    if (weeklyPlan?.id) {
      groups.english = weeklyPendingForDay(userId, weeklyPlan.id, day,
        weeklyPlan.pendingSession && exchangeSessionCodes(weeklyPlan.pendingSession))
    } else if (weeklyPlan === null) {
      groups.english = groups.english.filter(entry => entry.kind === 'english_adaptive')
    }
    return groups
  }, [userId, day, weeklyPlan])

  const refreshSync = useCallback(() => setPending(readPending()), [readPending])

  useEffect(() => {
    setRequest(null)
    if (!allowReset || !userId) return
    const reload = () => {
      if (document.visibilityState === 'visible' && englishWeeklyPlansStore.getSessionData(userId)) {
        void englishWeeklyPlansStore.refreshInBackground(userId).catch(() => undefined)
      }
    }
    reload()
    document.addEventListener('visibilitychange', reload)
    return () => document.removeEventListener('visibilitychange', reload)
  }, [allowReset, day, userId, planId])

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

  const openResetConfirm = (subject: TodayPlanSubjectKey, button: HTMLButtonElement) => {
    if (!userId || resettingKey) return
    const entries = readPending()[subject]
    const draft = subject === 'english' ? offline : undefined
    if ((!entries.length && !draft) || entries.some(item => item.envelope.awaitingSettlement)) {
      refreshSync()
      onResetToast?.(entries.length ? '成绩待确认，已保留该科暂存' : '暂无中途进度')
      return
    }
    trigger.current = button
    setRequest({ owner: userId, day, subject, entries, offline: draft })
  }

  const confirmReset = async () => {
    if (!request || resettingKey) return
    if (request.day !== todayStr() || request.owner !== userId || !isActiveAccount(request.owner)) {
      setRequest(null)
      onResetToast?.('账号或日期已变化，请重新查看暂存')
      return
    }
    const { owner, subject, entries } = request
    setResettingKey(subject)
    try {
      const result = await clearTodayPlanSubjectPending(owner, subject, day, entries)
      if (!isActiveAccount(owner)) return
      if (subject === 'english' && entries[0]?.weekly) {
        const { scopeKey, weekly } = entries[0]
        if (!result.failed) {
          englishWeeklyPlansStore.patchSessionData(owner, plans => plans.map(plan =>
            plan.id === scopeKey && plan.pendingSession?.selectedDate === day &&
              plan.pendingSession.savedAt === weekly?.cloud?.savedAt
              ? { ...plan, pendingSession: undefined } : plan))
        }
        void englishWeeklyPlansStore.refreshInBackground(owner).catch(() => undefined)
      }
      if (request.offline) {
        try {
          await clearOfflineEnglishDraft(owner, request.offline)
          result.cleared++
        } catch {
          result.failed++
        }
      }
      const { cleared, failed } = result
      onResetToast?.(failed
        ? `已清除 ${cleared} 份，${failed} 份未清除，请检查进度后重试`
        : `已清除${SUBJECT_LABEL[subject]}的 ${cleared} 份暂存`)
    } catch {
      onResetToast?.('清除失败，请重试')
    } finally {
      refreshSync()
      setResettingKey(null)
      setRequest(null)
    }
  }

  const items = cards.map(card => {
    const entries = offlineActions ? [] : pending?.[card.key] ?? []
    const waiting = entries.some(item => item.envelope.awaitingSettlement)
    const sync: TodayPlanSyncStatus = card.key === 'english' && offline ? 'unsynced' : !entries.length ? 'none'
      : entries.some(item => isPendingUnsynced(item.envelope)) ? 'unsynced' : 'synced'
    return { card, sync, waiting, showActions: allowReset && !card.loading && !waiting && sync !== 'none' }
  })
  const anyActions = items.some(item => item.showActions)
  // Match only the actual row after filtering plans. On desktop all subjects sit in one row.
  const footerDisplay = (index: number) => {
    if (!anyActions) return undefined
    const paired = items[index % 2 === 0 ? index + 1 : index - 1]?.showActions
    if (paired) return 'flex'
    // A fifth card occupies a separate row on small tablets.
    return index === 4 ? 'hidden lg:flex' : 'hidden md:flex'
  }

  return (
    <>
      <div className={className ?? 'grid grid-cols-2 gap-3 sm:grid-cols-4'}
        data-short-plan={compactHome && items.length <= 2 && !items.some(item => item.card.loading) ? '' : undefined}>
        {items.map(({ card, sync, waiting, showActions }, index) => {
          const illustration = subjectIllustrations?.[card.key]
          const resumeHref = card.resumeHref === undefined ? card.href : card.resumeHref
          if (compactHome) {
            return <HomePlanCard key={card.key} card={card} illustration={illustration} sync={sync}
              details={homeDetails?.[card.key]}
              waiting={waiting} resumeHref={resumeHref} footerDisplay={footerDisplay(index)}
              onClear={showActions ? button => openResetConfirm(card.key, button) : undefined} />
          }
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
                {waiting ? <span className="text-xs font-bold text-amber-900">成绩待确认</span>
                  : <SyncStatusChip status={sync} />}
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
                      <span className="text-[16px] font-semibold opacity-60">/{card.total}{card.unit}</span>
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
                onClick={(e) => openResetConfirm(card.key, e.currentTarget)}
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
        {renderTrailingCard?.(footerDisplay(items.length))}
      </div>

      {request && request.owner === userId && request.day === day && (
        <AppDialog open presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
          returnFocusRef={trigger} closeDisabled={!!resettingKey}
          onOpenChange={open => { if (!open && !resettingKey) setRequest(null) }}
          title={`清除${SUBJECT_LABEL[request.subject]}的 ${request.entries.length + Number(!!request.offline)} 份暂存？`}
          description="会清除下列练习的本机暂存和云端备份。已提交的成绩、已完成的任务和其他科目都会保留。">
          <ul className="divide-y divide-stone-200 text-sm">
            {request.offline && <li className="flex flex-wrap justify-between gap-2 py-3">
              <strong>英语离线练习 · 已答 {request.offline.count} 题</strong>
              <strong className="text-rose-800">未备份，清除后无法恢复</strong>
            </li>}
            {request.entries.map(({ kind, scopeKey, envelope }) => (
              <li key={kind + ':' + scopeKey} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <strong>{pendingNames[kind]}</strong>
                  <time dateTime={envelope.savedAt} className="text-text-secondary ml-2 text-xs">
                    {new Date(envelope.savedAt).toLocaleString('zh-CN', {
                      timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric',
                      hour: '2-digit', minute: '2-digit', hour12: false,
                    })}
                  </time>
                </div>
                {isPendingUnsynced(envelope)
                  ? <strong className="text-rose-800">未备份，清除后无法恢复</strong>
                  : <span className="text-emerald-800">已备份</span>}
              </li>
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button type="button" disabled={!!resettingKey} color="gray" variant="soft"
              size="3" onClick={() => setRequest(null)}>保留暂存</Button>
            <Button type="button" disabled={!!resettingKey} color="ruby" size="3" onClick={() => void confirmReset()}>
              {resettingKey ? '清除中…' : '确认清除'}
            </Button>
          </div>
        </AppDialog>
      )}
    </>
  )
}
