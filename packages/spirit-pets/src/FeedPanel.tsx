'use client'

import { useState, type ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, IconButton, LabeledSlider, Progress } from '@rosie/ui/themes'
import type { Spirit } from './catalog'
import { SpiritAvatar } from './SpiritAvatar'
import {
  diets, emptyPortions, feedQuote, fillLevel, maxXp, progressFor, resources, xpFor,
  type Portions, type Resource,
} from './growth'

type FeedProps = {
  pet: Spirit
  total: number
  wallet: Portions
  allowance?: Portions
  onFeed: (amounts: Portions) => void
  initialAmounts?: Portions
  busy?: boolean
  children?: ReactNode
}

export function FeedPanel({
  pet, total, wallet, allowance = wallet, onFeed, initialAmounts = emptyPortions, busy, children,
}: FeedProps) {
  const keys = diets[pet.id]
  const [amounts, setAmounts] = useState(initialAmounts)
  const [kept, setKept] = useState<Resource[]>([])
  const available = keys.filter(key => !kept.includes(key))
  const withinBudget = keys.every(key => amounts[key] <= allowance[key])
  const quote = withinBudget ? feedQuote(pet.id, total, wallet, amounts) : null
  const current = progressFor(total)
  const next = quote?.progress ?? current
  const gain = quote?.gain ?? 0
  const suggested = fillLevel(available, total, allowance)
  const suggestedGain = feedQuote(pet.id, total, wallet, suggested)?.gain ?? 0
  const allXp = available.reduce((sum, k) => sum + xpFor(k, allowance[k]), 0)
  const hasSelection = keys.some(key => amounts[key] !== 0)

  return (
    <div className="grid min-w-0 gap-3">
      <StickerCard tone="mint" variant="soft" size="sm" className="flex items-center gap-3">
        <SpiritAvatar id={pet.id} stage={next.stage} size={70} />
        <div aria-live="polite" className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <strong>Lv.{current.stage} {next.stage !== current.stage && <>→ Lv.{next.stage}</>}</strong>
            <Badge size="2" color="teal">+{gain} EXP</Badge>
          </div>
          <Progress color="teal" size="3" value={next.xp} aria-label="投喂后的经验" />
          <p className="text-sm font-bold text-teal-900">
            {pet.stages[next.stage - 1].name} · {next.full ? '满级' : `${next.xp}/100`}
          </p>
        </div>
      </StickerCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="2" variant="soft" disabled={busy || !suggestedGain} onClick={() => setAmounts(suggested)}>
          {suggestedGain === current.remaining ? '喂到下一级' : '尽量补足'}
        </Button>
        <Button size="2" color="gray" variant="soft" disabled={busy || !hasSelection} onClick={() => setAmounts(emptyPortions)}>
          清空选择
        </Button>
      </div>
      {pet.id === 'jiuweihu' && <div className="flex flex-wrap gap-2">
        {[1, 5, 10, 20].map(qty => <Button key={qty} color="tomato" variant="soft" size="2"
          disabled={busy || qty > allowance.tomato || total + qty * resources.tomato.xp > maxXp}
          onClick={() => setAmounts({ ...emptyPortions, tomato: qty })}>{qty} 个</Button>)}
      </div>}
      {keys.map(key => {
        const { label, step, xp, icon } = resources[key]
        const qty = amounts[key]
        const locked = kept.includes(key)
        const room = maxXp - total - gain + xpFor(key, qty)
        const limit = Math.min(Math.floor(allowance[key] / step), Math.floor(room / xp)) * step
        function select(value: number) {
          setAmounts({ ...amounts, [key]: value })
        }
        return (
          <div key={key} className="grid gap-1">
            <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
              <span className="font-bold">
                <span aria-hidden>{icon}</span> {label} × {wallet[key]}
                {allowance[key] < wallet[key] && ` · 可用 ${allowance[key]}`}
              </span>
              <span className="text-text-secondary">{step} 个换 {xp} EXP</span>
              {keys.length > 1 && (
                <label className="flex cursor-pointer items-center gap-1">
                  <Checkbox
                    disabled={busy}
                    aria-label={`保留${label}`}
                    checked={locked}
                    onCheckedChange={checked => {
                      setKept(checked ? [...kept, key] : kept.filter(item => item !== key))
                      select(0)
                    }}
                  />
                  保留
                </label>
              )}
            </div>
            <div className="flex items-center gap-2">
              <IconButton
                size="3" variant="soft" aria-label={`减少${step}个${label}`}
                disabled={busy || locked || !qty} onClick={() => select(qty - step)}
              >−</IconButton>
              <div className="min-w-0 flex-1">
                <LabeledSlider
                  size="2" min={0} max={Math.max(limit, step, qty)} step={step} value={[qty]}
                  aria-label={`投喂${label}`} aria-valuetext={`${qty} 个，增加 ${xpFor(key, qty)} 点经验`}
                  disabled={busy || locked || !limit} onValueChange={([value]) => select(Math.min(limit, value))}
                />
              </div>
              <IconButton
                size="3" variant="soft" aria-label={`增加${step}个${label}`}
                disabled={busy || locked || qty >= limit} onClick={() => select(qty + step)}
              >＋</IconButton>
              <div className="min-w-14 text-right tabular-nums">
                <strong>× {qty}</strong>
                <p className="text-text-secondary text-xs">{qty > wallet[key] ? '余额不足' : `余 ${wallet[key] - qty}`}</p>
              </div>
            </div>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-text-secondary">
          {hasSelection && !quote ? '余额或等级已变化，请重新选择数量。' :
            !available.length ? '取消保留就能投喂' :
            !allXp ? '还不够一组，先积攒一些吧。' :
            !suggestedGain && current.stage === 7 ? '快满级了，换星星、月亮或云朵补齐吧。' :
            !suggestedGain ? '换小份元素补齐，或用整组跨级' :
            `还差 ${current.remaining} 点经验升一级`}
        </span>
        {children}
      </div>
      <Button size="4" loading={busy} disabled={busy || !quote} onClick={() => onFeed(amounts)}>
        确认培养{gain > 0 && ` · +${gain} EXP`}
      </Button>
    </div>
  )
}
