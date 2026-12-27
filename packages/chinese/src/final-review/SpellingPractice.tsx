'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Star, StickerCard, Undo2 } from '@rosie/ui'
import { Badge, Button, IconButton } from '@rosie/ui/themes'
import { markSyllable } from './pinyinSpelling'
import { SpellingScene } from './SpellingScene'
import {
  complete, gradeSpelling, initialSpelling, lettersOf, spellingRows, type Entry, type SpellingRow,
} from './spellingDraft'
import type { ReviewItem } from './types'
import { useReviewDraft } from './useReviewDraft'

const tones = ['一声', '二声', '三声', '四声', '轻声']
const strokes = ['M3 10H21', 'M4 15L20 5', 'M3 6L12 14L21 6', 'M4 5L20 15']

type Props = {
  autoAdvance?: boolean
  item: ReviewItem
  spelling: NonNullable<ReviewItem['spelling']>
  saving: boolean
  completed?: number
  remaining: number
  draftKey?: string
  knowledge: ReactNode
  onMark: (result: 'correct' | 'wrong') => void
  onContinue?: () => void
}

function Context({ text, word, index }: { text: string; word: string; index: number }) {
  const at = text.indexOf(word)
  if (at < 0) return <p className="text-center text-text-secondary">按本课识字表的读音拼一拼</p>
  const position = at + index
  return <p className="text-center text-lg font-bold leading-7">
    {text.slice(0, position)}
    <strong className="text-orange-800 underline decoration-orange-400 decoration-2 underline-offset-4">{text[position]}</strong>
    {text.slice(position + 1)}
  </p>
}

function Keyboard({ row, entry, change }: { row: SpellingRow; entry: Entry; change: (value: Entry) => void }) {
  const { picks, tone } = entry
  const letters = lettersOf(row, entry)
  const marked = markSyllable(letters, tone)
  const empty = letters.indexOf(' ')
  const compact = letters.length > 4
  const back = <IconButton type="button" color="gray" size="3" variant="ghost" m="0"
    aria-label="退格" disabled={!picks.length} onClick={() => change({ tone, picks: picks.slice(0, -1) })}>
    <span className="flex flex-col items-center gap-0.5 text-xs"><Undo2 size={19} aria-hidden />退格</span>
  </IconButton>
  return <>
    <div role="group" aria-label="拼音格" data-count={letters.length} className="cn-spelling-slots relative flex items-center justify-center gap-1.5">
      {[...marked].map((letter, slot) => letter === ' '
        ? <StickerCard key={slot} size="none" elevation="flat" variant="dashed" radius="md"
            tone={empty === slot ? 'peach' : 'paper'}
            className={`grid place-items-center ${compact ? 'size-10' : 'size-12'}`}>
            <span className={`mt-5 h-1 w-5 rounded-full ${empty === slot ? 'bg-orange-500' : 'bg-kid-line'}`} />
          </StickerCard>
        : <IconButton key={slot} type="button" size={compact ? '3' : '4'} variant="soft" color="orange" radius="large"
            aria-label={`撤回第${slot + 1}格 ${letter}`}
            onClick={() => change({ tone, picks: picks.filter(p => p.slot !== slot) })}>
            <span className="text-3xl font-bold">{letter}</span>
          </IconButton>)}
      {!compact && <div className="absolute right-0">{back}</div>}
      <span className="sr-only" role="status">{marked}，{tones[tone - 1] ?? '未选声调'}</span>
    </div>
    <div className="space-y-2">
      <div className="flex items-center gap-2 font-bold">
        <Badge color="orange" radius="full">1</Badge>拼字母
        <span className="ml-auto text-xs font-normal text-text-secondary">点已填的字母可撤回</span>
        {compact && back}
      </div>
      <div className="cn-spelling-keys" data-count={row.keys.length} role="group" aria-label="备选字母">
        {row.keys.map((letter, key) => {
          const taken = picks.some(p => p.key === key)
          return <Button type="button" key={key} size="4" variant={taken ? 'soft' : 'surface'}
            color="gray" highContrast radius="large" aria-label={taken ? letter + ' 已选' : letter}
            disabled={taken || empty < 0} onClick={() => change({ tone, picks: [...picks, { key, slot: empty }] })}>
            <span className="shrink-0 text-2xl font-bold">{taken ? '·' : letter}</span>
          </Button>
        })}
      </div>
    </div>
    <div className="space-y-2">
      <div className="flex items-center gap-2 font-bold"><Badge color="orange" radius="full">2</Badge>选声调</div>
      <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="声调">
        {tones.map((name, i) => <Button key={name} type="button" size="4" radius="large"
          variant={tone === i + 1 ? 'solid' : 'surface'} color={tone === i + 1 ? 'orange' : 'gray'}
          aria-pressed={tone === i + 1} onClick={() => change({ picks, tone: i + 1 })}>
          <span className="flex shrink-0 flex-col items-center text-xs font-bold">
            <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
              {i === 4 ? <circle cx="12" cy="10" r="3.4" fill="currentColor" /> :
                <path d={strokes[i]} stroke="currentColor" fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
            {name}
          </span>
        </Button>)}
      </div>
    </div>
  </>
}

function Feedback({ rows, entries }: { rows: SpellingRow[]; entries: Entry[] }) {
  const checks = gradeSpelling(rows, entries)
  const correct = checks.every(c => c.lettersOK && c.toneOK)
  return <div className="space-y-3 text-center" role="status">
    <h3 className={`flex items-center justify-center gap-2 text-xl font-black ${correct ? 'text-teal-800' : 'text-orange-800'}`}>
      {correct ? <><Star size={24} className="fill-amber-300 text-amber-600" aria-hidden />拼对啦！</>
        : checks.every(c => c.lettersOK) ? '再看看声调' : checks.every(c => c.toneOK) ? '再看看字母' : '一起对一对'}
    </h3>
    {rows.map((row, i) => {
      const { lettersOK, toneOK } = checks[i]
      const mine = entries[i]
      const letters = lettersOf(row, mine)
      const { expected } = row
      return <div className="space-y-2" key={i}>
        {rows.length > 1 && <p className="font-bold">第 {i + 1} 个字 · {row.char}</p>}
        <div className="flex flex-wrap gap-2">
          {(!lettersOK || !toneOK) && <StickerCard variant="soft" tone="danger" size="sm" className="min-w-28 flex-1">
            <p className="text-sm text-rose-800">你的答案 · {tones[mine.tone - 1]}</p>
            <p className="break-all text-3xl font-bold text-rose-800">{markSyllable(letters, mine.tone)}</p>
          </StickerCard>}
          <StickerCard variant="soft" tone="mint" size="sm" className="min-w-28 flex-1">
            <p className="text-sm text-teal-800">正确读音 · {tones[expected.tone - 1]}</p>
            <p className="break-all text-3xl font-bold text-teal-800">{markSyllable(expected.letters, expected.tone)}</p>
          </StickerCard>
        </div>
        <div className="flex justify-center gap-2">
          <Badge color={lettersOK ? 'teal' : 'red'}>字母{lettersOK ? '正确' : '有误'}</Badge>
          <Badge color={toneOK ? 'teal' : 'red'}>声调{toneOK ? '正确' : '有误'}</Badge>
        </div>
        {!lettersOK && <p className="text-sm text-text-secondary">按顺序拼一拼　{[...expected.letters].join(' → ')}</p>}
      </div>
    })}
  </div>
}

export function SpellingPractice(props: Props) {
  const [attempt, setAttempt] = useState(0)
  // 对照后再拼是本机巩固，不覆盖首次提交的结果或写回原题草稿。
  return <Attempt key={attempt} {...props} attempt={attempt} repeat={() => setAttempt(n => n + 1)} />
}

function Attempt({ item, autoAdvance = true, spelling, remaining, completed, draftKey, saving, onMark, onContinue, knowledge,
  attempt, repeat }: Props & { attempt: number; repeat: () => void }) {
  const rows = useMemo(() => spellingRows(item, attempt + ':' + (draftKey ?? item.id)), [item, attempt, draftKey])
  const { draft, update, failed } = useReviewDraft(item, attempt ? undefined : draftKey, rows)
  const state = draft.spelling ?? initialSpelling(rows)
  const { active, entries, checked } = state
  const top = useRef<HTMLDivElement>(null)
  const autoNext = useRef(false)
  useEffect(() => {
    if (!autoAdvance || !autoNext.current || !checked || saving || !onContinue) return
    const timer = window.setTimeout(() => {
      if (!autoNext.current) return
      autoNext.current = false
      onContinue()
    }, 500)
    return () => window.clearTimeout(timer)
  }, [checked, saving, onContinue, autoAdvance])
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start' })
  }, [active, checked])
  const row = rows[active]
  if (!row) return <p role="alert">这道题的读音需要核对，请退出后重新选择。</p>
  const missing = rows.findIndex((r, i) => !complete(r, entries[i]))
  function change(entry: Entry) {
    const next = entries.map((prior, i) => active === i ? entry : prior)
    const empty = rows.findIndex((r, i) => !complete(r,next[i]))
    update({ spelling: { ...state, entries: next, checked: empty < 0,
      active: empty >= 0 && complete(row,entry) ? empty : active } })
    if (empty < 0 && !attempt && !onContinue && !saving) {
      const correct = gradeSpelling(rows,next).every(c => c.lettersOK && c.toneOK)
      autoNext.current = correct
      onMark(correct ? 'correct' : 'wrong')
    }
  }
  function focusChar(index: number) {
    update({ spelling: { ...state, active: index } })
  }
  function submit() {
    if (saving || missing >= 0) return
    if (!checked) update({ spelling: { ...state, checked: true } })
    if (!attempt && !onContinue) {
      const correct = gradeSpelling(rows, entries).every(c => c.lettersOK && c.toneOK)
      onMark(correct ? 'correct' : 'wrong')
    }
  }
  const advance = remaining ? '下一题' : '完成'
  const again = attempt > 0
  return <div ref={top} className="cn-spelling mx-auto w-full max-w-[30rem] space-y-3.5 pb-2">
    <div className="flex flex-wrap items-center gap-2">
      <Badge color="teal" size="2">{rows.length > 1 ? '词语认读' : '生字认读'}</Badge>
      <span className="text-sm text-text-secondary">《{spelling.lesson}》</span>
      {completed !== undefined && <span className="ml-auto text-sm text-text-secondary">已完成 {completed} / {completed + remaining} 题</span>}
    </div>
    <SpellingScene char={row.char} pond={item.lessonKey === 'u1-l1'} />
    <Context text={spelling.context} word={item.title} index={active} />
    {checked ? <>
      <Feedback rows={rows} entries={entries} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        {knowledge}
        {onContinue ? <>
          <Button type="button" color="orange" size="3" variant="soft" onClick={repeat}>再拼一次</Button>
          <Button type="button" color="orange" size="3" onClick={() => { autoNext.current = false; onContinue() }}>{advance}</Button>
        </> : <Button type="button" color="orange" size="3" disabled={saving} loading={saving} onClick={submit}>
          {saving ? '保存中' : '重新提交'}
        </Button>}
      </div>
    </> : <>
      {rows.length > 1 && <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="选择要拼的字">
        {rows.map((r, i) => <Button key={i} type="button" color={active === i ? 'orange' : 'gray'}
          size="3" variant={active === i ? 'solid' : 'soft'} aria-pressed={active === i} onClick={() => focusChar(i)}>
          {i + 1} · {r.char}
          {complete(r, entries[i]) && <span>{markSyllable(lettersOf(r, entries[i]), entries[i].tone)}</span>}
        </Button>)}
      </div>}
      <Keyboard row={row} entry={entries[active]} change={change} />
      <div className="grid gap-2">
        {missing >= 0 ? <Button type="button" color="orange" size="4" radius="large" disabled={!complete(row, entries[active])}
          onClick={() => focusChar(missing)}>{rows.length === 1 ? '提交答案' : missing < active ? '回到上一个字' : '下一个字'}</Button>
          : <Button type="button" color="orange" size="4" radius="large" onClick={submit}>{again ? '核对答案' : '提交答案'}</Button>}
        {again && <Button type="button" color="gray" variant="soft" onClick={onContinue}>{advance}</Button>}
      </div>
    </>}
    {failed && !onContinue && <p role="alert" className="text-sm text-red-800">本机未能暂存，请先完成本题。</p>}
    {again && <p className="text-center text-sm text-text-secondary">这次只练习，保留第一次的成绩。</p>}
  </div>
}
