import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import DecorationArt from '@/components/tree-demo/garden/DecorationArt'
import DecorationPlacementTabs from '@/components/time-tree/DecorationPlacementTabs'
import DecorationPriceList, { formatDecorationTime } from '@/components/time-tree/DecorationPriceList'
import {
  withOwnedDecoration, type DecorationDuration, type DecorationOffer, type DecorationQuote,
} from '@/lib/time-tree/decorations'
import { applyExchange, initialExchange, type ExchangeState } from './exchange'

type Props = {
  state: ExchangeState
  setState: Dispatch<SetStateAction<ExchangeState>>
  night: boolean
}

export default function DecorationExchangePanel({ state, setState, night }: Props) {
  const [offer, setOffer] = useState<DecorationOffer | null>(null)
  const [notice, setNotice] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const previous = offer ? state.owned[offer.id] : undefined
  const renewal = !!previous
  const action = renewal ? '续期' : '兑换'

  function confirm(days: DecorationDuration, quote: DecorationQuote) {
    if (!offer || quote.missingSun || quote.missingWater) return
    setState(current => applyExchange(current, offer, days))
    setNotice(`${offer.name}已${action} ${days} 天，${quote.shown ? '已摆在树上' : '可随时摆上'}。`)
    setOffer(null)
  }

  return (
    <StickerCard as="section" aria-labelledby="decoration-exchange" tone="paper" className="min-w-0">
      <h2 id="decoration-exchange" className="text-lg font-bold">装饰册</h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Badge color="amber">模拟阳光 {state.sun}</Badge>
        <Badge color="sky">模拟水滴 {state.water}</Badge>
      </div>
      <p className="mt-2 text-sm text-text-secondary">
        演练时间（北京时间） {formatDecorationTime(state.now)}
      </p>
      <div className="my-3 flex flex-wrap gap-2">
        <Button size="2" variant="soft" onClick={() => {
          setState(current => ({ ...current, sun: current.sun + 20, water: current.water + 10 }))
          setNotice('已领取 20 点模拟阳光和 10 滴模拟水。')
        }}>领取模拟资源</Button>
        <Button size="2" variant="soft" color="gray" onClick={() => {
          setState(initialExchange)
          setNotice('已重置兑换演练。')
        }}>重置演练</Button>
      </div>
      <DecorationPlacementTabs>
        {(_placement, offers) => (
          <div className="mt-3 grid gap-3">
            {offers.map(item => {
              const owned = state.owned[item.id]
              const active = owned !== undefined && owned.expiresAt > state.now
              const status = active ? (owned.shown ? '展示中' : '已收起') : owned ? '已到期' : '未兑换'
              return (
                <StickerCard key={item.id} size="sm" tone="white" elevation="flat" className="min-w-0">
                  <div className="flex items-center gap-2">
                    <svg aria-hidden="true" viewBox="0 0 72 72" className="size-12 shrink-0">
                      <DecorationArt id={item.id} night={night} />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{item.name}</p>
                      {owned && <p className="text-sm text-text-secondary">{formatDecorationTime(owned.expiresAt)} 到期</p>}
                    </div>
                    <Badge color={active && owned.shown ? 'grass' : 'gray'}>{status}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="2" aria-label={`${owned ? '续期' : '兑换'}${item.name}`} onClick={event => {
                      trigger.current = event.currentTarget
                      setOffer(item)
                    }}>{owned ? '续期' : '兑换'}</Button>
                    {active && (
                      <>
                        <Button size="2" variant="soft" onClick={() => {
                          setState(current => {
                            const latest = current.owned[item.id]
                            if (!latest || latest.expiresAt <= current.now) return current
                            const next = { ...latest, shown: !latest.shown }
                            return { ...current, owned: withOwnedDecoration(current.owned, item, next) }
                          })
                          setNotice(owned.shown ? `已收起${item.name}，有效期继续计算。` : `已摆上${item.name}。`)
                        }}>{owned.shown ? '收起来' : '摆上去'}</Button>
                        <Button size="2" variant="soft" color="gray" onClick={() => {
                          setState(current => ({ ...current, now: Math.max(current.now, owned.expiresAt) }))
                          setNotice(`已快进，${item.name}到期收起。`)
                        }}>快进至到期</Button>
                      </>
                    )}
                  </div>
                </StickerCard>
              )
            })}
          </div>
        )}
      </DecorationPlacementTabs>
      <p role="status" className="mt-2 min-h-5 text-sm text-text-secondary">{notice}</p>
      <AppDialog open={offer !== null} onOpenChange={open => { if (!open) setOffer(null) }}
        title={offer ? `${action}${offer.name}` : '兑换摆件'}
        description="到期时间按北京时间显示。"
        returnFocusRef={trigger}>
        {offer && (
          <DecorationPriceList offer={offer} owned={previous} wallet={state} now={state.now} onChoose={confirm} />
        )}
      </AppDialog>
    </StickerCard>
  )
}
