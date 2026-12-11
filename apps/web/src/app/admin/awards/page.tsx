'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isAdminUser, useAuth, voucherSolidClass } from '@rosie/core'
import { StarAdjustmentPanel, useCalcWallet } from '@rosie/rewards'
import { useStarEarning } from '@rosie/rewards'
import { useCalcVouchers } from '@rosie/rewards'
import { useVoucherCatalog } from '@rosie/rewards'
import { supabase } from '@rosie/core'
import { todayStr } from '@rosie/core'
import { ColoredStar } from '@rosie/rewards'
import {
  STAR_COLOR_HEX,
  STAR_UNIT_PRICE_LABEL,
  formatYuan,
  starBalanceValueYuan,
  type StarColor,
} from '@rosie/rewards'
import type { VoucherCategory, VoucherTemplate } from '@rosie/core'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import VoucherTemplateModal from '@/components/admin/VoucherTemplateModal'
import { SettingsArtwork } from '@/components/settings/SettingsArtwork'

const COLOR_TO_SOURCE: Record<StarColor, 'calc' | 'english' | 'math'> = {
  yellow: 'calc',
  red: 'english',
  blue: 'math',
}
const COLORS: StarColor[] = ['yellow', 'red', 'blue']

interface TodayStarRow {
  id: string
  source: 'english' | 'math' | 'calc'
  coins_earned: number
  created_at: string
}

interface TodayVoucherRow {
  id: string
  category: VoucherCategory
  free: boolean | null
  redeemed_at: string
}

/** Unified today-log entry (star ops + voucher ops) sorted by timestamp. */
type TodayLogEntry =
  | { kind: 'voucher'; id: string; time: string; category: VoucherCategory; free: boolean | null }
  | { kind: 'star'; id: string; time: string; color: StarColor; amount: number }

type ParentAction =
  | { kind: 'addStars'; color: StarColor; amount: number }
  | { kind: 'grantVoucher'; template: VoucherTemplate }

const LOG_PAGE_SIZE = 10

export default function AwardsAdminPage() {
  const pathname = usePathname()
  const isTemplateAdmin = pathname === '/admin/voucher-templates'
  const { user } = useAuth()
  const isAdmin = isAdminUser(user)
  const wallet = useCalcWallet(user)
  const { earnStars } = useStarEarning(user)
  const { grantFree } = useCalcVouchers(user)
  const catalog = useVoucherCatalog(user)

  const [busy, setBusy] = useState<string | null>(null)
  const [todayStars, setTodayStars] = useState<TodayStarRow[]>([])
  const [todayVouchers, setTodayVouchers] = useState<TodayVoucherRow[]>([])
  const [flash, setFlash] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [logPage, setLogPage] = useState(1)
  /** Modal mode: null = closed, 'new' = create, VoucherTemplate = edit that one */
  const [modalMode, setModalMode] = useState<null | 'new' | VoucherTemplate>(null)
  const [parentAction, setParentAction] = useState<ParentAction | null>(null)
  const [parentPin, setParentPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)

  const loadToday = useCallback(async () => {
    if (!user) return
    const today = todayStr()
    const [{ data: starRows }, { data: vRows }] = await Promise.all([
      supabase
        .from('star_sessions')
        .select('id, source, coins_earned, created_at')
        .eq('user_id', user.id)
        .eq('date', today)
        .order('created_at', { ascending: false }),
      supabase
        .from('calc_vouchers')
        .select('id, category, free, redeemed_at')
        .eq('user_id', user.id)
        .gte('redeemed_at', `${today}T00:00:00`)
        .order('redeemed_at', { ascending: false }),
    ])
    setTodayStars((starRows ?? []) as TodayStarRow[])
    setTodayVouchers((vRows ?? []) as TodayVoucherRow[])
  }, [user])

  useEffect(() => {
    void loadToday()
  }, [loadToday])

  const triggerFlash = (msg: string) => {
    setFlash(msg)
    window.setTimeout(() => setFlash(null), 1500)
  }

  const getBalance = useCallback(
    (color: StarColor) =>
      color === 'yellow'
        ? wallet.yellowBalance
        : color === 'red'
          ? wallet.redBalance
          : wallet.blueBalance,
    [wallet.yellowBalance, wallet.redBalance, wallet.blueBalance],
  )

  const handleAdjustStars = useCallback(
    async (color: StarColor, amount: number, mode: 'add' | 'spend') => {
      if (busy || amount <= 0) return
      const hex = STAR_COLOR_HEX[color]
      if (mode === 'spend' && amount > getBalance(color)) {
        triggerFlash(`余额不足，当前 ${getBalance(color)} 颗${hex.shapeLabel}`)
        return
      }
      const key = `star:${mode}:${color}:${amount}`
      if (mode === 'add' && !isAdmin) {
        setParentAction({ kind: 'addStars', color, amount })
        setParentPin('')
        setPinError(null)
        return
      }
      setBusy(key)
      try {
        if (mode === 'add') {
          const ok = await earnStars(COLOR_TO_SOURCE[color], amount)
          if (!ok) {
            triggerFlash('添加失败，请重试')
            return
          }
        } else {
          const { error } = await supabase.from('star_sessions').insert({
            user_id: user!.id,
            date: todayStr(),
            source: COLOR_TO_SOURCE[color],
            coins_earned: -amount,
          })
          if (error) {
            console.error('[star_sessions] spend failed', { color, amount, error })
            triggerFlash('消费失败，请重试')
            return
          }
        }
        await wallet.refresh()
        await loadToday()
        triggerFlash(
          mode === 'add'
            ? `已添加 ${amount} 颗${hex.shapeLabel}`
            : `已消费 ${amount} 颗${hex.shapeLabel}`,
        )
      } finally {
        setBusy(null)
      }
    },
    [isAdmin, busy, earnStars, wallet, loadToday, getBalance, user],
  )

  const handleGrantVoucher = useCallback(
    async (template: VoucherTemplate) => {
      if (busy) return
      if (!isAdmin) {
        setParentAction({ kind: 'grantVoucher', template })
        setParentPin('')
        setPinError(null)
        return
      }
      const key = `voucher:${template.category}`
      setBusy(key)
      try {
        const v = await grantFree(template)
        if (v) {
          await wallet.refresh()
          await loadToday()
          triggerFlash(`已赠送【${template.label}】`)
        } else {
          triggerFlash('赠送失败，请重试')
        }
      } finally {
        setBusy(null)
      }
    },
    [busy, grantFree, wallet, loadToday, isAdmin],
  )

  const submitParentAction = useCallback(async () => {
    if (!parentAction || parentPin.length !== 6 || busy) return
    setBusy('parent-action')
    setPinError(null)
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) {
        setPinError('登录已失效，请重新登录')
        return
      }
      const payload =
        parentAction.kind === 'addStars'
          ? {
              action: 'add_stars',
              pin: parentPin,
              source: COLOR_TO_SOURCE[parentAction.color],
              amount: parentAction.amount,
            }
          : { action: 'grant_voucher', pin: parentPin, category: parentAction.template.category }
      const response = await fetch('/api/rewards/parent-action', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setPinError(
          result.error === 'invalid_parent_pin' ? '家长 PIN 不正确' : '操作失败，请稍后重试',
        )
        return
      }
      const message =
        parentAction.kind === 'addStars'
          ? `已添加 ${parentAction.amount} 颗${STAR_COLOR_HEX[parentAction.color].shapeLabel}`
          : `已赠送【${parentAction.template.label}】`
      setParentAction(null)
      setParentPin('')
      await wallet.refresh()
      await loadToday()
      triggerFlash(message)
    } finally {
      setBusy(null)
    }
  }, [parentAction, parentPin, busy, wallet, loadToday])

  const handleSaveTemplate = useCallback(
    async (draft: Parameters<typeof catalog.create>[0]) => {
      if (modalMode === 'new') {
        const created = await catalog.create(draft)
        if (created) {
          triggerFlash(`已创建【${created.label}】`)
          setModalMode(null)
        } else {
          triggerFlash('创建失败')
        }
      } else if (modalMode && typeof modalMode === 'object') {
        const ok = await catalog.update(modalMode.category, draft)
        if (ok) {
          triggerFlash(`已保存【${draft.label}】`)
          setModalMode(null)
        } else {
          triggerFlash('保存失败')
        }
      }
    },
    [catalog, modalMode],
  )

  const handleToggleArchive = useCallback(
    async (template: VoucherTemplate) => {
      const action = template.archived ? '恢复' : '下架'
      if (!window.confirm(`确定${action}【${template.label}】？`)) return
      const ok = template.archived
        ? await catalog.restore(template.category)
        : await catalog.archive(template.category)
      if (ok) triggerFlash(`已${action}【${template.label}】`)
    },
    [catalog],
  )

  /** Admin-only manual trigger for the nightly star_sessions compaction job. */
  const handleCompactStars = useCallback(async () => {
    if (busy) return
    if (!window.confirm('合并 7 天前的星星记录（按日汇总，总额不变）？')) return
    setBusy('compact')
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (!token) {
        triggerFlash('请先登录')
        return
      }
      const res = await fetch('/api/stars/compact', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      })
      const payload = (await res.json().catch(() => ({}))) as { deleted?: number }
      if (res.ok) {
        triggerFlash(`已合并 ${payload.deleted ?? 0} 条历史记录`)
      } else {
        triggerFlash('合并失败，请重试')
      }
    } catch {
      triggerFlash('合并失败，请重试')
    } finally {
      setBusy(null)
    }
  }, [busy])

  const activeTemplates = useMemo(
    () => catalog.visible.slice().sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.visible],
  )
  const archivedTemplates = useMemo(
    () => catalog.archived.slice().sort((a, b) => a.sortOrder - b.sortOrder),
    [catalog.archived],
  )

  /** Today's net totals per color — spends (negative rows) are included. */
  const todayTotals = useMemo(() => {
    const totals: Record<StarColor, number> = { yellow: 0, red: 0, blue: 0 }
    for (const s of todayStars) {
      const color: StarColor =
        s.source === 'calc' ? 'yellow' : s.source === 'english' ? 'red' : 'blue'
      totals[color] += s.coins_earned
    }
    return totals
  }, [todayStars])

  /** Star ops + voucher ops interleaved by timestamp (newest first) for paging. */
  const todayLog = useMemo<TodayLogEntry[]>(() => {
    const entries: TodayLogEntry[] = [
      ...todayVouchers.map((v) => ({
        kind: 'voucher' as const,
        id: v.id,
        time: v.redeemed_at,
        category: v.category,
        free: v.free,
      })),
      ...todayStars.map((s) => ({
        kind: 'star' as const,
        id: s.id,
        time: s.created_at,
        color: (s.source === 'calc'
          ? 'yellow'
          : s.source === 'english'
            ? 'red'
            : 'blue') as StarColor,
        amount: s.coins_earned,
      })),
    ]
    entries.sort((a, b) => b.time.localeCompare(a.time))
    return entries
  }, [todayStars, todayVouchers])

  const rawMaxLogPage = Math.max(1, Math.ceil(todayLog.length / LOG_PAGE_SIZE))
  const currentPage = Math.min(logPage, rawMaxLogPage)
  const pagedLog = todayLog.slice((currentPage - 1) * LOG_PAGE_SIZE, currentPage * LOG_PAGE_SIZE)

  const balancesByColor = useMemo(
    (): Record<StarColor, number> => ({
      yellow: wallet.yellowBalance,
      red: wallet.redBalance,
      blue: wallet.blueBalance,
    }),
    [wallet.yellowBalance, wallet.redBalance, wallet.blueBalance],
  )

  const valueByColor = useMemo(
    (): Record<StarColor, number> => ({
      yellow: starBalanceValueYuan('yellow', balancesByColor.yellow),
      red: starBalanceValueYuan('red', balancesByColor.red),
      blue: starBalanceValueYuan('blue', balancesByColor.blue),
    }),
    [balancesByColor],
  )

  const totalValueYuan = useMemo(
    () => valueByColor.yellow + valueByColor.red + valueByColor.blue,
    [valueByColor],
  )

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        请先登录
      </div>
    )
  }

  return (
    <PageShell
      tone={isTemplateAdmin ? 'rose' : 'paper'}
      width="default"
      backHref={isTemplateAdmin ? '/admin' : '/setting'}
      backLabel={isTemplateAdmin ? '返回管理后台' : '返回个人配置'}
      icon={isTemplateAdmin ? '🛠' : <SettingsArtwork name="awards" />}
      title={isTemplateAdmin ? '管理 · 奖券模板' : '星星与奖券'}
      headerFeedback={!isTemplateAdmin && flash && (
        <Badge color="green" variant="soft" radius="full" size="2" role="status">
          {flash}
        </Badge>
      )}
      actions={
        isTemplateAdmin && flash ? (
          <Badge color="green" variant="soft" radius="full" size="2">✓ {flash}</Badge>
        ) : isAdmin && !isTemplateAdmin ? (
          <Button
            type="button"
            size="1"
            variant="soft"
            color="gray"
            radius="full"
            disabled={!!busy}
            loading={busy === 'compact'}
            onClick={() => void handleCompactStars()}
            title="把 7 天前的逐题星星记录按日合并，总额不变"
          >
            压缩历史记录
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {!isTemplateAdmin && (
          <>
            {/* Current balances + face value */}
            <StickerCard as="section" tone="warning" size="md" elevation="sm" aria-label="当前星星余额">
              <div className="mb-3 flex items-end justify-between gap-3">
                <div className="text-text-primary text-base font-black">
                  当前余额
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-slate-500">合计面值</div>
                  <div className="font-fredoka text-[28px] leading-none font-black text-amber-900 tabular-nums">
                    {formatYuan(totalValueYuan)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
                {COLORS.map((c) => {
                  const hex = STAR_COLOR_HEX[c]
                  const balance = balancesByColor[c]
                  const earned =
                    c === 'yellow'
                      ? wallet.yellowEarnedTotal
                      : c === 'red'
                        ? wallet.redEarned
                        : wallet.blueEarned
                  const spent =
                    c === 'yellow'
                      ? wallet.yellowSpent
                      : c === 'red'
                        ? wallet.redSpent
                        : wallet.blueSpent
                  const faceValue = valueByColor[c]
                  return (
                    <div
                      key={c}
                      className="min-w-0 rounded-2xl px-1 py-2 text-center sm:p-3"
                      style={{
                        background: `${hex.bg}`,
                        border: `1.5px solid ${hex.border}`,
                      }}
                    >
                      <div className="flex justify-center">
                        <ColoredStar color={c} size={26} withBadge glow={8} />
                      </div>
                      <div
                        className="font-fredoka mt-1 text-[26px] leading-none font-black tabular-nums"
                        style={{ color: hex.outline }}
                      >
                        {balance}
                      </div>
                      <div
                        className="mx-auto mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums"
                        style={{
                          background: `${hex.primary}18`,
                          color: hex.outline,
                          border: `1px solid ${hex.border}`,
                        }}
                      >
                        {STAR_UNIT_PRICE_LABEL[c]}
                      </div>
                      <div
                        className="font-fredoka mt-1.5 text-[15px] font-black tabular-nums"
                        style={{ color: hex.outline }}
                      >
                        {formatYuan(faceValue)}
                      </div>
                      <div className="mt-1 text-[10px] font-bold text-slate-500">
                        赚 {earned} · 花 {spent}
                      </div>
                    </div>
                  )
                })}
              </div>
              <div
                className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl px-3 py-2 text-[11px] font-bold text-slate-600"
                style={{
                  background: 'rgba(255,255,255,0.55)',
                  border: '1px solid rgba(245,158,11,0.18)',
                }}
              >
                {COLORS.map((c, i) => {
                  const hex = STAR_COLOR_HEX[c]
                  return (
                    <span key={c} className="inline-flex items-center gap-1 tabular-nums">
                      {i > 0 && <span className="text-slate-300">+</span>}
                      <ColoredStar color={c} size={11} glow={0} />
                      <span style={{ color: hex.outline }}>
                        {balancesByColor[c]}×{STAR_UNIT_PRICE_LABEL[c]}
                      </span>
                      <span className="text-slate-400">= {formatYuan(valueByColor[c])}</span>
                    </span>
                  )
                })}
              </div>
            </StickerCard>

            <StarAdjustmentPanel
              balances={balancesByColor}
              disabled={!!busy}
              helperText="消费无需验证；添加需要管理员权限或家长 PIN"
              onAdjust={handleAdjustStars}
            />

            {/* Grant vouchers */}
            <section>
              <div className="mb-3 flex items-baseline gap-2">
                <h2 className="text-[15px] font-extrabold text-slate-800">赠送兑换券</h2>
                <span className="text-[11px] text-slate-500">
                  点击即赠，不扣星星（标记为 free）
                </span>
              </div>
              {activeTemplates.length === 0 ? (
                <div className="rounded-xl bg-white py-6 text-center text-[12px] text-slate-400">
                  还没有可用模版，去下方“兑换券模版”创建一个
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {activeTemplates.map((t) => {
                    const isBusy = busy === `voucher:${t.category}`
                    return (
                      // native-ok: 兑换券卡片是多行多块内容的容器按钮（emoji / 名称 / 价格），Radix Button 会居中挤压
                      <button
                        key={t.category}
                        type="button"
                        disabled={!!busy}
                        onClick={() => handleGrantVoucher(t)}
                        className="group shadow-sticker-sm hover:shadow-sticker flex cursor-pointer flex-col items-start rounded-2xl bg-white p-3 text-left transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
                        style={{ border: '1.5px solid rgba(15,23,42,0.08)' }}
                      >
                        <div className="mb-1 flex w-full items-center justify-between">
                          <span className="text-[24px] leading-none">{t.emoji}</span>
                          {isBusy && (
                            <span className="animate-pulse text-[10px] font-extrabold text-amber-700">
                              …
                            </span>
                          )}
                        </div>
                        <div className="text-[13px] font-extrabold text-slate-800">{t.label}</div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(['yellow', 'red', 'blue'] as const).map((c) => {
                            const v =
                              c === 'yellow'
                                ? t.priceYellow
                                : c === 'red'
                                  ? t.priceRed
                                  : t.priceBlue
                            if (v <= 0) return null
                            const hex = STAR_COLOR_HEX[c]
                            return (
                              <span
                                key={c}
                                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-black tabular-nums line-through opacity-60"
                                style={{ background: `${hex.primary}22`, color: hex.outline }}
                              >
                                <ColoredStar color={c} size={9} glow={0} />
                                {v}
                              </span>
                            )
                          })}
                          <span
                            className="inline-flex items-center rounded px-1 py-0.5 text-[10px] font-black"
                            style={{ background: 'rgba(16,185,129,0.12)', color: '#065f46' }}
                          >
                            赠送
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* Voucher template CRUD */}
        {isTemplateAdmin && (
          <section>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[15px] font-extrabold text-slate-800">兑换券模版</h2>
                <span className="text-[11px] text-slate-500">
                  共 {activeTemplates.length} 启用 · {archivedTemplates.length} 已下架
                </span>
              </div>
              <Button
                type="button"
                onClick={() => setModalMode('new')}
                color="amber"
                variant="solid"
                size="1"
              >
                + 新增模版
              </Button>
            </div>
            <div className="space-y-1.5">
              {activeTemplates.map((t) => (
                <TemplateRow
                  key={t.category}
                  template={t}
                  onEdit={() => setModalMode(t)}
                  onToggleArchive={() => handleToggleArchive(t)}
                />
              ))}
            </div>

            {archivedTemplates.length > 0 && (
              <div className="mt-3">
                <Button
                  type="button"
                  onClick={() => setShowArchived((v) => !v)}
                  variant="ghost"
                  color="gray"
                  size="1"
                >
                  {showArchived ? '▾' : '▸'} 已下架 ({archivedTemplates.length})
                </Button>
                {showArchived && (
                  <div className="mt-2 space-y-1.5">
                    {archivedTemplates.map((t) => (
                      <TemplateRow
                        key={t.category}
                        template={t}
                        onEdit={() => setModalMode(t)}
                        onToggleArchive={() => handleToggleArchive(t)}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Today's log */}
        {!isTemplateAdmin && (
          <section>
            <div className="mb-3 flex items-baseline gap-2">
              <h2 className="text-[15px] font-extrabold text-slate-800">今日操作日志</h2>
              <span className="text-[11px] text-slate-500">{todayLog.length} 条</span>
            </div>
            {todayLog.length === 0 ? (
              <div className="rounded-xl bg-white py-6 text-center text-[12px] text-slate-400">
                今天还没有操作
              </div>
            ) : (
              <>
                {/* Today's net totals per color (spends included) */}
                <div
                  className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl px-3 py-2"
                  style={{
                    background: 'rgba(255,255,255,0.55)',
                    border: '1px solid rgba(245,158,11,0.18)',
                  }}
                >
                  <span className="text-[11px] font-extrabold text-slate-500">今日合计</span>
                  {COLORS.map((c) => {
                    const hex = STAR_COLOR_HEX[c]
                    const total = todayTotals[c]
                    return (
                      <span
                        key={c}
                        className="inline-flex items-center gap-1 text-[12px] font-black tabular-nums"
                        style={{ color: hex.outline }}
                      >
                        <ColoredStar color={c} size={13} glow={4} />
                        {total >= 0 ? '+' : ''}
                        {total} {hex.shapeLabel}
                      </span>
                    )
                  })}
                </div>
                <div className="space-y-1">
                  {pagedLog.map((entry) => {
                    if (entry.kind === 'voucher') {
                      const t = catalog.getById(entry.category)
                      return (
                        <div
                          key={`v-${entry.id}`}
                          className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[12px]"
                        >
                          <span className="text-[16px]">{t?.emoji ?? '🎫'}</span>
                          <span className="font-extrabold text-slate-700">
                            {t?.label ?? entry.category}
                          </span>
                          {entry.free && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-black"
                              style={{ background: 'rgba(16,185,129,0.12)', color: '#065f46' }}
                            >
                              FREE
                            </span>
                          )}
                          <span className="ml-auto font-mono text-[11px] text-slate-400 tabular-nums">
                            {new Date(entry.time).toLocaleTimeString('zh-CN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      )
                    }
                    const hex = STAR_COLOR_HEX[entry.color]
                    return (
                      <div
                        key={`s-${entry.id}`}
                        className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-[12px]"
                      >
                        <ColoredStar color={entry.color} size={14} glow={4} />
                        <span className="font-extrabold" style={{ color: hex.outline }}>
                          {entry.amount >= 0 ? '+' : ''}
                          {entry.amount} {hex.cnLabel}
                          {hex.shapeLabel}
                        </span>
                        <span className="ml-auto font-mono text-[11px] text-slate-400 tabular-nums">
                          {new Date(entry.time).toLocaleTimeString('zh-CN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    )
                  })}
                </div>
                {rawMaxLogPage > 1 && (
                  <div className="mt-2 flex items-center justify-center gap-3">
                    <Button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setLogPage(currentPage - 1)}
                      variant="soft"
                      color="amber"
                      size="1"
                    >
                      ← 上一页
                    </Button>
                    <span className="text-[12px] font-bold text-slate-500 tabular-nums">
                      第 {currentPage} / {rawMaxLogPage} 页
                    </span>
                    <Button
                      type="button"
                      disabled={currentPage >= rawMaxLogPage}
                      onClick={() => setLogPage(currentPage + 1)}
                      variant="soft"
                      color="amber"
                      size="1"
                    >
                      下一页 →
                    </Button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>

      {isTemplateAdmin && modalMode !== null && (
        <VoucherTemplateModal
          initial={modalMode === 'new' ? undefined : modalMode}
          onCancel={() => setModalMode(null)}
          onSubmit={handleSaveTemplate}
        />
      )}
      {parentAction && (
        <AppDialog
          open
          title="需要家长确认"
          description={
            parentAction.kind === 'addStars'
              ? `添加 ${parentAction.amount} 颗${STAR_COLOR_HEX[parentAction.color].shapeLabel}`
              : `免费赠送【${parentAction.template.label}】`
          }
          closeDisabled={busy === 'parent-action'}
          onOpenChange={(open) => {
            if (!open) setParentAction(null)
          }}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void submitParentAction()
            }}
          >
            <label className="mt-2 grid gap-1.5 text-sm font-semibold text-slate-700">
              家长 PIN
              <TextField.Root
                autoFocus
                type="password"
                inputMode="numeric"
                autoComplete="off"
                pattern="[0-9]{6}"
                maxLength={6}
                value={parentPin}
                onChange={(event) => {
                  setParentPin(event.target.value.replace(/\D/g, '').slice(0, 6))
                  setPinError(null)
                }}
                aria-describedby={pinError ? 'parent-pin-error' : undefined}
                size="3"
              />
            </label>
            {pinError && (
              <p id="parent-pin-error" className="mt-2 text-sm font-semibold text-red-600">
                {pinError}
              </p>
            )}
            <div className="mt-6 flex gap-2">
              <Button
                type="button"
                disabled={busy === 'parent-action'}
                onClick={() => setParentAction(null)}
                variant="outline"
                color="gray"
                size="3"
                className="flex-1"
              >
                取消
              </Button>
              <Button
                type="submit"
                disabled={parentPin.length !== 6 || busy === 'parent-action'}
                variant="solid"
                color="amber"
                size="3"
                className="flex-1"
              >
                {busy === 'parent-action' ? '验证中…' : '确认操作'}
              </Button>
            </div>
          </form>
        </AppDialog>
      )}
    </PageShell>
  )
}

interface TemplateRowProps {
  template: VoucherTemplate
  onEdit: () => void
  onToggleArchive: () => void
}

function TemplateRow({ template: t, onEdit, onToggleArchive }: TemplateRowProps) {
  return (
    <div
      className="relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2"
      style={{
        background: 'rgba(255,255,255,0.85)',
        border: t.archived ? '1.5px dashed rgba(15,23,42,0.18)' : '1.5px solid rgba(15,23,42,0.08)',
        opacity: t.archived ? 0.6 : 1,
      }}
    >
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg text-[20px]">
        <div
          className={`absolute inset-0 ${voucherSolidClass(t.gradient)} opacity-25`}
          aria-hidden
        />
        <span className="relative">{t.emoji}</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-extrabold text-slate-800">{t.label}</div>
        <div className="mt-0.5 flex flex-wrap gap-1">
          {(['yellow', 'red', 'blue'] as const).map((c) => {
            const v = c === 'yellow' ? t.priceYellow : c === 'red' ? t.priceRed : t.priceBlue
            if (v <= 0) return null
            const hex = STAR_COLOR_HEX[c]
            return (
              <span
                key={c}
                className="inline-flex items-center gap-0.5 rounded px-1 py-0 text-[10px] font-black tabular-nums"
                style={{ background: `${hex.primary}1f`, color: hex.outline }}
              >
                <ColoredStar color={c} size={9} glow={0} />
                {v}
              </span>
            )
          })}
          <span className="font-mono text-[9px] text-slate-400 tabular-nums">{t.category}</span>
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button type="button" onClick={onEdit} variant="ghost" color="gray" size="1">
          编辑
        </Button>
        <Button
          type="button"
          onClick={onToggleArchive}
          variant="soft"
          color={t.archived ? 'green' : 'red'}
          size="1"
        >
          {t.archived ? '恢复' : '下架'}
        </Button>
      </div>
    </div>
  )
}
