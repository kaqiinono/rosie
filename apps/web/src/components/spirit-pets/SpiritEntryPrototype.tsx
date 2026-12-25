'use client'

import { useRef, useState } from 'react'
import { FoodInteraction } from '@rosie/spirit-pets'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { AppDialog } from '@rosie/ui'
import { HomeChallenge, SpiritEntryView } from './SpiritEntryView'

export function SpiritEntryPrototype() {
  const [xp, setXp] = useState(0)
  const [touch, setTouch] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const adopted = xp > 0
  const completed = xp >= 100
  const grow = () => setXp(current => current >= 100 ? 0 : current + 20)

  return (
    <div className="grid gap-4">
      <SpiritEntryView
        nick="朵朵"
        petName="白泽"
        status={adopted ? completed ? 'Lv.2' : 'Lv.1' : '可领养'}
        description="给我一个家，一起去学习吧！"
        sprite={<SpiritSprite id="baize" stage={completed ? 2 : 1} size={112} paused={touch} />}
        progress={adopted ? {
          value: xp,
          label: '朵朵的经验',
          text: completed ? '100/100 EXP · 演示进化完成' : `${xp}/100 EXP · 再得 ${100 - xp} 点解锁下一形态`,
        } : undefined}
        primaryLabel={adopted ? completed ? '再演示一次' : '培养升级' : '领养'}
        onPrimaryClick={grow}
        touchable={adopted}
        spriteHasDialog={adopted}
        onSpriteClick={event => {
          if (!adopted) return grow()
          trigger.current = event.currentTarget
          setTouch(true)
        }}
        secondaryHref="/dev-preview/spirit-pets"
        daily={<HomeChallenge href="/dev-preview/spirit-pets" nick="金宝"
          sprite={<SpiritSprite id="pixiu" stage={1} size={80} paused={touch} />}
          summary="四科任选一科，最多得 20 点经验" action="去挑战" />}
        overlays={<AppDialog title="摸摸朵朵" open={touch} returnFocusRef={trigger} onOpenChange={setTouch}
          presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop>
          <FoodInteraction guests={[{ id: 'baize', nick: '朵朵', stage: completed ? 2 : 1 }]} food="touch" />
        </AppDialog>}
      />
      <p className="text-text-secondary text-sm leading-relaxed">
        点击「领养」和「培养升级」可以演示经验增长与形态变化。这里使用模拟数据，不会修改真实灵宠进度。
      </p>
    </div>
  )
}
