'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnswerChoiceGroup, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { isAcceptedSpelling } from '../../../utils/english-helpers'
import { blankSentence, reviewSentence, type HardReviewItem } from '../../../utils/hard-word-review'
import { createHardWordMatcher } from '../../../utils/hard-words'
import { useHardWordDefinition } from '../../../hooks/useHardWordDefinition'
import SpeakButton from '../SpeakButton'
import SpellTiles from '../SpellTiles'
import WordSubmitButton from '../WordSubmitButton'

export type HardReviewQuizType = 'A' | 'C' | 'E'

type Props = {
  item: HardReviewItem
  choices: string[]
  retry: boolean
  onAnswer: (correct: boolean, assisted: boolean, type: HardReviewQuizType) => void
}

function highlightedSentence(sentence: string, term: string) {
  const parts: ReactNode[] = []
  let start = 0
  for (const { index, text } of createHardWordMatcher([term])(sentence)) {
    parts.push(sentence.slice(start, index), <strong key={index} className="text-[var(--accent-11)]">{text}</strong>)
    start = index + text.length
  }
  return [...parts, sentence.slice(start)]
}

function Meaning({ item }: { item: HardReviewItem }) {
  const { definition, loading, error, retry } = useHardWordDefinition(item.term, true, item.kind === 'wrong' ? item.entry : undefined)
  if (!definition?.meaningCn && !definition?.meaningEn && loading) return <p role="status">正在查词…</p>
  return <div className="space-y-1">
    {definition?.ipa && <p className="text-base text-[var(--accent-11)]">{definition.ipa}</p>}
    {definition?.meaningCn && <p className="font-bold">{definition.meaningCn}</p>}
    {definition?.meaningEn && <p lang="en">{definition.meaningEn}</p>}
    {definition?.generated && <Badge color="violet" radius="full">AI 释义</Badge>}
    {error && <p className="flex items-center gap-2 text-sm">{error}
      <Button type="button" variant="soft" onClick={retry}>重试</Button>
    </p>}
  </div>
}

export default function ReviewQuestion({ item, choices, retry, onAnswer }: Props) {
  const [initialShown, setInitialShown] = useState(false)
  const [heardHint, setHeardHint] = useState(false)
  const [choice, setChoice] = useState('')
  const [answer, setAnswer] = useState<{ value: string; correct: boolean }>()
  const spoke = useRef(false)
  useEffect(() => () => { if (spoke.current) window.speechSynthesis?.cancel() }, [])

  const { term } = item
  const entry = item.kind === 'wrong' ? item.entry : undefined
  const meaning = [entry?.explanation, entry?.chineseDef]
    .map(value => value && blankSentence(value.trim(), term))
    .find(value => value && /\p{L}/u.test(value))
  const sentence = reviewSentence(item)
  const listenOnly = !meaning && !sentence
  const type = choices.length < 2 || listenOnly ? 'C' : meaning ? 'A' : 'E'
  const assisted = initialShown || heardHint
  const options = choices.map((label, index) => ({ id: String.fromCharCode(65 + index), label }))
  const selected = options.find(option => option.id === choice)
  const markSpoken = () => { spoke.current = true }

  function submit(value: string) {
    if (answer) return
    const correct = Boolean(value) && (type === 'C' ? isAcceptedSpelling(value, entry ?? term) : value === term)
    setAnswer({ value, correct })
    onAnswer(correct, assisted, type)
  }

  if (answer) {
    const example = sentence || (item.kind === 'saved' ? item.sources[0]?.sentence : item.entry.example)
    return <div className="space-y-4 break-words">
      <StickerCard tone="accent" elevation="flat" className="space-y-2">
        <div role="status">
          <Badge color={answer.correct ? 'green' : 'amber'} variant="soft" radius="full" size="2">
            {answer.correct ? assisted ? '借助提示答对了' : '答对了！' : '跟读一遍，记住这个词'}
          </Badge>
          {!answer.correct && answer.value && <p className="mt-2 text-sm text-[var(--gray-11)]">
            你的答案是 <span lang="en">{answer.value}</span>
          </p>}
          <div className="mt-2 flex items-center gap-3">
            <strong lang="en" className="min-w-0 text-3xl">{term}</strong>
            <SpeakButton prominent entry={entry} word={term} label="听单词" beforeSpeak={markSpoken} />
          </div>
        </div>
        <Meaning item={item} />
      </StickerCard>
      {example && <StickerCard variant="quote" className="flex items-start gap-3">
        <p lang="en" className="min-w-0 flex-1 text-lg leading-relaxed whitespace-pre-line">{highlightedSentence(example, term)}</p>
        <SpeakButton word={example} label="听原句" size="3" beforeSpeak={markSpoken} />
      </StickerCard>}
    </div>
  }

  const prompt = type === 'A' ? '看释义，选出对应的词' : type === 'E' ? '读原句，选出空缺的词'
    : listenOnly ? '听发音，拼出这个词' : '想一想，用字母拼出答案'
  return <div className="space-y-4">
    <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold">
      {retry && <Badge color="violet" variant="soft" radius="full">再试一次</Badge>}
      {prompt}
    </h3>
    <StickerCard tone="accent" elevation="flat" className="space-y-3">
      {!listenOnly && <p className="text-xl leading-relaxed font-bold break-words whitespace-pre-line">
        {meaning || blankSentence(sentence, term)}
      </p>}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <SpeakButton entry={entry} word={term} size="3" label={listenOnly ? '听发音' : '听发音提示'}
            beforeSpeak={() => { markSpoken(); if (!listenOnly) setHeardHint(true) }} />
          <span className="text-sm">{listenOnly ? '听发音' : '发音提示'}</span>
        </div>
        <Button type="button" variant="soft" size="3" onClick={() => setInitialShown(true)}>
          {initialShown ? '首字母 ' + (entry?.preferredSpelling || term).trim()[0] : '看首字母'}
        </Button>
      </div>
    </StickerCard>
    {type === 'C'
      ? <SpellTiles word={term} entry={entry} answered={false} isCorrect={null} onSubmit={submit} buttonStyle="jelly" />
      : <AnswerChoiceGroup label={prompt} optionLang="en" options={options} value={choice}
          onValueChange={setChoice} reserveFeedbackSpace={false} layout={options.length === 3 ? 'grid' : 'list'} />}
    <div className="flex flex-wrap justify-between gap-3">
      <Button type="button" variant="soft" color="gray" size="3" onClick={() => submit('')}>不知道</Button>
      {type !== 'C' && <WordSubmitButton disabled={!selected} onClick={() => selected && submit(selected.label)} />}
    </div>
  </div>
}
