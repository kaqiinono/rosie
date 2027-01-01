import { useEffect } from 'react'
import type { EnglishPlanExtraQuestion, EnglishPlanPair, SpellingLevel, WordEntry } from '@rosie/core'
import { Flex, Text } from '@rosie/ui/themes'
import ContextChoices from './ContextChoices'
import SpeakButton from './SpeakButton'
import SpellTiles, { type SpellButtonStyle } from './SpellTiles'
import { PLAN_TYPE_LABELS } from '../../utils/planQuestionMaterials'
import { isPracticeAnswer } from '../../utils/english-helpers'
import { rememberPhonicsGap } from '../../word-rounds/phonics-gap'

export default function PlanExtraQuestionView({ question, word, owner, disabled, wrongChoices, selected, onAnswer, buttonStyle, showPronunciation }: {
  question: EnglishPlanExtraQuestion & { spellingLevel?: SpellingLevel; pair?: EnglishPlanPair }
  word: WordEntry
  owner?: string | null
  disabled: boolean
  wrongChoices?: ReadonlySet<string>
  selected?: string | null
  onAnswer: (answer: string) => void
  buttonStyle?: SpellButtonStyle
  showPronunciation?: boolean
}) {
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
      {!disabled && !!wrongChoices?.size && (
        <span role="status" className="sr-only">补齐红色空格后点「提交答案」。</span>
      )}
      <SpellTiles key={question.mask}
        attempt={disabled ? 'done' : wrongChoices?.size ? 'retry' : 'first'} externalFeedback word={question.answer}
        entry={word} pairId={question.pair?.id} spellingLevel={question.spellingLevel}
        letterGap={{ mask: question.mask, mode: 'letters', previousAnswer: wrongChoices?.values().next().value }}
        answered={disabled} submittedAnswer={selected} isCorrect={correct} buttonStyle={buttonStyle} onSubmit={onAnswer} />
      {correct && <Text role="status" align="center" color="green" weight="bold">答对了！</Text>}
    </> : <>
      <Text size="4" className="leading-relaxed [overflow-wrap:anywhere]">{question.prompt}</Text>
      {question.clue && <Text size="2" color="gray">词义：{question.clue}</Text>}
      <ContextChoices options={question.options} answer={question.answer} selected={selected}
        disabled={disabled} wrongChoices={wrongChoices} onAnswer={onAnswer} />
    </>}
  </Flex>
}
