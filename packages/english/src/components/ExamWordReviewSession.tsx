'use client'

import { useEffect, useRef, useState } from 'react'
import type { WordEntry } from '@rosie/core'
import { AnswerChoiceGroup, StickerCard } from '@rosie/ui'
import { Badge, Button, Flex, Spinner, Text } from '@rosie/ui/themes'
import SpellTiles from './words/SpellTiles'
import WordSubmitButton from './words/WordSubmitButton'

type Progress = { attempts: number; helpClicks: number; lastAnswer: string | null; lastCorrect: boolean | null }
export type ExamWordReviewSessionProps = {
  word: WordEntry
  phase: 'meaning' | 'spelling'
  options: readonly { id: string; label: string }[]
  progress: Progress
  position: number
  total: number
  busy: boolean
  onAnswer: (answer: string) => void
  onHelp: () => void
  onRetry: () => void
  onNext: () => void
}
/** Controlled practice only. The application supplies server verdicts and saves evidence. */
export function ExamWordReviewSession({ word, phase, options, progress, position, total, busy, onAnswer, onHelp, onRetry, onNext }: ExamWordReviewSessionProps) {
  const submitted = useRef(false)
  const [choice, setChoice] = useState('')
  function submit(value: string) {
    if (busy || answered) return
    submitted.current = true
    onAnswer(value)
  }
  function next() {
    submitted.current = false
    onNext()
  }
  useEffect(() => {
    if (phase !== 'meaning' || busy || !progress.lastCorrect || !submitted.current) return
    const timer = window.setTimeout(() => {
      if (!submitted.current) return
      submitted.current = false
      onNext()
    }, 500)
    return () => window.clearTimeout(timer)
  }, [phase, busy, progress.lastCorrect, onNext])
  const answered = progress.lastCorrect !== null
  return <StickerCard as="section" size="lg"><Flex direction="column" gap="5">
    <Flex justify="between" gap="3" wrap="wrap"><Badge radius="full">第 {position} / {total} 项</Badge><Badge radius="full" variant="soft">{phase === 'meaning' ? '看单词选释义' : '看释义拼单词'}</Badge></Flex>
    <Text size="6" weight="bold" lang={phase === 'meaning' ? 'en' : undefined}>{phase === 'meaning' ? word.word : word.explanation}</Text>
    {phase === 'meaning' ? <AnswerChoiceGroup options={options} value={progress.lastAnswer ?? choice} onValueChange={setChoice} disabled={busy || answered} readOnly={answered} label="选择这个词的释义" />
      : answered ? <Text>你的拼写：{progress.lastAnswer}</Text> : <SpellTiles key={`${word.id}:${progress.attempts}`} word={word.word} onSubmit={submit} answered={busy} isCorrect={null} buttonStyle="jelly" />}
    {busy && <Flex align="center" gap="2" role="status"><Spinner /><Text size="2">正在保存…</Text></Flex>}
    {answered && <Text role="status">{progress.lastCorrect ? '答对了！' : '再想一想，可以查看词卡后重试。'}</Text>}
    <Flex gap="3" wrap="wrap">
      {!answered && <Button variant="soft" size="3" disabled={busy} onClick={onHelp}>查看词卡</Button>}
      {!answered && phase === 'meaning' && <WordSubmitButton disabled={busy || !choice} onClick={() => submit(choice)} />}
      {progress.lastCorrect === false && <Button size="3" disabled={busy} onClick={() => { setChoice(''); onRetry() }}>再试一次</Button>}
      {progress.lastCorrect === true && <Button size="3" loading={busy} onClick={next}>{position === total ? '保存并完成补练' : '下一题'}</Button>}
    </Flex>
    <Text size="2" color="gray">已求助 {progress.helpClicks} 次 · 已重试 {Math.max(0, progress.attempts - 1)} 次</Text>
  </Flex></StickerCard>
}
