'use client'

import { useMathFavoritesContext } from '@rosie/math-kit/components/MathFavoritesProvider'
import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathFavoritesCard() {
  const { favorites, isLoading } = useMathFavoritesContext()

  return (
    <MathToolCard
      href="/math/favorites"
      label="我的收藏"
      description={isLoading ? '正在读取收藏…' : '收藏的好题反复练'}
      illustration={mathLandingArt.favorites}
      color="rose"
      badge={isLoading ? undefined : `${favorites.size} 题`}
    />
  )
}
