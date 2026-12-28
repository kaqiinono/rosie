import { useEffect } from 'react'
import type { EnglishPlanExtraQuestion, EnglishPlanPair, SpellingLevel, WordEntry } from '@rosie/core'
import { Check } from '@rosie/ui'
import { Button, Flex, Text } from '@rosie/ui/themes'
import SpeakButton from './SpeakButton'
import SpellTiles, { type SpellButtonStyle } from './SpellTiles'
import { PLAN_TYPE_LABELS } from '../../utils/planQuestionMaterials'
import { rememberPhonicsGap } from '../../word-rounds/phonics-gap'

export default function PlanExtraQuestionView({ question, word, owner, disabled, wrongChoices, selected, onAnswer, buttonStyle, gapMode = 'letters' }: {
  question: EnglishPlanExtraQuestion & { spellingLevel?: SpellingLevel; pair?: EnglishPlanPair }
  word: WordEntry
  owner?: string | null
  disabled: boolean
  wrongChoices?: ReadonlySet<string>
  selected?: string | null
  onAnswer: (answer: string) => void
  buttonStyle?: SpellButtonStyle
  gapMode?: 'letters' | 'choices'
}) {
  useEffect(() => {
    if (owner && question.type === 'D') rememberPhonicsGap(owner, question.answer, question)
  }, [owner, question])
  return <Flex direction="column" gap="3" className="min-w-0 px-4 py-4 sm:px-6">
    <div className="flex items-center gap-2 text-sm font-bold">
      <span className="grid size-7 place-items-center rounded-lg bg-violet-400/20 text-violet-200">{question.type}</span>
      {PLAN_TYPE_LABELS[question.type]}
      {question.type === 'D' && gapMode === 'choices' && <SpeakButton entry={word} word={question.answer} label="听单词" />}
    </div>
    {question.type === 'D' ? <>
      <Text size="4" className="leading-relaxed [overflow-wrap:anywhere]">{word.explanation || word.chineseDef}</Text>
      <Text size="2" className="text-[var(--wm-text-dim)]">
        {gapMode === 'choices' ? (wrongChoices?.size ? '再选一次，补齐空格。' : '选择缺少的字母或字母组合。')
          : wrongChoices?.size ? '补齐红色空格后自动检查。' : '点糖果补齐字母，点已填的字母可以撤回。'}
      </Text>
      <SpellTiles key={gapMode === 'choices' && wrongChoices?.size ? 'retry' : question.mask}
        attempt={disabled ? 'done' : wrongChoices?.size ? 'retry' : 'first'} externalFeedback word={question.answer}
        entry={word} pairId={question.pair?.id} spellingLevel={question.spellingLevel} alternatives={question.options}
        letterGap={gapMode === 'choices'
          ? { mask: question.mask, options: question.options, preserveOrder: true }
          : { mask: question.mask, mode: 'letters', previousAnswer: wrongChoices?.values().next().value }}
        answered={disabled} isCorrect={null} buttonStyle={gapMode === 'choices' ? buttonStyle : 'candy'} onSubmit={onAnswer} />
    </> : <>
      <Text size="4" className="leading-relaxed [overflow-wrap:anywhere]">{question.prompt}</Text>
      {question.clue && <Text size="2" color="gray">词义：{question.clue}</Text>}
      <Flex gap="2" wrap="wrap" role="group" aria-label="扩展填空选项">
        {question.options.map(option => {
          const result = selected !== option ? undefined : option === question.answer ? 'correct' : 'wrong'
          return <Button key={option} type="button" size="3" variant="soft" color="violet"
            className="word-quiz-choice relative min-h-11" data-result={result}
            disabled={disabled || wrongChoices?.has(option)} onClick={() => onAnswer(option)}>
            {option}
            {result === 'correct' && <Check size={16} strokeWidth={3} className="absolute right-1" aria-label="答对了" />}
          </Button>
        })}
      </Flex>
    </>}
  </Flex>
}
