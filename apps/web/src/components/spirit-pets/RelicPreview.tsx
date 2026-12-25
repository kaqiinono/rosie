'use client'

import { useState } from 'react'
import { Relic, SpiritSprite, Talent, talents, withRelic, type Outfit, type PetId, type Stage } from '@rosie/spirit-pets'
import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'

const names = {
  unicorn:['星月魔法棒','梦幻水晶球','彩虹星环','星河魔法阵'],
  qinglong:['如意龙珠','神笔','山河画卷','祥云法阵'],
  xuanwu:['玄冰灵珠','乾坤罗盘','星辰轨道','八卦玄阵'],
  suanni:['赤焰灵珠','烈日金轮','流火星雨','赤焰法阵'],
  jiuweihu:['月光铃','时光沙漏','落樱飞舞','月华仙境'],
  baize:['灵玉','智慧天书','万象星图','天机法阵'],
  pixiu:['如意金珠','聚宝葫芦','七星宝石','金光宝阵'],
}

export function RelicPreview({ id, stage, outfit, change, reduce, paused }: {
  id: PetId; stage: Stage; outfit: Outfit; change: (value: Outfit) => void; reduce: boolean; paused: boolean
}) {
  const [serial, replay] = useState(0)
  return <StickerCard tone="violet" size="sm" className="mb-4 grid items-center gap-3 sm:grid-cols-[11rem_1fr]">
    <div className="grid justify-items-center">
      <SpiritSprite id={id} stage={stage} outfit={outfit} size={174} paused={paused || reduce} />
      <strong>Lv.{stage} · 灵宝试装</strong>
    </div>
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(['gem','treasure','aura','circle'] as const).map((type,i) => {
          const key = type === 'circle' ? 'neck' : type === 'aura' ? 'back' : 'head'
          const sku = id + '_' + type
          const active = outfit[key] === sku
          return <Button key={sku} aria-pressed={active} variant={active ? 'solid' : 'soft'} color="violet"
            style={{ height:'auto',padding:8 }} onClick={() => {
              if (!active) return change(withRelic(outfit,key,sku))
              const next = { ...outfit }
              delete next[key]
              change(next)
            }}>
            <span className="grid justify-items-center gap-1">
              <Relic sku={sku} size={52} />
              {names[id][i]}
            </span>
          </Button>
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Talent key={serial} id={id} outfit={{effect:id+'_skill'}} reduce={reduce} />
        <div className="grid gap-1">
          <span className="text-sm">{talents[id][1]}时触发</span>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" disabled={reduce} onClick={() => replay(n => n+1)}>重播技能</Button>
            <Button variant="soft" color="gray" onClick={() => change({})}>原始形态</Button>
          </div>
        </div>
      </div>
    </div>
  </StickerCard>
}
