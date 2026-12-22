import type { EnglishPlanQuestionFormat, WordEntry } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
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
      <div className="text-sm font-bold text-emerald-300">正确答案</div>
      <div className="mt-2 text-4xl font-bold text-[var(--wm-text)] [overflow-wrap:anywhere]">
        {answer}
      </div>
      {currentQuestion.word.ipa && currentQuestion.type !== 'F' && (
        <div className="mt-2 text-base italic text-violet-200">{currentQuestion.word.ipa}</div>
      )}
      {currentQuestion.word.explanation && (
        <div className="mt-3 text-lg leading-relaxed">{currentQuestion.word.explanation}</div>
      )}
      {currentQuestion.word.chineseDef && (
        <div className="mt-2 font-medium">{currentQuestion.word.chineseDef}</div>
      )}
      {(currentQuestion.type === 'D' || currentQuestion.type === 'C') && runner.selected && runner.selected.length === answer.length && (
        <div className="mt-4 rounded-2xl bg-black/20 p-3">
          <div className="mb-2 text-xs font-bold text-violet-200">你的拼写 / 正确拼写</div>
          <div className="flex flex-wrap gap-1">
            {answer.split('').map((letter, index) => {
              const entered = runner.selected?.[index]
              const same = entered === letter
              if (letter === ' ') return <span key={index} className="w-2" />
              return (
                <div key={index} className="grid gap-1 text-center font-mono text-lg font-bold">
                  <span className={`min-w-7 rounded-md py-1 ${same ? 'bg-white/5' : 'bg-rose-400/15 text-rose-300'}`}>{entered}</span>
                  <span className={`min-w-7 rounded-md py-1 ${same ? 'bg-white/5' : 'bg-emerald-400/15 text-emerald-300'}`}>{letter}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
      <Button onClick={runner.requestAdvance} disabled={isSettling} size="3" color="amber"
        className="mt-5 min-h-12 w-full bg-[#ffcf52]! font-bold text-[#422600]!">
        下一题 →
      </Button>
    </div>
  )
}
