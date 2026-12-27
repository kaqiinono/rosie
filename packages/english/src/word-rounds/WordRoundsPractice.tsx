'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { useAuth, type WordEntry } from '@rosie/core'
import { FormSelect, StickerCard } from '@rosie/ui'
import { Button, Checkbox } from '@rosie/ui/themes'
import { useWordsContext } from '../WordsContext'
import PhonicsWord from '../components/words/PhonicsWord'
import type { WordRoundsPracticeType } from '../components/words/PracticeSetup'
import SpeakButton from '../components/words/SpeakButton'
import SpellTiles, { type SpellButtonStyle } from '../components/words/SpellTiles'
import { ExerciseView } from '../grammar/components/ExerciseView'
import type { GrammarExerciseGroup } from '../grammar/types'
import { useWordData } from '../hooks/useWordData'
import { acceptedSpellings, getOrderedLessons, isAcceptedSpelling, normalizeSpelling } from '../utils/english-helpers'
import { rememberPhonicsGap, schedulePhonicsGaps, type PhonicsGap } from './phonics-gap'
import { wordGapSource } from '../utils/planQuestionMaterials'
import { createExampleQuestionPicker, hasExampleQuestion } from './example-question'
import { dictationWords } from './dictation-scope'

type GapPrompt = { lesson: string; kind: 'gap'; word: WordEntry; answer: string; gaps: PhonicsGap[] }
type DictationQuestion = { lesson: string; kind: 'spelling'; word: WordEntry }
type WordPrompt = GapPrompt | DictationQuestion
type WordQuestion = (GapPrompt & { gap: PhonicsGap }) | DictationQuestion

type Session =
  | { kind: 'words'; questions: WordPrompt[] }
  | { kind: 'extensions'; groups: GrammarExerciseGroup[] }

const lessonLabel = (word: { unit: string; lesson: string }) => `${word.unit} · ${word.lesson}`

function findGapPrompts(words: WordEntry[]): GapPrompt[] {
  const seen = new Set<string>()
  return words.flatMap(word => {
    const source = wordGapSource(word)
    if (!source?.gaps.length) return []
    const key = JSON.stringify([word.stage, word.unit, word.lesson, normalizeSpelling(source.answer)])
    if (seen.has(key)) return []
    seen.add(key)
    return [{ lesson: lessonLabel(word), kind: 'gap' as const, word, ...source }]
  })
}

function spellingPrompts(words: WordEntry[]): DictationQuestion[] {
  return words.filter(word => word.explanation?.trim() || word.chineseDef?.trim())
    .map(word => ({ lesson: lessonLabel(word), kind: 'spelling', word }))
}

const ignoreGroupResult = () => undefined

function extensionGroups(words: WordEntry[], vocabulary: WordEntry[]): GrammarExerciseGroup[] {
  const pick = createExampleQuestionPicker(vocabulary, Date.now())
  const groups = new Map<string, GrammarExerciseGroup>()
  words.forEach((word, index) => {
    const question = pick(word, index)
    if (!question) return
    const section = lessonLabel(word)
    const group: GrammarExerciseGroup = groups.get(section) ?? {
      section, instruction: '根据词义，选出原例句中缺少的词。', items: [],
    }
    group.items.push({
      number: group.items.length + 1, type: 'multiple_choice',
      prompt: question.clue ? `${question.prompt}（${question.clue}）` : question.prompt,
      options: question.options, answer: question.answer,
      acceptedAnswerSets: [[question.answer]], preserveChoiceBlanks: true,
    })
    groups.set(section, group)
  })
  return [...groups.values()]
}

export interface ScopedWordRoundsPracticeProps {
  type: WordRoundsPracticeType
  includeSpelling: boolean
  buttonStyle: SpellButtonStyle
  words: WordEntry[]
  vocabulary: WordEntry[]
  wholeLessons?: boolean
  onClose: () => void
}

export function ScopedWordRoundsPractice({
  type, includeSpelling, buttonStyle, words, vocabulary, wholeLessons = false, onClose,
}: ScopedWordRoundsPracticeProps) {
  const [session] = useState<Session>(() => type === 'extensions'
    ? { kind: 'extensions', groups: extensionGroups(words, vocabulary) }
    : { kind: 'words', questions: [...findGapPrompts(words),
      ...(includeSpelling ? spellingPrompts(dictationWords(words, vocabulary, wholeLessons)) : [])] })
  const hasQuestions = session.kind === 'words' ? session.questions.length > 0 : session.groups.length > 0
  const hasGaps = session.kind === 'words' && session.questions.some((question) => question.kind === 'gap')
  const hasSpelling = session.kind === 'words' && session.questions.some((question) => question.kind === 'spelling')

  return (
    <section className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-[var(--gray-12)]">{type === 'gap' ? '单词挖空' : '扩展填空'}</h1>
        <Button type="button" color="gray" variant="soft" onClick={onClose}>返回练习设置</Button>
      </div>
      {!hasQuestions && <p role="status">{type === 'gap' ? '当前范围暂无可练的拼读挖空。' : '当前范围没有含目标词或其词形的例句。'}</p>}
      {hasSpelling && !hasGaps && <p role="status">当前范围暂无可练的拼读组合，本轮练习完整默写。</p>}
      {hasQuestions && includeSpelling && !hasSpelling && <p role="status">当前范围没有可用于完整默写的词条释义，本轮练习单词挖空。</p>}
      {hasQuestions && <SessionBody session={session} buttonStyle={buttonStyle} />}
    </section>
  )
}

function SessionBody({ session, buttonStyle }: { session: Session; buttonStyle: SpellButtonStyle }) {
  if (session.kind === 'words') return <SpellingSession prompts={session.questions} buttonStyle={buttonStyle} />
  return (
    <ExerciseView
      groups={session.groups}
      isAdmin={false}
      pageImages={[]}
      onGroupResult={ignoreGroupResult}
      onPreviewFigure={ignoreGroupResult}
    />
  )
}

export default function WordRoundsPracticePage({ stage }: { stage: string }) {
  const { user } = useAuth()
  const { practiceButtonStyle } = useWordsContext()
  const { vocab, isLoading, error } = useWordData(user, { stage })
  const [lessonKey, setLessonKey] = useState('')
  const [includeGaps, setIncludeGaps] = useState(true)
  const [includeSpelling, setIncludeSpelling] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const lessonOptions = useMemo(() => getOrderedLessons(vocab).sort((a, b) =>
    a.unit.localeCompare(b.unit, 'en', { numeric: true }) || a.lesson.localeCompare(b.lesson, 'en', { numeric: true }))
    .map(item => ({ value: JSON.stringify([item.unit, item.lesson]), label: lessonLabel(item) })), [vocab])
  const selectedLesson = lessonOptions.find(option => option.value === lessonKey) ?? lessonOptions[0]
  const words = useMemo(() => vocab.filter(word =>
    JSON.stringify([word.unit, word.lesson]) === selectedLesson?.value), [vocab, selectedLesson])
  const gapPrompts = useMemo(() => includeGaps ? findGapPrompts(words) : [], [includeGaps, words])
  const spellingWords = useMemo(() => includeSpelling ? spellingPrompts(dictationWords(words, vocab, true)) : [], [includeSpelling, words, vocab])
  const extensionCount = useMemo(() => words.filter(hasExampleQuestion).length, [words])
  const spellingPending = isLoading
  const spellingCount = gapPrompts.length + spellingWords.length

  function startWords() {
    if (!spellingPending && spellingCount) setSession({ kind: 'words', questions: [...gapPrompts, ...spellingWords] })
  }

  function startExtensions() {
    if (!isLoading && extensionCount) setSession({ kind: 'extensions', groups: extensionGroups(words, vocab) })
  }

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-[var(--gray-12)]">厚海 {stage} 专项</h1>
        {session ? (
          <Button type="button" color="gray" variant="soft" onClick={() => setSession(null)}>返回选课</Button>
        ) : (
          <Button asChild color="gray" variant="soft">
            <Link href="/english/words/practice">单词练习</Link>
          </Button>
        )}
      </div>

      {session ? (
        <>
          <p className="font-semibold text-[var(--gray-11)]">{selectedLesson?.label}</p>
          <SessionBody session={session} buttonStyle={practiceButtonStyle} />
        </>
      ) : (
        <>
          <FormSelect
            ariaLabel={`选择厚海 ${stage} 课文`}
            value={selectedLesson?.value ?? ''}
            options={lessonOptions}
            onValueChange={setLessonKey}
            size="3"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <StickerCard tone="white" className="space-y-4">
              <h2 className="text-xl font-black text-text-primary">第 2 轮 · 拼写</h2>
              <div className="flex flex-wrap gap-x-5 gap-y-3">
                <label className="flex items-center gap-2 font-semibold">
                  <Checkbox checked={includeGaps} onCheckedChange={(checked) => setIncludeGaps(checked === true)} />
                  单词挖空
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <Checkbox checked={includeSpelling} onCheckedChange={(checked) => setIncludeSpelling(checked === true)} />
                  完整默写
                </label>
              </div>
              {!spellingPending && Boolean(error) && spellingCount === 0 && (
                <p role="status" className="text-sm text-text-secondary">
                  词库暂时加载失败。
                </p>
              )}
              {!spellingPending && !error && includeGaps && gapPrompts.length === 0 && (
                <p role="status" className="text-sm text-text-secondary">本课暂无可练的拼读组合，可选完整默写。</p>
              )}
              {!spellingPending && !error && includeSpelling && spellingWords.length === 0 && (
                <p role="status" className="text-sm text-text-secondary">本课暂无可用于完整默写的词条释义。</p>
              )}
              <Button
                type="button"
                loading={spellingPending}
                disabled={spellingCount === 0}
                onClick={startWords}
              >
                开始拼写 · {spellingCount} 题
              </Button>
            </StickerCard>
            <StickerCard tone="white" className="space-y-4">
              <h2 className="text-xl font-black text-text-primary">第 3 轮 · 扩展填空</h2>
              {!isLoading && !error && !extensionCount && <p className="text-sm text-text-secondary">本课没有含目标词或其词形的例句。</p>}
              <Button type="button" loading={isLoading} disabled={!extensionCount || isLoading} onClick={startExtensions}>
                开始句子选词 · {extensionCount} 题
              </Button>
            </StickerCard>
          </div>
        </>
      )}
    </main>
  )
}

function makeWordQuestions(prompts: WordPrompt[], userId: string | undefined): WordQuestion[] {
  const gaps = schedulePhonicsGaps(prompts.filter((prompt) => prompt.kind === 'gap'), userId)
  return prompts.flatMap<WordQuestion>((prompt) => {
    if (prompt.kind === 'spelling') return [prompt]
    const gap = gaps.get(prompt)
    return gap ? [{ ...prompt, gap }] : []
  })
}

function SpellingSession({ prompts, buttonStyle }: { prompts: WordPrompt[]; buttonStyle: SpellButtonStyle }) {
  const { user } = useAuth()
  const userId = user?.id
  const [questions, setQuestions] = useState(() => makeWordQuestions(prompts, userId))
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<boolean[]>([])
  const question = questions[index]
  const result = results[index] ?? null

  useEffect(() => {
    if (!result) return
    const timer = window.setTimeout(() => setIndex(index + 1), 500)
    return () => window.clearTimeout(timer)
  }, [index, result])

  useEffect(() => {
    if (question?.kind === 'gap' && userId) rememberPhonicsGap(userId, question.answer, question.gap)
  }, [question, userId])

  if (!question) {
    return (
      <StickerCard tone="white" className="space-y-3 text-text-primary">
        <p role="status" className="text-xl font-black">答对 {results.filter(Boolean).length} / {questions.length} 题</p>
        <Button
          type="button"
          onClick={() => {
            setQuestions(makeWordQuestions(prompts, userId))
            setIndex(0)
            setResults([])
          }}
        >
          再练一遍
        </Button>
      </StickerCard>
    )
  }

  const gap = question.kind === 'gap' ? question.gap : undefined
  const { word } = question
  const answer = question.kind === 'gap'
    ? question.answer
    : acceptedSpellings(question.word).find((spelling) => !/[()]/.test(spelling)) ?? question.word.word

  function submit(value: string) {
    const correct = gap ? value === answer : isAcceptedSpelling(value, word)
    setResults((previous) => previous.length === index ? [...previous, correct] : previous)
  }

  return (
    <StickerCard as="section" tone="accent" className="space-y-4" aria-label={gap ? '单词挖空' : '完整默写'}>
      <div className="flex flex-wrap justify-between gap-2 font-semibold text-[var(--gray-11)]">
        <span>{question.lesson} · {gap ? '单词挖空' : '完整默写'}</span>
        <span aria-live="polite">{index + 1} / {questions.length}</span>
      </div>
      {gap && (
        <div className="flex items-center justify-center gap-2 font-semibold text-[var(--gray-12)]">
          {gap.kind === 'vowels' ? '补上所有缺失的元音' : gap.kind === 'letter' ? '补上缺失的字母' : '补上缺失的拼写组合'}
          <SpeakButton entry={word} word={answer} label="听单词" />
        </div>
      )}
      {(word.explanation || word.chineseDef) && (
        <p lang={word.explanation ? 'en' : undefined} className="text-center text-xl font-bold text-[var(--gray-12)]">
          {word.explanation || word.chineseDef}
        </p>
      )}
      <SpellTiles
        key={index}
        word={gap ? answer : word.word}
        entry={gap ? undefined : word}
        letterGap={gap}
        buttonStyle={buttonStyle}
        onSubmit={submit}
        answered={result !== null}
        isCorrect={result}
        attempt={result === null ? 'first' : 'done'}
      />
      {gap && result !== null && (
        <p role="status" className="text-center text-[var(--gray-12)]">
          {result ? '答对了' : '正确拼写'}{' '}
          <PhonicsWord text={answer} syllables={word.syllables} ipa={word.ipa} className="text-xl font-black" />
        </p>
      )}
      {!gap && result === false && <p role="status" className="text-center text-[var(--gray-12)]">正确拼写为 <strong lang="en">{answer}</strong></p>}
      {result !== null && (
        <div className="flex justify-end">
          <Button type="button" onClick={() => setIndex(index + 1)}>
            {index + 1 === questions.length ? '查看结果' : '下一题'}
          </Button>
        </div>
      )}
    </StickerCard>
  )
}
