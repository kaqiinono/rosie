'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useRosieWallet, type ClothingProduct } from '@rosie/rewards'
import { slots, ids, withRelic, Relic, Talent, talents, SpiritSprite, type Outfit, type PetId } from '@rosie/spirit-pets'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import { ParentPin } from './ShopControls'
import { profileFor, type SpiritModel } from './personal'

type Props = { model: SpiritModel; initial: PetId }
type Coins = ReturnType<typeof useRosieWallet>
type Slot = keyof typeof slots

export function Closet({ model, initial }: Props) {
  const coins = useRosieWallet()
  return <Wardrobe model={model} initial={initial} coins={coins} fixed />
}

export function Wardrobe({ model, coins, initial, fixed }: Props & { coins: Coins; fixed?: boolean }) {
  const [id, setId] = useState(initial)
  if (!model.state || !coins.data) return coins.error || model.error ?
    <Button onClick={() => { void coins.refresh(); void model.refresh() }}>重新读取灵宝阁</Button> : <Spinner />
  return <div className="grid gap-3">
    {!fixed && <div className="flex flex-wrap gap-2">{ids.map(k => {
      const { nick, profile } = profileFor(model.state,k)
      return <Button key={k} disabled={coins.busy || model.busy} aria-pressed={id === k}
        variant={id === k ? 'solid' : 'soft'} onClick={() => setId(k)}>{nick}{!profile && ' · 未领养'}</Button>
    })}</div>}
    <Fitting key={id} id={id} model={model} coins={coins} />
  </div>
}

function Fitting({ id, model, coins }: { id: PetId; model: SpiritModel; coins: Coins }) {
  const { nick, stage, profile } = profileFor(model.state,id)
  const [slot, setSlot] = useState<Slot>('head')
  const [mine, setMine] = useState(false)
  const [draft, setDraft] = useState<Outfit>(profile?.outfit ?? {})
  const [quote, setQuote] = useState<ClothingProduct>()
  const [pin, setPin] = useState('')
  const [message, setMessage] = useState('')
  const wallet = coins.data!
  const busy = model.busy || coins.busy
  const locked = !!coins.error || coins.unknown
  const products = wallet.clothes.filter(p => p.slot === slot && (!p.exclusive_pet || p.exclusive_pet === id))
  const list = products.filter(p => mine ? wallet.owned.includes(p.sku) : p.active || wallet.owned.includes(p.sku))
  const selected = products.find(p => p.sku === draft[slot])
  const buying = selected && !wallet.owned.includes(selected.sku) ? selected : null
  const cost = buying?.price ?? 0
  const left = wallet.rules.weekLimit === null ? null : wallet.rules.weekLimit - wallet.weekly
  const needPin = wallet.rules.threshold !== null && cost >= wallet.rules.threshold
  const blocked = !profile ? '领养后就能购买和装备。' :
    !wallet.rules.shopping || !wallet.rules.clothes || !buying?.active ? '灵宝购买已关闭。' :
    !buying.unlocked ? `达到 Lv.5 且完成 30 次成长记录后开放，当前 ${profile.rounds} 次。` :
    wallet.balance < cost ? 'ROSIE 币不足，先去小铺换币吧。' :
    left !== null && cost > left ? '超过本周购物额度。' : ''
  const pending = Object.values(draft).filter(sku => !!sku && !wallet.owned.includes(sku))
  const changed = Object.keys(slots).some(k => profile?.outfit[k as Slot] !== draft[k as Slot])
  function clear() { setPin(''); setQuote(undefined); setMessage('') }
  function remove() {
    const next = { ...draft }
    delete next[slot]
    setDraft(next)
    clear()
  }
  async function commit() {
    if (busy || locked || !profile) return
    setMessage('')
    try {
      if (buying) {
        if (blocked) return
        if (quote !== buying) { setQuote(buying); setPin(''); return }
        await coins.transact({ kind: 'buy', sku: buying.sku, price: cost, quantity: 1, version: buying.version }, pin)
        setMessage('已放进灵宝阁，点「保存装备」即可启用。')
      } else if (!pending.length && changed) {
        await model.mutate({ kind: 'dress', pet: id, outfit: draft })
        await coins.refresh()
        setMessage('已保存' + nick + '的装备。')
      }
    } catch (err) { setMessage(err instanceof Error ? err.message : '暂时无法保存。') }
    finally { setPin(''); setQuote(undefined) }
  }
  return <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(180px,1fr)_2fr]">
    <StickerCard tone="violet" className="grid content-center justify-items-center gap-2 text-center">
      <Badge size="2" color="violet">{nick} · {changed ? '预览中' : '当前装备'}</Badge>
      <SpiritSprite id={id} stage={stage} outfit={draft} size={205} paused={model.state?.preferences.reduce} alt={nick} />
      {slot === 'effect' && <Talent id={id} outfit={draft} reduce={model.state?.preferences.reduce} />}
      <span className="text-sm">{wallet.clothes.filter(p => draft[p.slot] === p.sku).map(p => p.title).join(' · ') || '原始形态'}</span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="soft" disabled={busy || !draft[slot]} onClick={remove}>移除{slots[slot]}</Button>
        <Button variant="soft" disabled={busy} onClick={() => { clear(); setDraft({}) }}>全部移除</Button>
        {changed && <Button variant="ghost" disabled={busy} onClick={() => { clear(); setDraft(profile?.outfit ?? {}) }}>取消预览</Button>}
      </div>
    </StickerCard>
    <div className="grid content-start gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong>🪙 {wallet.balance} 币</strong>
        <span className="text-sm">{left === null ? '本周消费 ' + wallet.weekly : '本周可用额度 ' + Math.max(0,left)}</span>
        <Button color="violet" variant="soft" aria-pressed={mine} disabled={busy}
          onClick={() => { clear(); setMine(!mine) }}>{mine ? '查看全部' : '只看已拥有'}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(slots) as Slot[]).map(k => <Button key={k} variant={slot === k ? 'solid' : 'soft'}
          aria-pressed={slot === k} disabled={busy} onClick={() => { clear(); setSlot(k) }}>{slots[k]}</Button>)}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {list.map(p => <Button key={p.sku} style={{ height: 'auto', padding: 8 }}
          variant={p.sku === draft[slot] ? 'solid' : 'soft'} color="violet" disabled={busy}
          aria-pressed={p.sku === draft[slot]} onClick={() => { clear(); setDraft(old => withRelic(old,slot,p.sku)) }}>
          <span className="grid justify-items-center">
            <Relic sku={p.sku} size={76} />
            <strong>{p.title}</strong>
            <span>{wallet.owned.includes(p.sku) ? '已拥有' : (p.unlocked ? '' : '待解锁 · ') + p.price + ' 币'}</span>
          </span>
        </Button>)}
      </div>
      {slot === 'effect' && <p className="text-sm">{talents[id][1]}时自动释放「{talents[id][0]}」，仅用于庆祝。</p>}
      {!list.length && <p>这一栏还没有灵宝。</p>}
      <p className="text-text-secondary text-sm">点选预览。法阵与灵气二选一。首次保存装备后不可退款。</p>
      {buying && <StickerCard size="sm" tone="warning" className="grid gap-2">
        <strong>{buying.title} · {cost} 币 {wallet.balance >= cost && '　余额 ' + wallet.balance + ' → ' + (wallet.balance-cost)}</strong>
        <span className="text-sm">{buying.exclusive_pet ? nick + '专属' : '七只伙伴通用'} · 永久拥有</span>
        {blocked && <p>{blocked}</p>}
        {!model.error && profile && cost > wallet.balance && wallet.rules.exchange &&
          <Button asChild variant="soft"><Link href={'/spirit-pets/shop?pet=' + id}>去小铺换币</Link></Button>}
        {quote === buying && needPin && <ParentPin admin={wallet.admin} value={pin} change={setPin} />}
        <Button disabled={busy || locked || !!blocked || (quote === buying && needPin && !wallet.admin && pin.length !== 6)}
          onClick={() => void commit()}>{quote === buying ? '确认支付 ' + cost + ' 币' : '购买这件灵宝'}</Button>
      </StickerCard>}
      {!!pending.length && !buying && <p>还有预览的灵宝未购买，请先购买或移除。</p>}
      <Button color="teal" size="3" disabled={busy || locked || !profile || !changed || !!pending.length}
        onClick={() => void commit()}>保存装备</Button>
      {locked && <Button onClick={() => void coins.refresh()}>重新核对钱包</Button>}
      {(message || coins.notice) && <p role="status">{message || coins.notice}</p>}
    </div>
  </div>
}
