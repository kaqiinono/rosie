import { BOOKS } from '@rosie/math/utils/catalog-data'
import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathCatalogCard() {
  return (
    <MathToolCard
      href="/math/catalog"
      label="图谱"
      description="查教材题型和知识路径"
      illustration={mathLandingArt.catalog}
      color="mint"
      badge={`${Object.keys(BOOKS).length} 本教材`}
    />
  )
}
