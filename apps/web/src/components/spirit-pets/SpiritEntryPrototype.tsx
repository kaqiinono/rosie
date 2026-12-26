'use client'

import { useRef, useState } from 'react'
import { PetTouch, practiceXp, stageFloors } from '@rosie/spirit-pets'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { AppDialog } from '@rosie/ui'
import { HomeChallenge, SpiritEntryView } from './SpiritEntryView'

export function SpiritEntryPrototype() {
  const [xp, setXp] = useState(0)
  const [touch, setTouch] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const adopted = xp > 0
  const target = stageFloors[1]
  const completed = xp >= target
  const grow = () => setXp(current => current >= target ? 0 : current + practiceXp('moon',80).share)

  return (
    <div className="grid gap-4">
      <SpiritEntryView
        nick="朵朵"
        petName="白泽"
        status={adopted ? completed ? 'Lv.2' : 'Lv.1' : '可领养'}
        description="完成第一次练习，朵朵就会加入。"
        sprite={<SpiritSprite id="baize" stage={completed ? 2 : 1} size={112} paused={touch} />}
        progress={adopted ? {
          value: xp / target * 100,
          label: '朵朵的经验',
          text: completed ? '进化成功 · 解锁第二形态' : `${xp}/${target} EXP · 再得 ${target - xp} 点解锁下一形态`,
        } : undefined}
        primaryLabel={completed ? '再演示一次' : '模拟英语练习'}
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
          {touch && <PetTouch id="baize" nick="朵朵" stage={completed ? 2 : 1} />}
        </AppDialog>}
      />
      <p className="text-text-secondary text-sm leading-relaxed">
        每次模拟英语练习获得 80 个月亮，白泽分享 2 点经验。演示进度只保留在本页。
      </p>
    </div>
  )
}
