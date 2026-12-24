'use client'

import { useState } from 'react'
import { quoteRosieExchange } from '@rosie/rewards'
import { Badge, Button } from '@rosie/ui/themes'
import {
  elements, ExchangePanel, FoodBag, FoodInteraction, FoodShop, ids, progressFor, spiritById,
  type Experience, type Food, type FoodId, type PetId, type Portions,
} from '@rosie/spirit-pets'

export type Wallet = Portions & { coins: number; stock: Partial<Record<FoodId, number>>; claimed: boolean }
const supplies: Portions = { star: 500, moon: 100, sun: 20, cloud: 100, tomato: 20 }
const products: Food[] = [
  { sku: 'apple', title: '普通苹果', price: 0, active: true, version: 1 },
  { sku: 'berry', title: '甜甜草莓', price: 2, active: true, version: 1 },
  { sku: 'cake', title: '奶油蛋糕', price: 5, active: true, version: 1 },
  { sku: 'rainbow', title: '彩虹水果', price: 10, active: true, version: 1 },
  { sku: 'feast', title: '七宠大餐', price: 20, active: true, version: 1 },
]

export function restockWallet(wallet: Wallet): Wallet {
  const next = { ...wallet }
  for (const key of [...elements, 'tomato'] as const) next[key] += supplies[key]
  return next
}

export function PreviewBag({ wallet, onChange, id, experience }: {
  wallet: Wallet; onChange: (value: Wallet) => void; id: PetId; experience: Experience
}) {
  const [tab, setTab] = useState(0)
  const [notice, setNotice] = useState('')
  const [meal, setMeal] = useState<FoodId>()
  const guests = ids.flatMap(key => experience[key] === null ? [] :
    [{ id: key, nick: spiritById(key).nick, stage: progressFor(experience[key] ?? 0).stage }])
  const current = guests.find(g => g.id === id) ?? guests[0]
  function buy(p: Food) {
    if (p.price > wallet.coins) { setNotice('模拟币不足，先去换币吧。'); return }
    onChange({ ...wallet, coins: wallet.coins - p.price, claimed: wallet.claimed || p.sku === 'apple',
      stock: { ...wallet.stock, [p.sku]: (wallet.stock[p.sku] ?? 0) + 1 } })
    setNotice(p.title + '已经放进模拟背包啦！')
  }
  return <div className="grid gap-4">
    <div className="flex flex-wrap items-center gap-2">
      <Badge size="3">🪙 {wallet.coins}</Badge><span>🍅 {wallet.tomato}</span>
      <Button variant="soft" onClick={() => { onChange(restockWallet(wallet)); setNotice('元素和番茄已补给。') }}>模拟补给</Button>
    </div>
    <div className="flex flex-wrap gap-2">
      {['换币','小铺','背包'].map((label,i) => <Button key={label} variant={tab === i ? 'solid' : 'soft'}
        onClick={() => { setTab(i); setNotice(''); setMeal(undefined) }}>{label}</Button>)}
    </div>
    {notice && <p role="status">{notice}</p>}
    {tab === 0 && <ExchangePanel wallet={wallet} balance={wallet.coins} busy={false} quote={quoteRosieExchange}
      enabled={{ star: true, moon: true, sun: true, cloud: true }} confirm={amounts => {
        const next = { ...wallet }
        for (const k of elements) next[k] -= amounts[k]
        next.coins += quoteRosieExchange(amounts)
        onChange(next)
        setNotice('兑换成功，可以选食物了。')
        setTab(1)
      }} />}
    {tab === 1 && <FoodShop stock={wallet.stock} products={products} select={buy}
      disabled={false} claimed={wallet.claimed} shopping free />}
    {tab === 2 && <>
      <p>{current ? '当前伙伴 · ' + current.nick : '先领养一只伙伴吧。'}</p>
      {meal && current && <FoodInteraction key={meal + wallet.stock[meal]} food={meal} guests={meal === 'feast' ? guests : [current]} />}
      <FoodBag products={products} stock={wallet.stock} disabled={!current} select={p => {
        const count = wallet.stock[p.sku] ?? 0
        if (!count || !current) return
        onChange({ ...wallet, stock: { ...wallet.stock, [p.sku]: count - 1 } })
        setMeal(p.sku)
      }} />
    </>}
  </div>
}
