import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathNotesCard() {
  return (
    <MathToolCard
      href="/math/notes"
      label="汇总笔记"
      description="按年级、讲次查笔记"
      illustration={mathLandingArt.notes}
      color="amber"
    />
  )
}
