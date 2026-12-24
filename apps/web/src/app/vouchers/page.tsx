'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AppDialog, PageAccountRow, PageBreadcrumb, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { launchConfetti, useAuth, voucherSolidClass, type VoucherCategory, type VoucherTemplate } from '@rosie/core'
import { VoucherCard, playSfx } from '@rosie/calc'
import {
  ColoredStar, StarAdjustmentPanel, STAR_COLOR_HEX, STAR_COLORS, templateTotalPrice,
  useCalcWallet, useCalcVouchers, useVoucherCatalog, voucherPrices, type StarColor,
} from '@rosie/rewards'

const PRACTICE_LINKS: Record<StarColor, string> = {
  yellow: '/calc', red: '/english/words', blue: '/math', cloud: '/chinese',
}

export default function VouchersPage() {
  const { user } = useAuth()
  const wallet = useCalcWallet(user)
  const { vouchers, redeem, markUsed, refresh: refreshVouchers, isLoading, error: voucherError } = useCalcVouchers(user)
  const catalog = useVoucherCatalog(user)
  const [offer, setOffer] = useState<VoucherTemplate | null>(null)
  const [redeeming, setRedeeming] = useState<VoucherCategory | null>(null)
  const [spendNotice, setSpendNotice] = useState<string | null>(null)
  const [marking, setMarking] = useState<string | null>(null)
  const [markFailed, setMarkFailed] = useState(false)
  const walletReady = !wallet.isLoading && !wallet.error

  // Catalog shown in shop: active (non-archived) templates, sorted by total price
  const shopTemplates = useMemo(
    () => [...catalog.visible].sort((a, b) => templateTotalPrice(a) - templateTotalPrice(b)),
    [catalog.visible],
  )

  const { available, used } = useMemo(() => {
    const a: typeof vouchers = []
    const u: typeof vouchers = []
    for (const v of vouchers) {
      ;(v.usedAt ? u : a).push(v)
    }
    return { available: a, used: u }
  }, [vouchers])

  const { balancesByColor } = wallet
  const canAffordTemplate = (t: VoucherTemplate) => {
    const prices = voucherPrices(t)
    return walletReady && STAR_COLORS.every(color => balancesByColor[color] >= prices[color])
  }
  const affordableCount = shopTemplates.filter(canAffordTemplate).length

  const handleRedeem = async (t: VoucherTemplate) => {
    if (redeeming || !canAffordTemplate(t)) return
    setRedeeming(t.category)
    setSpendNotice(null)
    try {
      const v = await redeem(t)
      if (v) {
        await wallet.spendVoucher(t.category)
        playSfx('redeem', true)
        launchConfetti(40)
      } else {
        setSpendNotice('未能确认兑换结果，请核对最新的余额、奖券和标价。')
        await Promise.allSettled([wallet.refresh(), catalog.refresh()])
      }
    } finally {
      setRedeeming(null)
      setOffer(null)
    }
  }

  const handleSpendStars = async (color: StarColor, amount: number) => {
    if (!user || !walletReady || amount <= 0) return
    setSpendNotice(null)
    const ok = await wallet.spendElements(color, amount)
    setSpendNotice(ok ? `已消费 ${amount} ${STAR_COLOR_HEX[color].shapeLabel}` : '暂时无法确认消费结果，请先核对余额。')
  }

  const handleMarkUsed = async (id: string) => {
    if (marking || !window.confirm('确定标记为已使用？')) return
    setMarking(id)
    setMarkFailed(false)
    try {
      setMarkFailed(!(await markUsed(id)))
    } finally {
      setMarking(null)
    }
  }

  return (
    <>
      {/* ── Ambient background ── */}
      <div
        className="fixed inset-0 -z-10"
        style={{
          background: 'rgba(251,191,36,0.10), #fff1f2',
        }}
      />

      {/* ── Header ── */}
      <header
        className="sticky top-0 z-30"
        style={{
          background: 'rgb(255,255,255)',
          borderBottom: '1px solid rgba(245,158,11,0.18)',
          boxShadow: '0 3px 0 rgba(251,191,36,.3)',
        }}
      >
        <PageAccountRow className="mx-auto h-14 max-w-[640px] px-3 sm:gap-3 sm:px-4">
          <PageBreadcrumb variant="inline" />

          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <div className="hidden shrink-0 items-center -space-x-1 sm:flex">
              <ColoredStar color="yellow" size={18} />
              <ColoredStar color="red" size={18} />
              <ColoredStar color="blue" size={18} />
              <ColoredStar color="cloud" size={18} />
            </div>
            <span
              className="truncate text-[17px] font-extrabold tracking-tight sm:ml-1 sm:text-[19px]"
              style={{ color: '#7c2d12' }}
            >
              我的奖券
            </span>
          </div>
        </PageAccountRow>
      </header>

      <main className="mx-auto max-w-[640px] space-y-5 px-3 pt-5 pb-16 sm:space-y-6 sm:px-4 sm:pt-6">
        {Boolean(wallet.error) ? (
          <div role="alert" className="flex items-center justify-between gap-3 text-sm font-bold">
            暂时无法核对元素余额，消费和兑换已暂停。
            <Button onClick={() => void wallet.refresh()}>重新读取</Button>
          </div>
        ) : (
          <>
        <StickerCard as="section" tone="paper" size="md">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">我的学习元素</h2>
            <Button asChild color="teal" variant="soft" size="2">
              <Link href="/spirit-pets" prefetch={false}>去喂灵宠</Link>
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STAR_COLORS.map(color => {
              const theme = STAR_COLOR_HEX[color]
              return (
                <StickerCard key={color} asChild interactive size="sm" elevation="sm">
                  <Link href={PRACTICE_LINKS[color]} className="grid justify-items-center gap-1 no-underline">
                    <div className="flex items-center gap-1 text-sm font-bold">
                      <ColoredStar color={color} size={22} glow={0} />
                      {theme.shapeLabel}
                    </div>
                    <strong className="text-2xl tabular-nums" style={{ color: theme.outline }}>
                      {walletReady ? balancesByColor[color] : '…'}
                    </strong>
                    <span className="text-text-secondary text-xs">去练{theme.cnLabel} →</span>
                  </Link>
                </StickerCard>
              )
            })}
          </div>
          <p className="text-text-secondary mt-3 text-center text-sm">
            {affordableCount ? `可以兑换 ${affordableCount} 种奖券` : '练习获得元素，再来换奖券吧！'}
          </p>
        </StickerCard>

        <StarAdjustmentPanel
          balances={balancesByColor}
          disabled={!walletReady}
          showAdd={false}
          title="消费学习元素"
          helperText="手工扣除当前账户的元素余额"
          onAdjust={(color, amount) => handleSpendStars(color, amount)}
        />
        {spendNotice && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-amber-800"
          >
            {spendNotice}
          </div>
        )}

        {/* ── Redeem shop ── */}
        <section>
          <div className="mb-3 flex items-center gap-2">
            <span className="text-[13px] font-extrabold tracking-wide" style={{ color: '#334155' }}>
              兑换商店
            </span>
            {affordableCount > 0 && (
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                style={{
                  background: 'rgba(5,150,105,0.16)',
                  color: '#047857',
                  border: '1px solid rgba(5,150,105,0.30)',
                }}
              >
                {affordableCount} 可兑换
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
            {shopTemplates.map((t) => {
              const meta = { emoji: t.emoji, label: t.label, gradient: t.gradient }
              const prices = voucherPrices(t)
              const canAfford = canAffordTemplate(t)
              const isRedeeming = redeeming === t.category
              const priceList = STAR_COLORS.map(color => ({ color, value: prices[color] })).filter(item => item.value > 0)
              const missList = priceList.map(({ color, value }) => ({
                color, miss: value - balancesByColor[color],
              })).filter(item => item.miss > 0)
              return (
                // native-ok: 兑换券卡片是多层叠加（着色底、悬停光、多行内容）的容器按钮，Radix Button 会居中挤压
                <button
                  key={t.category}
                  type="button"
                  disabled={!canAfford || !!redeeming}
                  onClick={() => setOffer(t)}
                  className="group relative flex min-h-[140px] flex-col overflow-hidden rounded-2xl p-3 text-left transition-all duration-200 sm:min-h-[150px]"
                  style={{
                    background: canAfford ? 'rgba(255,255,255,0.88)' : 'rgba(248,250,252,0.75)',
                    border: canAfford
                      ? '1.5px solid rgba(15,23,42,0.10)'
                      : '1.5px solid rgba(15,23,42,0.06)',
                    cursor: canAfford && !redeeming ? 'pointer' : 'not-allowed',
                    boxShadow: canAfford ? '0 3px 0 rgba(15,23,42,.3)' : 'none',
                    transform: isRedeeming ? 'scale(0.95)' : undefined,
                  }}
                >
                  {/* Static tinted base */}
                  {canAfford && (
                    <div
                      className={`absolute inset-0 ${voucherSolidClass(meta.gradient)} opacity-[0.18]`}
                    />
                  )}

                  {/* Hover glow */}
                  {canAfford && (
                    <div
                      className={`absolute inset-0 ${voucherSolidClass(meta.gradient)} opacity-0 transition-opacity duration-200 group-hover:opacity-30`}
                    />
                  )}

                  <div className="relative flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-1">
                      <div
                        className={`text-[28px] leading-none transition-all duration-200 sm:text-[30px] ${canAfford ? '' : 'opacity-30 grayscale'}`}
                      >
                        {meta.emoji}
                      </div>
                      {!canAfford && !isRedeeming && (
                        <span
                          className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide uppercase"
                          style={{
                            background: 'rgba(148,163,184,0.20)',
                            color: '#475569',
                            border: '1px solid rgba(148,163,184,0.35)',
                          }}
                        >
                          未解锁
                        </span>
                      )}
                    </div>

                    <div
                      className="mt-1.5 text-[13px] leading-tight font-extrabold sm:text-[14px]"
                      style={{ color: canAfford ? '#0f172a' : '#475569' }}
                    >
                      {meta.label}
                    </div>

                    {isRedeeming ? (
                      <div
                        className="mt-2 animate-pulse text-[12px] font-black tabular-nums"
                        style={{ color: '#b45309' }}
                      >
                        兑换中…
                      </div>
                    ) : canAfford ? (
                      <>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {priceList.map((c) => {
                            const hex = STAR_COLOR_HEX[c.color]
                            return (
                              <span
                                key={c.color}
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-black tabular-nums sm:text-[12px]"
                                style={{
                                  background: `${hex.primary}2a`,
                                  color: hex.outline,
                                  border: `1.5px solid ${hex.primary}99`,
                                }}
                              >
                                <ColoredStar color={c.color} size={12} glow={5} />
                                {c.value}
                              </span>
                            )
                          })}
                        </div>
                        {!priceList.length && <span className="text-xs">无需元素</span>}
                      </>
                    ) : (
                      <>
                        <div
                          className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] font-bold tabular-nums"
                          style={{ color: '#94a3b8' }}
                        >
                          <span className="text-[10px] tracking-wider uppercase">需要</span>
                          {priceList.map((c, i) => (
                            <span key={c.color} className="inline-flex items-center gap-0.5">
                              {i > 0 && <span className="opacity-60">·</span>}
                              <ColoredStar color={c.color} size={10} glow={0} />
                              {c.value}
                            </span>
                          ))}
                        </div>
                      </>
                    )}

                    {/* spacer pushes the "还差" focal callout to the bottom */}
                    <div className="flex-1" />

                    {!canAfford && !isRedeeming && missList.length > 0 && (
                      <div
                        className="mt-2 flex flex-wrap items-center gap-1 rounded-lg px-1.5 py-1"
                        style={{
                          background: 'rgba(220,38,38,0.10)',
                          border: '1.5px solid rgba(220,38,38,0.35)',
                        }}
                      >
                        <span
                          className="text-[11px] leading-none font-black"
                          style={{ color: '#b91c1c' }}
                        >
                          还差
                        </span>
                        {missList.map((c) => {
                          const hex = STAR_COLOR_HEX[c.color]
                          return (
                            <span
                              key={c.color}
                              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] font-black tabular-nums"
                              style={{
                                background: `${hex.primary}33`,
                                color: hex.outline,
                              }}
                            >
                              <ColoredStar color={c.color} size={11} glow={3} />
                              {c.miss}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        </section>

          </>
        )}

        {offer && (
          <AppDialog open presentation="bottom-drawer" title={`兑换「${offer.label}」`}
            closeDisabled={!!redeeming} onOpenChange={open => { if (!open) setOffer(null) }}
            footer={<div className="flex justify-end gap-2">
              <Button variant="soft" color="gray" disabled={!!redeeming} onClick={() => setOffer(null)}>取消</Button>
              <Button loading={!!redeeming} disabled={!canAffordTemplate(offer)} onClick={() => void handleRedeem(offer)}>
                确认兑换
              </Button>
            </div>}>
            <div className="grid gap-3">
              {STAR_COLORS.map(color => {
                const cost = voucherPrices(offer)[color]
                if (!cost) return null
                return (
                  <div key={color} className="flex items-center gap-2 text-sm font-bold">
                    <ColoredStar color={color} glow={0} />
                    {STAR_COLOR_HEX[color].shapeLabel} −{cost}
                    <span className="ml-auto tabular-nums">
                      {balancesByColor[color] >= cost ? `剩余 ${balancesByColor[color] - cost}` : '余额不足'}
                    </span>
                  </div>
                )
              })}
              {!templateTotalPrice(offer) && <p>这张券无需消耗元素。</p>}
            </div>
          </AppDialog>
        )}

        {(Boolean(voucherError) || markFailed) && (
          <div role="alert" className="flex items-center justify-between gap-3 text-sm font-bold">
            {voucherError ? '奖券读取失败，请重新读取。' : '未能确认这张奖券的使用状态，请先核对最新记录。'}
            <Button onClick={() => {
              setMarkFailed(false)
              void refreshVouchers()
            }}>重新读取</Button>
          </div>
        )}

        {/* ── Loading ── */}
        {isLoading && (
          <div className="py-12 text-center">
            <div
              className="inline-flex items-center gap-2 text-[14px] font-semibold"
              style={{ color: '#475569' }}
            >
              <span className="inline-block animate-spin">
                <ColoredStar color="yellow" size={16} />
              </span>
              加载中…
            </div>
          </div>
        )}

        {/* ── Empty state ── */}
        {!voucherError && !isLoading && vouchers.length === 0 && (
          <div className="py-10 text-center">
            <div className="mb-3 text-[36px] opacity-70">🎫</div>
            <div className="text-[15px] font-extrabold" style={{ color: '#334155' }}>
              还没有奖券
            </div>
            <div className="mt-1.5 text-[13px] font-semibold" style={{ color: '#64748b' }}>
              快去收集学习元素，兑换你的第一张奖券吧
            </div>
          </div>
        )}

        {/* ── Available vouchers ── */}
        {!isLoading && available.length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-[13px] font-extrabold tracking-wide" style={{ color: '#334155' }}>
                可使用
              </h2>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                style={{
                  background: 'rgba(236,72,153,0.18)',
                  color: '#9d174d',
                  border: '1px solid rgba(236,72,153,0.35)',
                }}
              >
                {available.length}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
              {available.map((v) => (
                <VoucherCard
                  key={v.id}
                  voucher={v}
                  template={catalog.getById(v.category)}
                  onMarkUsed={marking === v.id || voucherError ? undefined : () => void handleMarkUsed(v.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* ── Used vouchers ── */}
        {!isLoading && used.length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-[13px] font-extrabold tracking-wide" style={{ color: '#64748b' }}>
                已使用
              </h2>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-extrabold"
                style={{
                  background: 'rgba(15,23,42,0.10)',
                  color: '#64748b',
                  border: '1px solid rgba(15,23,42,0.18)',
                }}
              >
                {used.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {used.map((v) => (
                <VoucherCard key={v.id} voucher={v} template={catalog.getById(v.category)} />
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  )
}
