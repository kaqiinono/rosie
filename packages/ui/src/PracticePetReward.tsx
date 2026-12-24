'use client'

import { useState } from 'react'
import { Button } from '@radix-ui/themes'
import { openSpiritFeeding, spiritElementRates } from '@rosie/core'
import { ColoredStar, STAR_COLOR_HEX } from '@rosie/rewards'
import { DarkScope } from './DarkScope'
import { PracticeCompanion } from './PracticeCompanion'
import { StickerCard } from './StickerCard'

const partners = {
  calc: { pet: 'suanni', name: '狻猊', color: 'yellow', unit: '星星' },
  chinese: { pet: 'qinglong', name: '青龙', color: 'cloud', unit: '云朵' },
  english: { pet: 'unicorn', name: '独角兽', color: 'red', unit: '月亮' },
  math: { pet: 'xuanwu', name: '玄武', color: 'blue', unit: '太阳' },
} as const

/** Only confirmed income belongs here. Keeping it needs no further wallet write. */
export function PracticePetReward({ subject, amount }: { subject: keyof typeof partners; amount: number }) {
  const [stored, setStored] = useState(false)
  const [used, setUsed] = useState(0)
  if (stored || !Number.isSafeInteger(amount) || amount < 0) return null
  if (!amount) return <PracticeCompanion subject={subject} amount={0} />
  const partner = partners[subject]
  const rate = spiritElementRates[STAR_COLOR_HEX[partner.color].shape]
  const remaining = Math.max(0, amount - used)
  const gain = Math.floor(remaining / rate.step) * rate.xp
  function feed(pet: typeof partner.pet | 'baize') {
    if (!remaining) return
    openSpiritFeeding({
      subject, amount: remaining, pet,
      onConfirmed: count => setUsed(prev => prev + Math.min(remaining, count)),
    })
  }
  return (
    <div className="mx-auto my-3 w-full max-w-md">
      <DarkScope appearance="light">
        <StickerCard as="section" variant="soft" tone="paper" size="sm" aria-label="本轮奖励">
          <PracticeCompanion subject={subject} amount={remaining} />
          <p className="flex items-center justify-center gap-1 text-sm font-bold text-amber-950">
            <ColoredStar color={partner.color} size={22} />本轮到账 {partner.unit} × {amount}
          </p>
          <p role="status" className="text-text-secondary mt-1 mb-2 text-center text-sm">
            {remaining === 0 ? '本轮奖励已投喂' :
              gain ? `${used ? '剩余' : '本轮'}奖励可换 ${gain} 点经验` :
                `再攒 ${rate.step - remaining} 颗星星就能换 1 点经验`}
            {gain > 0 && remaining % rate.step > 0 && `，余下 ${remaining % rate.step} 颗星星存入背包`}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" disabled={!remaining} onClick={() => feed(partner.pet)}>
              喂给{partner.name}
            </Button>
            <Button type="button" variant="soft" disabled={!remaining} onClick={() => feed('baize')}>
              喂给白泽
            </Button>
            <Button type="button" variant="soft" color="gray" onClick={() => setStored(true)}>
              {remaining ? '存入背包' : '完成'}
            </Button>
          </div>
        </StickerCard>
      </DarkScope>
    </div>
  )
}
