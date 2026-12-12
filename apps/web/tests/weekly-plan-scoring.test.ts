import { expect, it } from 'vitest'
import { planAnswerCorrect } from '../../../packages/english/src/utils/configuredEnglishPlan'

it('uses first-answer scoring for configured practice and final answers for legacy plans', () => {
  const recovered = { finalCorrect: true, usedRetry: true }
  expect(planAnswerCorrect(recovered, true)).toBe(false)
  expect(planAnswerCorrect(recovered, false)).toBe(true)
  expect(planAnswerCorrect({ ...recovered, usedRetry: false }, true)).toBe(true)
  expect(planAnswerCorrect({ ...recovered, finalCorrect: false }, true)).toBe(false)
})
