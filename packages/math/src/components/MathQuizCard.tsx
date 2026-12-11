import MathToolCard from './MathToolCard'
import { mathLandingArt } from './mathLandingArt'

export default function MathQuizCard() {
  return (
    <MathToolCard
      href="/math/ny/quiz"
      label="组卷"
      description="跨课组卷，可导出 PDF"
      illustration={mathLandingArt.quiz}
      color="violet"
    />
  )
}
