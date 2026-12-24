'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { isAdminUser, supabase, useAuth, useTodayStr, voucherSolidClass, type VoucherTemplate } from '@rosie/core'
import { businessDayRange } from '@rosie/core/calendar'
import {
  ColoredStar, COLOR_TO_SOURCE, EMPTY_ELEMENTS, loadElementActivity, requestParentReward,
  StarAdjustmentPanel, useRosieWallet, STAR_COLOR_HEX, STAR_COLORS as COLORS, useCalcWallet, useVoucherCatalog,
  voucherPrices, type ElementActivity, type StarColor,
} from '@rosie/rewards'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import VoucherTemplateModal from '@/components/admin/VoucherTemplateModal'
import { SettingsArtwork } from '@/components/settings/SettingsArtwork'

const ACTIVITY_LABEL = {
  practice: '学习获得', grant: '家长添加', gift: '元素礼包', legacy: '历史记录',
  spend: '手工消费', feed: '培养灵宠', exchange: '兑换 ROSIE 币', voucher: '兑换', free: '赠送',
}

type ParentAction =
  | { kind: 'addStars'; color: StarColor; amount: number }
  | { kind: 'grantVoucher'; template: VoucherTemplate }

const LOG_PAGE_SIZE = 10

function RosieBalance() {
  const { data, error, refresh } = useRosieWallet()
  return <StickerCard tone="warning" size="sm" className="flex flex-wrap items-center gap-3">
    <strong className="mr-auto">🪙 ROSIE 币　{error || !data ? '—' : data.balance}</strong>
    {error ? <Button onClick={() => void refresh()}>同步余额</Button> : null}
    <Button asChild variant="soft"><Link href="/spirit-pets/shop">灵宠小铺</Link></Button>
    <Button asChild variant="soft"><Link href="/setting/spirit-pets">消费设置与明细</Link></Button>
  </StickerCard>
}

export default function AwardsAdminPage() {
  const pathname = usePathname()
  const isTemplateAdmin = pathname === '/admin/voucher-templates'
  const { user } = useAuth()
  const isAdmin = isAdminUser(user)
  const wallet = useCalcWallet(user)
  const catalog = useVoucherCatalog(user)

  const [busy, setBusy] = useState<string | null>(null)
  const today = useTodayStr()
  const [todayLog, setTodayLog] = useState<ElementActivity[]>([])
  const [logFailed, setLogFailed] = useState(false)
  const logRead = useRef(0)
  const pendingGrant = useRef(new Map<string, string>())
  const [flash, setFlash] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [logPage, setLogPage] = useState(1)
  /** Modal mode: null = closed, 'new' = create, VoucherTemplate = edit that one */
  const [modalMode, setModalMode] = useState<null | 'new' | VoucherTemplate>(null)
  const [parentAction, setParentAction] = useState<ParentAction | null>(null)
  const [parentPin, setParentPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)

  const loadToday = useCallback(async () => {
    if (!user || isTemplateAdmin) return
    const request = ++logRead.current
    try {
      const entries = await loadElementActivity(user.id, businessDayRange(today))
      if (logRead.current === request) {
        setTodayLog(entries)
        setLogFailed(false)
      }
    } catch {
      if (logRead.current === request) setLogFailed(true)
    }
  }, [user, today, isTemplateAdmin])

  useEffect(() => {
    setTodayLog([])
    setLogPage(1)
    setParentAction(null)
    setParentPin('')
    void loadToday()
    return () => { logRead.current += 1 }
  }, [loadToday])

  const triggerFlash = (msg: string) => {
    setFlash(msg)
    window.setTimeout(() => setFlash(null), 1500)
  }

  async function grant(action: ParentAction, pin?: string) {
    if (!user || busy) return
    if (!isAdmin && !pin) {
      setParentAction(action)
      setParentPin('')
      setPinError(null)
      return
    }
    const payload = action.kind === 'addStars'
      ? { action: 'add_stars' as const, source: COLOR_TO_SOURCE[action.color], amount: action.amount }
      : { action: 'grant_voucher' as const, category: action.template.category }
    const key = JSON.stringify([user.id, payload])
    const operation = pendingGrant.current.get(key) ?? crypto.randomUUID()
    pendingGrant.current.set(key, operation)
    setBusy(pin ? 'parent-action' : action.kind === 'grantVoucher' ? `voucher:${action.template.category}` : 'add')
    setPinError(null)
    try {
      await requestParentReward(user.id, payload, operation, pin)
      pendingGrant.current.delete(key)
      setParentAction(null)
      setParentPin('')
      triggerFlash(action.kind === 'addStars'
        ? `已添加 ${action.amount} ${STAR_COLOR_HEX[action.color].shapeLabel}`
        : `已赠送【${action.template.label}】`)
    } catch (error) {
      const message = error instanceof Error && error.message === '家长 PIN 不正确'
        ? error.message : '未能确认结果，请先核对记录'
      if (pin) setPinError(message)
      else triggerFlash(message)
    } finally {
      await Promise.all([wallet.refresh(), loadToday()])
      setBusy(null)
    }
  }

  async function handleAdjustStars(color: StarColor, amount: number, mode: 'add' | 'spend') {
    if (busy || amount <= 0 || wallet.error || wallet.isLoading) return
    if (mode === 'add') return grant({ kind: 'addStars', color, amount })
    setBusy('spend')
    try {
      const ok = await wallet.spendElements(color, amount)
      await loadToday()
      triggerFlash(ok ? `已消费 ${amount} ${STAR_COLOR_HEX[color].shapeLabel}` : '未能确认消费，请先核对余额。')
    } finally {
      setBusy(null)
    }
  }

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
    if (!window.confirm('合并 7 天前的元素记录（按日汇总，总额不变）？')) return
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

  const todayTotals = useMemo(() => {
    const totals = { ...EMPTY_ELEMENTS }
    for (const entry of todayLog) {
      for (const color of COLORS) totals[color] += entry.changes[color]
    }
    return totals
  }, [todayLog])

  const rawMaxLogPage = Math.max(1, Math.ceil(todayLog.length / LOG_PAGE_SIZE))
  const currentPage = Math.min(logPage, rawMaxLogPage)
  const pagedLog = todayLog.slice((currentPage - 1) * LOG_PAGE_SIZE, currentPage * LOG_PAGE_SIZE)

  const { balancesByColor } = wallet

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
      title={isTemplateAdmin ? '管理 · 奖券模板' : '学习元素与奖券'}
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
            title="把 7 天前的逐题元素记录按日合并，总额不变"
          >
            压缩历史记录
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {!isTemplateAdmin && (
          <>
            <RosieBalance />
            {wallet.error ? (
              <StickerCard tone="warning" role="alert" className="flex flex-wrap items-center justify-between gap-2">
                暂时无法核对元素余额，消费已暂停。
                <Button onClick={() => void wallet.refresh()}>重新读取</Button>
              </StickerCard>
            ) : (
              <StickerCard as="section" tone="paper" size="md" aria-label="当前元素余额">
                <h2 className="mb-3 text-base font-bold">当前余额</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {COLORS.map(color => (
                    <StickerCard key={color} size="sm" elevation="flat" className="grid justify-items-center gap-1">
                      <span className="flex items-center gap-1 text-sm font-bold">
                        <ColoredStar color={color} size={20} glow={0} />
                        {STAR_COLOR_HEX[color].shapeLabel}
                      </span>
                      <strong className="text-2xl tabular-nums" style={{ color: STAR_COLOR_HEX[color].outline }}>
                        {wallet.isLoading ? '…' : balancesByColor[color]}
                      </strong>
                      <span className="text-text-secondary text-xs tabular-nums">
                        入账 {wallet.earnedByColor[color]} · 支出 {wallet.spentByColor[color]}
                      </span>
                    </StickerCard>
                  ))}
                </div>
              </StickerCard>
            )}

            <StarAdjustmentPanel
              balances={balancesByColor}
              disabled={!!busy || !!wallet.error || wallet.isLoading}
              helperText="消费无需验证，添加需要管理员权限或家长 PIN"
              onAdjust={handleAdjustStars}
            />

            {/* Grant vouchers */}
            <section>
              <div className="mb-3 flex items-baseline gap-2">
                <h2 className="text-[15px] font-extrabold text-slate-800">赠送兑换券</h2>
                <span className="text-[11px] text-slate-500">
                  赠送不扣学习元素
                </span>
              </div>
              {activeTemplates.length === 0 ? (
                <div className="rounded-xl bg-white py-6 text-center text-[12px] text-slate-400">
                  还没有可用奖券，请管理员在奖券模板中创建。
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
                        onClick={() => void grant({ kind: 'grantVoucher', template: t })}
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
                          {COLORS.map((c) => {
                            const v = voucherPrices(t)[c]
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
            {logFailed ? (
              <div role="alert" className="flex items-center justify-between text-sm">
                今日明细读取失败
                <Button onClick={() => void loadToday()}>重新读取</Button>
              </div>
            ) : todayLog.length === 0 ? (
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
                  <span className="text-[11px] font-extrabold text-slate-500">今日净变化</span>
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
                  {pagedLog.map(entry => (
                    <div key={`${entry.kind}-${entry.id}`} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <span className="font-bold">{ACTIVITY_LABEL[entry.kind]}</span>
                      {entry.category && <span>{catalog.getById(entry.category)?.label ?? entry.category}</span>}
                      {COLORS.map(color => {
                        const amount = entry.changes[color]
                        if (!amount) return null
                        return (
                          <span key={color} className="inline-flex items-center gap-1 font-bold tabular-nums"
                            style={{ color: STAR_COLOR_HEX[color].outline }}>
                            <ColoredStar color={color} size={16} glow={0} />
                            {amount > 0 ? '+' : ''}{amount}
                          </span>
                        )
                      })}
                      <time dateTime={entry.time} className="text-text-secondary ml-auto text-xs tabular-nums">
                        {new Date(entry.time).toLocaleTimeString('zh-CN', {
                          hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai',
                        })}
                      </time>
                    </div>
                  ))}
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
          presentation="bottom-drawer"
          title="需要家长确认"
          description={
            parentAction.kind === 'addStars'
              ? `添加 ${parentAction.amount} ${STAR_COLOR_HEX[parentAction.color].shapeLabel}`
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
              if (parentPin.length === 6) void grant(parentAction, parentPin)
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
          {COLORS.map((c) => {
            const v = voucherPrices(t)[c]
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
