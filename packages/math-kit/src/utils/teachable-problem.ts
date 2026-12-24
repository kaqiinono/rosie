import type { Problem } from '@rosie/core'

// Only standalone numeric problems can be reconstructed by the question service.
export function canTeachProblem(p: Problem) {
  return !p.selfAssessment && !p.checkAnswer && !p.verticalPuzzle && !p.figureNode &&
    !p.requiresFigure && !p.additionalQuestions?.length && Number.isFinite(p.finalAns) &&
    !/<img|如图|下图|看图/.test(p.text)
}
