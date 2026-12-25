'use client'

import { useState } from 'react'
import {
  DecorationScene, decorationCode, decorationGroups, spiritById, suggestedOutfit, Talent, talents,
  type Outfit, type PetId, type Stage,
} from '@rosie/spirit-pets'
import { Check, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

export function DecorationPreview({ id, stage, outfit, change, reduce, paused }: {
  id: PetId; stage: Stage; outfit: Outfit; change: (value: Outfit) => void; reduce: boolean; paused: boolean
}) {
  const [serial, replay] = useState(0)
  const [category, setCategory] = useState(0)
  const { slot, items, title } = decorationGroups[category]
  const selected = decorationGroups.flatMap(group =>
    group.items.filter(([key]) => outfit[group.slot] === decorationCode(key)).map(([, name]) => name))
  const nick = spiritById(id).nick
  return <StickerCard size="sm" className="grid min-w-0 gap-3 md:grid-cols-[minmax(15rem,2fr)_minmax(0,3fr)] md:items-center md:gap-5">
    <StickerCard tone="sky" variant="soft" size="sm" radius="md" className="grid justify-items-center">
      <div className="flex w-full items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{nick}的装饰</h2>
        <Badge color="teal" size="2">Lv.{stage} · 试装</Badge>
      </div>
      <div className="w-full max-w-[19rem] md:max-w-[23rem]">
        <DecorationScene id={id} stage={stage} outfit={outfit} paused={paused || reduce} />
      </div>
      <p role="status" className="text-center text-sm font-bold text-sky-900">
        {selected.join(' · ') || '原始形态'}
      </p>
    </StickerCard>
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-base">七宠通用</strong>
        <div className="flex gap-2">
          <Button variant="soft" color="gray" disabled={!selected.length} onClick={() => change({})}>全部取下</Button>
          <Button variant="soft" onClick={() => change(suggestedOutfit(id))}>
            <LearningIcon name="crown" size={18} />推荐搭配
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="装饰分类">
        {decorationGroups.map((group, i) => (
          <Button key={group.slot} color="teal" variant={i === category ? 'solid' : 'soft'}
            aria-pressed={i === category} size="3" style={{ paddingInline: 4 }}
            onClick={() => setCategory(i)}>{group.title}</Button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2" role="group" aria-label={title + '装饰'}>
        {items.map(([key, name]) => {
          const code = decorationCode(key)
          const active = outfit[slot] === code
          return <Button key={key} aria-pressed={active} radius="large" color={active ? 'teal' : 'gray'}
            variant={active ? 'soft' : 'surface'} style={{ height: 'auto', padding: '6px 2px' }} onClick={() => {
              const next = { ...outfit }
              if (active) delete next[slot]
              else next[slot] = code
              change(next)
            }}>
            <span className="relative grid w-full min-w-0 max-w-32 justify-items-center gap-1">
              <DecorationScene id={id} stage={stage} outfit={{ [slot]: code }} paused />
              {active && <Check size={15} strokeWidth={3} className="absolute top-0 right-0 text-teal-800" aria-hidden />}
              <span className="text-sm font-bold">{name}</span>
            </span>
          </Button>
        })}
      </div>
      <p className="text-text-secondary text-sm">每类可选一件，再点一次取下。试装不消耗 ROSIE 币。</p>
      <div className="flex flex-wrap items-center gap-2 border-t-2 border-kid-line pt-2">
        <Talent key={id + serial} id={id} outfit={{effect:id+'_skill'}} reduce={reduce} />
        <div className="grid min-w-36 flex-1 justify-items-start gap-1">
          <span className="text-sm">{talents[id][1]}时触发</span>
          <Button variant="soft" disabled={reduce} onClick={() => replay(n => n+1)}>重播技能</Button>
        </div>
      </div>
    </div>
  </StickerCard>
}
