'use client'

import { useAuth } from '@rosie/core'
import { useMathWrong } from '@rosie/math-kit/hooks/useMathWrong'
import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathMistakesCard() {
  const { user } = useAuth()
  const { wrongIds, isLoading } = useMathWrong(user)
  const count = wrongIds.size
  const description = count > 0 ? '答对后自动移出' : '跨讲汇总，集中复习'

  return (
    <MathToolCard
      href="/math/mistakes"
      label="错题本"
      description={isLoading ? '正在读取错题…' : description}
      illustration={mathLandingArt.mistakes}
      color="peach"
      badge={count > 0 ? `${count} 题` : undefined}
    />
  )
}
