'use client'

import { useState } from 'react'
import { InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button, TextArea } from '@rosie/ui/themes'
import { OptionalWritingHint, useWritingOptions, WritingOptionsButton } from '../writing-options'
import { topics, type ReviewItem } from './types'
import { PictureStory } from './PictureStory'
import { StoryPrompt, StoryAnswer } from './PictureWriting'
import type { Result } from './useReviewProgress'

function shuffled(values: string[]) {
  const copy = [...values]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function OptionalBox({ char, pinyin, reading, disabled }: {
  char: string; pinyin: string; reading: boolean; disabled: boolean
}) {
  const { autoSkip, allowChallenge, showMarks } = useWritingOptions()
  const [shown, setShown] = useState(false)
  const visible = reading || autoSkip || shown
  return <StickerCard tone="paper" elevation="flat" className="flex h-full flex-col items-center justify-center gap-3 px-1!">
    {showMarks && <Badge color="violet">{reading ? '认读' : visible ? '已给出' : '选写'}</Badge>}
    {visible && <strong className="text-5xl">{char}</strong>}
    <div className="flex flex-wrap justify-center gap-2">
      <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} onReveal={() => setShown(true)} />
      {allowChallenge && <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} challengeOnly />}
      {!visible && <Button color="gray" variant="soft" disabled={disabled} onClick={() => setShown(true)}>跳过</Button>}
    </div>
  </StickerCard>
}

function WritingBoxes({ item, locked }: { item: ReviewItem; locked: boolean }) {
  const [ink, setInk] = useState<Record<number, readonly HandwritingStroke[]>>({})
  const [drawing, setDrawing] = useState<number | null>(null)
  const characters = Array.from(item.dailySyllables ? item.title : item.answer)
  return <div className={characters.length === 1 ? 'mx-auto max-w-64' : 'mx-auto grid max-w-xl grid-cols-2 gap-3'}>
    {characters.map((char, i) => <div key={i} className="flex min-w-0 flex-col gap-2">
      {item.dailySyllables && <span className="text-center text-xl font-bold">{item.dailySyllables[i]}</span>}
      {item.dailySyllables && item.outside?.includes(char)
        ? <OptionalBox char={char} pinyin={item.dailySyllables[i]} reading={!item.ink || locked} disabled={drawing !== null} />
        : <InlineHandwritingPad fullWidth crossGuides compactTools
            canvasSize={{ width: 1000, height: 1000 }} maxStrokes={64} label={`第${i + 1}个字`}
            readOnly={locked || (drawing !== null && drawing !== i)} strokes={ink[i] ?? []}
            onDrawingChange={active => setDrawing(prev => active ? i : prev === i ? null : prev)}
            onChange={value => setInk(prev => ({ ...prev, [i]: value }))} />}
    </div>)}
  </div>
}

export function ReviewPractice({ item, saving, remaining, onMark }: {
  item: ReviewItem
  saving: boolean
  remaining: number
  onMark: (result: Result) => void
}) {
  const [choices] = useState(() => shuffled(item.choices ?? []))
  const [picked, setPicked] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [draft, setDraft] = useState('')
  const { showMarks } = useWritingOptions()
  const readOnlyWord = !!item.dailySyllables && !item.ink
  const choice = !!choices.length
  const correct = picked === item.answer
  return <div className="mx-auto max-w-2xl space-y-4 pb-4">
    <div className="flex flex-wrap items-center gap-2">
      <Badge size="2" color="teal">{topics[item.topic][0]}</Badge>
      {item.unit > 0 && <Badge size="2" color="gray">第 {item.unit} 单元</Badge>}
      {item.priority === 'extra' && <Badge color="violet">选练</Badge>}
      {item.frequent && <Badge color="orange">样题复现</Badge>}
      {item.outside && !item.dailySyllables && showMarks && <Badge color="orange">只补一个字</Badge>}
      {item.outside && <WritingOptionsButton />}
      <span className="ml-auto text-sm text-text-secondary">还剩 {remaining} 题</span>
    </div>
    {(item.topic === 'text' || item.topic === 'expression') && <p className="font-bold">{item.title}</p>}
    {item.topic === 'reading' && <p className="font-bold">{item.group}</p>}
    {item.id === 'picture-story' && <PictureStory />}
    {item.passage && <StickerCard tone="paper" elevation="flat" className="text-lg leading-9 whitespace-pre-line">{item.passage}</StickerCard>}
    {item.story ? <StoryPrompt story={item.story} /> :
      <h3 className="text-xl leading-relaxed font-black whitespace-pre-line sm:text-2xl">{item.prompt}</h3>}
    {item.dailySyllables && <p className="text-text-secondary">
      {readOnlyWord ? '读一读这个词，今天不用写。' : '只核对手写格里的字，其他字可以跳过。'}
      <span className="block text-sm">{item.source}</span>
    </p>}
    {item.outside && !item.dailySyllables && <div className="flex flex-wrap items-center gap-2">
      {[...item.outside].map(char => <div key={char} className="flex items-center gap-2">
        <strong>{char}</strong><OptionalWritingHint char={char} word={item.title} />
        <OptionalWritingHint char={char} word={item.title} challengeOnly />
      </div>)}
    </div>}
    {(item.ink || item.dailySyllables) && <WritingBoxes item={item} locked={revealed} />}
    {item.write && <TextArea size="3" rows={item.story ? 7 : 5}
      placeholder={item.story ? '开头空两格。写成一个自然段，也可以写在纸上。' : '在这里写，也可以写在纸上。'} aria-label="我的写话"
      readOnly={revealed} value={draft} onChange={e => setDraft(e.target.value)} />}
    {choice && <div className="grid gap-3">
      {choices.map(value => <Button key={value} size="3" className="h-auto! min-h-12 justify-start! py-3! text-left whitespace-normal!"
        color={revealed && value === item.answer ? 'green' : picked === value ? 'red' : 'orange'}
        variant={revealed && (value === picked || value === item.answer) ? 'solid' : 'soft'}
        aria-pressed={picked === value} aria-disabled={revealed} onClick={() => {
          if (!revealed) { setPicked(value); setRevealed(true) }
        }}>{value}</Button>)}
    </div>}
    {readOnlyWord && <Button size="3" disabled={saving} color="teal" onClick={() => onMark('self')}>
      读好了 · {remaining === 1 ? '完成' : '下一题'}
    </Button>}
    {!revealed && !choice && !readOnlyWord && <div className="space-y-3">
      {(item.ink || item.write) && <p className="text-sm text-text-secondary">可以在纸上写。这里只保存自评结果，笔迹和草稿留在当前题。</p>}
      <Button size="3" color="orange" onClick={() => setRevealed(true)}>
        {item.story ? '写好了，看范文' : item.topic === 'recite' ? '背好了，对照原文' : item.ink || item.write ? '写好了，对照答案' : '说好了，对照答案'}
      </Button>
    </div>}
    {revealed && <div className="space-y-4" aria-live="polite">
      <StickerCard tone={choice && !correct ? 'warning' : 'mint'} elevation="flat" className="space-y-2">
        {item.story ? <StoryAnswer story={item.story} /> : <>
          <h4 className="font-black">{choice ? correct ? '选对了' : '再看一遍' : item.dailySyllables ? '只核对手写格' : '参考答案'}</h4>
          <p className={item.ink ? 'text-4xl font-black tracking-widest' : 'text-lg leading-8 whitespace-pre-line'}>
            {item.dailySyllables ? [...item.title].map((c, i) =>
              <span key={i} className={item.outside?.includes(c) ? 'font-normal text-text-secondary' : 'text-teal-800 underline underline-offset-8'}>{c}</span>
            ) : item.answer}
          </p>
          {item.study !== item.answer && item.topic !== 'recite' && <p className="leading-7 whitespace-pre-line">{item.study}</p>}
          <p className="leading-7 text-text-secondary">{item.tip}</p>
        </>}
      </StickerCard>
      <div className="flex flex-wrap gap-3">
        {choice
          ? <Button size="3" disabled={saving} onClick={() => onMark(correct ? 'correct' : 'weak')}>
              {correct ? '答对' : '记入薄弱项'} · {remaining === 1 ? '完成' : '下一题'}
            </Button>
          : <>
            <Button size="3" color="teal" disabled={saving} onClick={() => onMark('self')}>自己核对 · 会了</Button>
            <Button size="3" color="orange" variant="soft" disabled={saving} onClick={() => onMark('weak')}>还要练</Button>
          </>}
      </div>
    </div>}
  </div>
}
