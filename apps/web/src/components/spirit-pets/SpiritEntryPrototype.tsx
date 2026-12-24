'use client'

import Link from 'next/link'
import { useState } from 'react'
import { SpiritSprite } from '@rosie/spirit-pets/SpiritSprite'
import { Button } from '@rosie/ui/themes'
import { SpiritEntryView } from './SpiritEntryView'

export function SpiritEntryPrototype() {
  const [xp, setXp] = useState(0)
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
        sprite={<SpiritSprite id="baize" stage={completed ? 2 : 1} size={72} />}
        progress={adopted ? {
          value: xp,
          label: '朵朵的经验',
          text: completed ? '100/100 EXP · 演示进化完成' : `${xp}/100 EXP · 再得 ${100 - xp} 点解锁下一形态`,
        } : undefined}
        primaryLabel={adopted ? completed ? '再演示一次' : '培养升级' : '领养'}
        onPrimaryClick={grow}
        onSpriteClick={grow}
        secondaryHref="/dev-preview/spirit-pets"
        daily={(
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="grid min-w-0 flex-1 basis-36 gap-1">
              <strong>金宝的每日挑战</strong>
              <p className="text-text-secondary text-sm">四科任选一科，最多得 20 点经验</p>
            </div>
            <Button asChild color="amber" size="4" className="w-full sm:w-auto">
              <Link href="/spirit-pets/challenge">挑战一下</Link>
            </Button>
          </div>
        )}
      />
      <p className="text-text-secondary text-sm leading-relaxed">
        点击「领养」和「培养升级」可以演示经验增长与形态变化。这里使用模拟数据，不会修改真实灵宠进度。
      </p>
    </div>
  )
}
