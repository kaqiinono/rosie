import { useEffect, useState } from 'react'
import type { EnglishPlanExtraQuestion, EnglishPlanPair, SpellingLevel, WordEntry } from '@rosie/core'
import { Check } from '@rosie/ui'
import { Button, Flex, Text } from '@rosie/ui/themes'
import SpeakButton from './SpeakButton'
import SpellTiles, { type SpellButtonStyle } from './SpellTiles'
import { PLAN_TYPE_LABELS } from '../../utils/planQuestionMaterials'
import { isPracticeAnswer } from '../../utils/english-helpers'
import { rememberPhonicsGap } from '../../word-rounds/phonics-gap'

export default function PlanExtraQuestionView({ question, word, owner, disabled, wrongChoices, selected, onAnswer, onNext, isSettling, buttonStyle, showPronunciation }: {
  question: EnglishPlanExtraQuestion & { spellingLevel?: SpellingLevel; pair?: EnglishPlanPair }
  word: WordEntry
  owner?: string | null
  disabled: boolean
  wrongChoices?: ReadonlySet<string>
  selected?: string | null
  onAnswer: (answer: string) => void
  onNext?: () => void
  isSettling?: boolean
  buttonStyle?: SpellButtonStyle
  showPronunciation?: boolean
}) {
  const [choice, setChoice] = useState<string | null>(null)
  const correct = disabled && selected != null && isPracticeAnswer(selected, { ...question, word }, question.answer)
  useEffect(() => {
    if (owner && question.type === 'D') rememberPhonicsGap(owner, question.answer, question)
  }, [owner, question])
  return <Flex direction="column" gap="3" className="min-w-0 px-4 py-4 sm:px-6">
    <div className="flex items-center gap-2 text-sm font-bold">
      <span className="grid size-7 place-items-center rounded-lg bg-violet-400/20 text-violet-200">{question.type}</span>
      {PLAN_TYPE_LABELS[question.type]}
      {question.type === 'D' && showPronunciation && <SpeakButton entry={word} word={question.answer} label="听单词" />}
    </div>
    {question.type === 'D' ? <>
      <Text size="4" className="leading-relaxed [overflow-wrap:anywhere]">{word.explanation || word.chineseDef}</Text>
      {!disabled && <Text size="2" className="text-[var(--wm-text-dim)]">
        {wrongChoices?.size ? '补齐红色空格后点「提交答案」。' : '逐个点选字母补齐空格，点已填的字母可以撤回。'}
      </Text>}
      <SpellTiles key={question.mask}
        attempt={disabled ? 'done' : wrongChoices?.size ? 'retry' : 'first'} externalFeedback word={question.answer}
        entry={word} pairId={question.pair?.id} spellingLevel={question.spellingLevel}
        letterGap={{ mask: question.mask, mode: 'letters', previousAnswer: wrongChoices?.values().next().value }}
        answered={disabled} submittedAnswer={selected} isCorrect={correct} buttonStyle={showPronunciation ? buttonStyle : 'candy'} onSubmit={onAnswer} />
      {correct && onNext && <Flex justify="center" align="center" gap="3">
        <Text role="status" color="green" weight="bold">答对了！</Text>
        <Button type="button" size="3" color="violet" disabled={isSettling} onClick={onNext}>下一题 →</Button>
      </Flex>}
    </> : <>
      <Text size="4" className="leading-relaxed [overflow-wrap:anywhere]">{question.prompt}</Text>
      {question.clue && <Text size="2" color="gray">词义：{question.clue}</Text>}
      <Flex gap="2" wrap="wrap" role="group" aria-label="扩展填空选项">
        {question.options.map(option => {
          const result = selected !== option ? undefined : option === question.answer ? 'correct' : 'wrong'
          return <Button key={option} type="button" size="3" variant={choice === option ? 'solid' : 'soft'} color="violet"
            className="word-quiz-choice relative min-h-11" data-result={result}
            aria-pressed={choice === option} disabled={disabled || wrongChoices?.has(option)} onClick={() => setChoice(option)}>
            {option}
            {result === 'correct' && <Check size={16} strokeWidth={3} className="absolute right-1" aria-label="答对了" />}
          </Button>
        })}
      </Flex>
      {!disabled && <Button type="button" size="3" color="amber" className="min-h-12" disabled={choice === null}
        onClick={() => {
          if (choice === null) return
          onAnswer(choice)
          setChoice(null)
        }}>提交答案</Button>}
    </>}
  </Flex>
}
