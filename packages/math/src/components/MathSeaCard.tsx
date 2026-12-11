import { SEA_POOL } from '@rosie/math/utils/sea-data'
import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathSeaCard() {
  return (
    <MathToolCard
      href="/math/sea"
      label="题海"
      description="搜索、筛选、随机练"
      illustration={mathLandingArt.sea}
      color="sky"
      badge={`${SEA_POOL.length} 题`}
    />
  )
}
