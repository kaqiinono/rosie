'use client'

import Image from 'next/image'
import { createContext, useContext, useState } from 'react'
import { Badge, Button } from '@rosie/ui/themes'
import { BlankSlot, QuizBlankText } from '../components/chars/QuizBlankSentence'
import { StoryAnswer, StoryImage } from './PictureWriting'
import type { WritingStory } from './picture-writing'
import type { ReviewItem } from './types'

type RowProps = { item: ReviewItem; masked: boolean }

export const PrintingStories = createContext(false)

export function PrintedStoryImage({ story }: { story: WritingStory }) {
  // 打印页在屏幕上隐藏，不能等滚动到图片时再加载。
  return <Image src={'/chinese/picture-writing/' + story.slug + '.jpg'} alt={story.alt}
    unoptimized loading="eager" decoding="sync" width={1536} height={1024} className="mx-auto h-auto w-full max-w-[120mm]" />
}

export function PrintedStoryAnswers({ story }: { story: WritingStory }) {
  return <>
    <p><strong>初阶</strong>　<span className="text-teal-800">{story.parts[0]}</span>{story.parts.slice(1).join('')}</p>
    <p><strong>高阶</strong>　<span className="text-teal-800">{story.advanced[0]}</span>{story.advanced.slice(1).join('')}</p>
  </>
}

function StoryNotes({ story, hidden }: { story: WritingStory; hidden: boolean }) {
  const printing = useContext(PrintingStories)
  return <div className="min-w-0 space-y-2">
    {printing ? <PrintedStoryImage story={story} /> : <StoryImage story={story} />}
    <p>{story.prompt}</p>
    <p className="text-sm"><strong>四字词语</strong>　{story.idioms.map(([word]) => word).join('、')}</p>
    <p className="text-sm"><strong>动作词</strong>　{story.actions.join('、')}</p>
    {!hidden && (printing ? <PrintedStoryAnswers story={story} /> : <StoryAnswer story={story} />)}
  </div>
}

function useReveal(masked: boolean) {
  const [shown, setShown] = useState(false)
  const hidden = masked && !shown
  const toggle = masked && <Button size="1" color="teal" variant="soft" className="shrink-0 print:hidden!"
    aria-expanded={shown} onClick={() => setShown(!shown)}>{hidden ? '看答案' : '遮住'}</Button>
  return { hidden, toggle }
}

function Source({ item }: { item: ReviewItem }) {
  return <span className="text-xs font-normal text-text-secondary">
    第 {item.unit} 单元{item.source && item.topic !== 'reading' && ' · ' + item.source}
  </span>
}

function Blank() {
  return <BlankSlot charCount={2} label="填空" />
}

export function LetterRow({ item, masked }: RowProps) {
  const { hidden, toggle } = useReveal(masked)
  const reading = item.topic === 'recognize'
  const [sound, examples] = item.study.split('　')
  return <li className="flex break-inside-avoid items-center gap-2 border-b border-dotted border-kid-line py-1.5">
    <strong className={reading ? 'text-2xl text-sky-900' : 'text-2xl text-rose-900'}>{item.title}</strong>
    <div className="min-w-0 flex-1">
      {reading ? <div className="flex flex-wrap items-baseline gap-x-2">
        {hidden ? <Blank /> : <strong className="text-sky-800">{sound}</strong>}
        <span className="text-sm">{examples}</span>
      </div> : hidden ? <span className="text-sm text-text-secondary">部首 <Blank />　共 <Blank /> 画</span> : <>
        <p>{item.study}</p>
        <p className="text-sm leading-6 text-text-secondary">{item.tip}</p>
      </>}
    </div>
    {toggle}
  </li>
}

// 按教材语境配对，保留“得”“漂”等三种读音。组内同字只排一个字头。
export function PronunciationRow({ items, masked }: { items: ReviewItem[]; masked: boolean }) {
  const { hidden, toggle } = useReveal(masked)
  const words = new Map<string, string[]>()
  for (const item of items) {
    for (const part of item.study.split('　')) {
      const match = part.match(/^(.+)（([^（）]+)）$/)
      if (!match) return <>{items.map(row => <HandbookRow key={row.id} item={row} masked={masked} />)}</>
      const [, word, sound] = match
      const list = words.get(sound) ?? []
      if (!list.includes(word)) list.push(word)
      words.set(sound, list)
    }
  }
  return <li className="flex break-inside-avoid items-start gap-3 py-2">
    <strong className="text-2xl text-sky-900">{items[0].title}</strong>
    <div className="grid min-w-0 flex-1 gap-x-4 md:grid-cols-2 print:grid-cols-2">
      <div className="flex flex-wrap items-baseline gap-x-5">
        {[...words].map(([sound, examples]) => <span key={sound}>
          {hidden ? <Blank /> : <strong className="text-sky-800">{sound}</strong>}　{examples.join('、')}
        </span>)}
      </div>
      {!hidden && <div className="text-sm leading-6 text-text-secondary">
        {items.map(item => <p key={item.id}>{item.tip} <Source item={item} /></p>)}
      </div>}
    </div>
    {toggle}
  </li>
}

function Quantities({ study, hidden }: { study: string; hidden: boolean }) {
  return <div className="grid grid-cols-2 gap-x-2 sm:grid-cols-4 print:grid-cols-4">
    {study.split('、').map(example => {
      // “一条条龙船”“一串串花炮”要连两个量词一起遮。
      const end = example[1] === example[2] ? 3 : 2
      return <span key={example}>一<strong className="text-lg text-teal-800">
        {hidden ? <Blank /> : example.slice(1, end)}
      </strong>{example.slice(end)}</span>
    })}
  </div>
}

// 遮住关联词时仍能从两件事的关系判断该怎么说。例句、答案和讲解均沿用当前题。
const relations: Record<string, string> = {
  '有时候……有时候……': '分不同时间',
  '只要……就……': '条件够了',
  '只要……就……，补条件': '补一个条件',
  '如果……就……': '假设和打算',
  '要是……就……': '假设和结果',
  '一边……一边……': '同时做两件事',
  '一边……一边……，合两句': '同时做，合成一句',
  '一边……一边……，改错': '分清同时和先后',
  '无论……都……': '结果相同',
  '无论是……还是……都……，合句': '不同情况合成一句',
  '因为……所以……': '先原因，后结果',
  '先说结果，再说原因': '先结果，后原因',
  '读后解释原因': '回答为什么',
  '但是、可是、却': '意思转了弯',
  '一……就……': '两件事紧接着发生',
  '每当……就……': '每次都发生',
  '于是': '接下来怎么做',
  '虽然……但是……': '换一面看',
  '只有……才……': '少了这个条件不行',
}

function Example({ item }: { item: ReviewItem }) {
  return <details className="text-sm leading-6">
    <summary className="cursor-pointer font-bold text-teal-800 print:hidden">看例题和答案</summary>
    <p className="whitespace-pre-line"><QuizBlankText display={item.prompt} /></p>
    <p className="whitespace-pre-wrap text-teal-900">{item.answer}</p>
  </details>
}

function Question({ item }: { item: ReviewItem }) {
  // 题库固定把答案放在首项。手册采用稳定顺序，方便同一份清单打印和逐项核对。
  const choices = item.choices ?? []
  const start = choices.length ? item.prompt.length % choices.length : 0
  return <>
    <p className="whitespace-pre-line"><QuizBlankText display={item.prompt} /></p>
    {!!choices.length && <ol className="flex flex-wrap gap-x-4 text-sm text-text-secondary">
      {[...choices.slice(start), ...choices.slice(0, start)].map((text, i) =>
        <li key={text}>{String.fromCharCode(65 + i)}. {text}</li>)}
    </ol>}
  </>
}

export function HandbookRow({ item, masked }: RowProps) {
  const { hidden, toggle } = useReveal(masked)
  const { topic, group, title, tip, study } = item
  const recite = topic === 'recite'
  const quantity = group === '量词搭配'
  const relation = group === '关联词' && relations[title]
  const extended = topic === 'reading' || topic === 'expression' || topic === 'text'
  const showQuestion = !recite && !quantity && (extended || masked)
  return <li className="grid break-inside-avoid gap-x-5 gap-y-1 py-3 md:grid-cols-[minmax(9rem,23%)_1fr] print:grid-cols-[10rem_1fr] print:py-2">
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {relation && <strong className="text-orange-900">{relation}</strong>}
        {item.priority === 'extra' && <Badge color="violet">选练</Badge>}
        {toggle}
      </div>
      {(!hidden || quantity || extended) && <h4 className={relation ? 'font-bold text-teal-800' : 'font-bold'}>{title}</h4>}
      <Source item={item} />
    </div>
    {item.story ? <StoryNotes story={item.story} hidden={hidden} /> : <div className="min-w-0 space-y-1">
      {item.passage && topic !== 'reading' && <p className="whitespace-pre-wrap text-text-secondary">{item.passage}</p>}
      {quantity && <Quantities study={study} hidden={hidden} />}
      {recite && hidden && <p><QuizBlankText display={item.prompt} /></p>}
      {showQuestion && <Question item={item} />}
      {!hidden && <>
        {!quantity && <p className={recite
          ? 'text-lg leading-8 whitespace-pre-line text-violet-950 print:text-base'
          : extended ? 'font-bold whitespace-pre-line' : 'whitespace-pre-line'}>{study}</p>}
        {showQuestion && item.answer !== study &&
          <p className="whitespace-pre-wrap text-teal-900"><strong>参考</strong>　{item.answer}</p>}
        <p className="text-sm leading-6 text-text-secondary">{tip}</p>
        {!recite && !extended && !masked && <Example item={item} />}
      </>}
    </div>}
  </li>
}
