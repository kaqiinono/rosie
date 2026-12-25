'use client'

import { ColoredStar } from '@rosie/rewards'
import { DarkScope } from './DarkScope'
import { PracticeCompanion } from './PracticeCompanion'
import { StickerCard } from './StickerCard'

const partners = {
  calc: { color: 'yellow', unit: '星星' },
  chinese: { color: 'cloud', unit: '云朵' },
  english: { color: 'red', unit: '月亮' },
  math: { color: 'blue', unit: '太阳' },
} as const

/** Display a confirmed receipt. Rendering or replaying it cannot issue a reward. */
export function PracticePetReward({ subject, amount, talent }: {
  subject: keyof typeof partners; amount: number; talent?: boolean
}) {
  if (!Number.isSafeInteger(amount) || amount < 0) return null
  const partner = partners[subject]
  if (!amount) return <PracticeCompanion subject={subject} amount={0} talent={talent} />
  return <div className="mx-auto my-3 w-full max-w-md">
    <DarkScope appearance="light">
      <StickerCard as="section" variant="soft" tone="paper" size="sm" aria-label="本轮奖励">
        <PracticeCompanion subject={subject} amount={amount} talent={talent} />
        <p className="flex items-center justify-center gap-1 text-sm font-bold text-amber-950">
          <ColoredStar color={partner.color} size={22} />本轮到账 {partner.unit} × {amount}
        </p>
      </StickerCard>
    </DarkScope>
  </div>
}
