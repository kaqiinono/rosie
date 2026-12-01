import { useRef, useState, type RefObject } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import DecorationArt from '@/components/tree-demo/garden/DecorationArt'
import {
  type DecorationDuration, type DecorationId, type DecorationOffer,
  type DecorationPrices, type DecorationQuote,
} from '@/lib/time-tree/decorations'
import type { TreeAction, TreeData } from '@/lib/time-tree/types'
import DecorationPlacementTabs from './DecorationPlacementTabs'
import DecorationPriceList, { formatDecorationTime } from './DecorationPriceList'

export default function DecorationBook({ tree, now, night, prices, busy, message, returnFocusRef, run, onClose, onPurchased }: {
  tree: TreeData
  now: number
  night: boolean
  prices?: DecorationPrices
  busy: boolean
  message: string
  returnFocusRef: RefObject<HTMLButtonElement | null>
  run: (action: TreeAction) => Promise<TreeData | null>
  onClose: () => void
  onPurchased: (message: string) => void
}) {
  const [selected, setSelected] = useState<DecorationId | null>(null)
  const [submitting, setSubmitting] = useState<DecorationId | null>(null)
  const [failed, setFailed] = useState<DecorationId | null>(null)
  const inFlight = useRef(false)
  const disabled = busy || submitting !== null

  async function submit(id: DecorationId, action: TreeAction) {
    if (busy || inFlight.current) return null
    inFlight.current = true
    setSubmitting(id)
    setFailed(null)
    try {
      const saved = await run(action)
      setFailed(saved ? null : id)
      return saved
    } finally {
      inFlight.current = false
      setSubmitting(null)
    }
  }

  async function purchase(offer: DecorationOffer, days: DecorationDuration, quote: DecorationQuote) {
    const previous = tree.decorations?.[offer.id]
    const saved = await submit(offer.id, {
      kind: 'buyDecoration',
      decorationPurchase: {
        id: offer.id, days, sun: quote.sun, water: quote.water, previousExpiry: previous?.expiresAt ?? null,
      },
    })
    if (!saved) return
    const action = previous ? '已续期' : '已兑换'
    const placement = saved.decorations?.[offer.id]?.shown ? '已摆在树上' : '可随时摆上'
    onPurchased(`${offer.name}${action} ${days} 天，${placement}。`)
  }

  return (
    <AppDialog open title="装饰册" description="每个位置可摆一件。摆上新摆件会收起原来的摆件。"
      closeDisabled={submitting !== null} returnFocusRef={returnFocusRef} onOpenChange={open => { if (!open) onClose() }}>
      <div className="mb-3 flex flex-wrap gap-2">
        <Badge color="amber">阳光 {tree.sun}</Badge>
        <Badge color="sky">水滴 {tree.water}</Badge>
      </div>
      <DecorationPlacementTabs disabled={submitting !== null} onChange={() => { setSelected(null); setFailed(null) }}>
        {(_placement, offers) => (
          <div className="mt-3 grid gap-3">
            {offers.map(offer => {
              const owned = tree.decorations?.[offer.id]
              const active = owned !== undefined && owned.expiresAt > now
              const expanded = selected === offer.id
              const status = active ? (owned.shown ? '展示中' : '已收起') : owned ? '已到期' : '未兑换'
              const priceListId = `decoration-prices-${offer.id}`
              return (
                <StickerCard key={offer.id} tone="paper" size="sm" elevation="flat">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1">
                    <svg aria-hidden="true" viewBox="0 0 72 72" className="row-span-2 size-10 sm:size-12">
                      <DecorationArt id={offer.id} night={night} />
                    </svg>
                    <p className="min-w-0 self-center font-bold">{offer.name}</p>
                    <div className="flex items-center justify-end gap-1 whitespace-nowrap sm:gap-2">
                      {active && (
                        <Button size="1" variant="soft" disabled={disabled}
                          onClick={() => void submit(offer.id, {
                            kind: 'setDecorationShown',
                            decorationVisibility: { id: offer.id, shown: !owned.shown },
                          })}>
                          {owned.shown ? '收起来' : '摆上去'}
                        </Button>
                      )}
                      <Button size="1" variant={expanded ? 'soft' : 'solid'} disabled={disabled}
                        aria-expanded={expanded} aria-controls={priceListId}
                        onClick={() => { setSelected(expanded ? null : offer.id); setFailed(null) }}>
                        {expanded ? '收起报价' : owned ? '续期' : '兑换'}
                      </Button>
                    </div>
                    <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <Badge color={active && owned.shown ? 'grass' : 'gray'}>{status}</Badge>
                      {owned && <p className="text-sm text-text-secondary">{formatDecorationTime(owned.expiresAt)} 到期</p>}
                    </div>
                  </div>
                  <div id={priceListId} hidden={!expanded} className={expanded ? 'mt-3' : undefined}>
                    {expanded && (
                      <DecorationPriceList offer={offer} owned={owned} wallet={tree} now={now} prices={prices} busy={disabled}
                        onChoose={(days, quote) => void purchase(offer, days, quote)} />
                    )}
                  </div>
                  {submitting === offer.id && <p role="status" className="mt-2 text-sm text-text-secondary">正在保存…</p>}
                  {failed === offer.id && <p role="alert" className="mt-2 text-sm font-bold text-red-800">{message || '暂时无法保存，请稍后再试。'}</p>}
                </StickerCard>
              )
            })}
          </div>
        )}
      </DecorationPlacementTabs>
    </AppDialog>
  )
}
