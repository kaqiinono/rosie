import { useEffect } from 'react'
import type { EnglishPlanExtraQuestion, WordEntry } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import SpellTiles, { type SpellButtonStyle } from './SpellTiles'
import { PLAN_TYPE_LABELS } from '../../utils/planQuestionMaterials'
import { rememberPhonicsGap } from '../../word-rounds/phonics-gap'

export default function PlanExtraQuestionView({ question, word, owner, disabled, wrongChoices, onAnswer, buttonStyle }: {
  question: EnglishPlanExtraQuestion
  word: WordEntry
  owner?: string | null
  disabled: boolean
  wrongChoices?: ReadonlySet<string>
  onAnswer: (answer: string) => void
  buttonStyle?: SpellButtonStyle
}) {
  useEffect(() => {
    if (owner && question.type === 'E') rememberPhonicsGap(owner, question.answer, question)
  }, [owner, question])
  return <Flex direction="column" gap="3" p="4">
    <Text size="2" weight="bold">{question.type} · {PLAN_TYPE_LABELS[question.type]}</Text>
    {question.type === 'E' ? <>
      <Text size="4">{word.explanation || word.chineseDef}</Text>
      <Text size="2">选择缺少的字母或字母组合。</Text>
      <SpellTiles key={wrongChoices?.size ?? 0} word={question.answer}
        letterGap={{ mask: question.mask, options: question.options, preserveOrder: true }}
        answered={disabled} isCorrect={null} buttonStyle={buttonStyle} onSubmit={onAnswer} />
    </> : <>
      <Text size="4">{question.prompt}</Text>
      {question.clue && <Text size="2" color="gray">词义：{question.clue}</Text>}
      <Flex gap="2" wrap="wrap" role="group" aria-label="扩展填空选项">
        {question.options.map(option => <Button key={option} type="button" size="3"
          disabled={disabled || wrongChoices?.has(option)} onClick={() => onAnswer(option)}>{option}</Button>)}
      </Flex>
    </>}
  </Flex>
}
