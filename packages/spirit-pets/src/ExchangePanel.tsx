'use client'

import { useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, IconButton, TextField } from '@rosie/ui/themes'
import { elements, resources, type ElementId } from './growth'

type Counts = Record<ElementId, number>
const zero = { star: 0, moon: 0, sun: 0, cloud: 0 }

export function ExchangePanel({ balance, wallet, enabled, reserve, busy, quote, confirm }: {
  balance: number
  wallet: Counts
  enabled: Record<ElementId, boolean>
  reserve?: { nick: string; amounts: Counts; enough: boolean }
  busy: boolean
  quote: (amounts: Counts) => number
  confirm: (amounts: Counts) => void
}) {
  const [amounts, setAmounts] = useState<Counts>(zero)
  const [locked, setLocked] = useState<ElementId[]>([])
  const [protect, setProtect] = useState(false)
  const [check, setCheck] = useState(false)
  const maximum = (id: ElementId) => enabled[id] && !locked.includes(id)
    ? Math.min(1000000, Math.max(0, wallet[id] - (protect ? reserve?.amounts[id] ?? 0 : 0))) : 0
  const valid = elements.every(id => amounts[id] <= maximum(id) && amounts[id] % resources[id].step === 0)
  const gain = quote(amounts)
  return <div className="grid gap-4">
    {reserve && !check && <label className="flex items-center gap-2 text-sm font-bold">
      <Checkbox disabled={busy} checked={protect} onCheckedChange={v => { setProtect(v === true); setAmounts(zero) }} />
      {reserve.enough ? '留足' : '尽量保留'}{reserve.nick}升一级的元素
    </label>}
    {elements.map(id => {
      const { icon, label, coins, step } = resources[id]
      const limit = Math.floor(maximum(id) / step) * step
      const count = amounts[id]
      const select = (value: number) => setAmounts({ ...amounts, [id]: Math.max(0, Math.min(limit, value)) })
      if (check && !count) return null
      return <div key={id} className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{icon} {label}　{wallet[id]} → {wallet[id] - count}</strong>
          <Badge color="amber">{step} 个换 {coins} 币 · {Math.floor(count / step) * coins} 币</Badge>
        </div>
        {!check && (enabled[id] ? <div className="flex flex-wrap items-center gap-2">
          <IconButton variant="soft" size="3" aria-label={'减少' + label} disabled={!count || busy}
            onClick={() => select(count - step)}>−</IconButton>
          <TextField.Root size="3" className="w-20" inputMode="numeric" value={count || ''} placeholder="0"
            disabled={busy || !limit} aria-label={label + '兑换数量'} onChange={e => {
              if (/^\d*$/.test(e.target.value)) select(Number(e.target.value))
            }} />
          <IconButton variant="soft" size="3" aria-label={'增加' + label} disabled={count >= limit || busy}
            onClick={() => select(count + step)}>＋</IconButton>
          {[5,10].map(n => <Button key={n} variant="surface" disabled={busy || count + n > limit}
            onClick={() => select(count + n)}>+{n}</Button>)}
          <label className="flex items-center gap-1 text-sm">
            <Checkbox checked={locked.includes(id)} disabled={busy} onCheckedChange={v => {
              select(0)
              setLocked(v ? [...locked, id] : locked.filter(key => key !== id))
            }} />保留
          </label>
        </div> : <span className="text-text-secondary text-sm">家长已关闭此项兑换</span>)}
      </div>
    })}
    <StickerCard size="sm" tone="warning" className="grid gap-1" aria-live="polite">
      <strong>🪙 ROSIE 币　{balance} → {balance + gain}</strong>
      <p className="text-sm">{valid ? '星星每 5 颗换 1 币。换币不影响已获经验，换出的元素不能再兑换奖券。' : '星星请填 5 的倍数，数量不能超过背包余额。'}</p>
    </StickerCard>
    <div className="flex gap-2">
      <Button variant="soft" disabled={busy} onClick={() => check ? setCheck(false) : setAmounts(zero)}>
        {check ? '返回修改' : '清空'}</Button>
      <Button size="3" className="flex-1" loading={busy} disabled={!valid || !gain || busy}
        onClick={() => check ? confirm(amounts) : setCheck(true)}>
        {check ? '确认兑换' : '核对兑换'} · {gain} 币
      </Button>
    </div>
  </div>
}
