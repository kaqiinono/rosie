import type { EnglishPlanQuestionFormat, WordEntry } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import SpellingComparison from './SpellingComparison'
import type { QuizRunnerState } from './useQuizRunner'
import { acceptedSpellings } from '../../utils/english-helpers'

export default function PlanAnswerCard({ currentQuestion, runner, isSettling }: {
  currentQuestion: EnglishPlanQuestionFormat & { word: WordEntry }
  runner: QuizRunnerState
  isSettling: boolean
}) {
  const answer = currentQuestion.type === 'D' || currentQuestion.type === 'F'
    ? currentQuestion.answer : acceptedSpellings(currentQuestion.word)[0] ?? currentQuestion.word.word
  return (
    <div role="status" className="mx-auto w-full max-w-xl rounded-3xl border border-[var(--wm-border)] bg-[var(--wm-surface)] p-5">
      {(currentQuestion.type === 'C' || currentQuestion.type === 'D') && runner.selected != null ? (
        <SpellingComparison word={currentQuestion.word} submitted={runner.selected}
          gapAnswer={currentQuestion.type === 'D' ? currentQuestion.answer : undefined} />
      ) : (
        <>
          <div className="text-sm font-bold text-emerald-300">正确答案</div>
          <div className="mt-2 text-4xl font-bold text-[var(--wm-text)] [overflow-wrap:anywhere]">
            {answer}
          </div>
        </>
      )}
      {currentQuestion.word.ipa && currentQuestion.type !== 'F' && (
        <div className="mt-2 text-base italic text-violet-200">{currentQuestion.word.ipa}</div>
      )}
      {currentQuestion.word.explanation && (
        <div className="mt-3 text-lg leading-relaxed">{currentQuestion.word.explanation}</div>
      )}
      {currentQuestion.word.chineseDef && (
        <div className="mt-2 font-medium">{currentQuestion.word.chineseDef}</div>
      )}
      <Button onClick={runner.requestAdvance} disabled={isSettling} size="3" color="amber"
        className="mt-5 min-h-12 w-full bg-[#ffcf52]! font-bold text-[#422600]!">
        下一题 →
      </Button>
    </div>
  )
}
