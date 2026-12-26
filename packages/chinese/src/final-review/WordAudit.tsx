'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AppDialog } from '@rosie/ui'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import { wordSamples, type WordAuditRow, type WordCoverage } from './wordBank'
import type { Results } from './useReviewProgress'

const filters = {
  '样题复现': (row: WordAuditRow) => row.evidence.length > 1,
  '含选写字': (row: WordAuditRow) => !!row.outside,
  '课次提前': (row: WordAuditRow) => !row.outside && row.positions.some(p => p.early),
  '教材词语表': (row: WordAuditRow) => row.sources.includes('教材'),
  '老师词单': (row: WordAuditRow) => row.sources.includes('老师'),
  '拓展组词': (row: WordAuditRow) => row.sources.includes('拓展'),
  '每日练': (row: WordAuditRow) => !!row.positions.length,
  '全部词语': () => true,
}
type Filter = keyof typeof filters

export function covered(c: WordCoverage, results: Results) {
  return !!results['word-char-' + c.char] || !!results['word-sound-' + c.char] ||
    c.words.some(word => results['word-' + word])
}

function AuditContent({ rows, coverage, results }: {
  rows: WordAuditRow[]; coverage: WordCoverage[]; results: Results
}) {
  const [filter, setFilter] = useState<Filter | '写字表'>('样题复现')
  const [search, setSearch] = useState('')
  const query = search.trim()
  const words = filter === '写字表' ? [] : rows.filter(filters[filter]).filter(row =>
    [row.word, row.lesson, row.pinyin, row.outside, row.note].some(text => text.includes(query)))
  const chars = coverage.filter(c => [c.char, c.example, c.lesson, ...c.words].some(text => text.includes(query)))
  return <div className="mx-auto max-w-4xl space-y-4 pb-6">
    <div className="space-y-1 text-sm leading-6 text-text-secondary">
      <p>按一上、一下、二上三册写字表逐字判断。课次提前只提示，到期末仍然要写。</p>
      <p>含选写字的词按“只写学过的字”和“只认读”分组。拼音按词中读音标注，轻声音节不标声调。</p>
      <p>每日练整本算一份，另有三份公开练习。至少两份出现同一完整答案才标“样题复现”。没出现也要复习课本词语表。</p>
      <div className="flex flex-wrap gap-x-4">{wordSamples.map(sample =>
        <a key={sample.name} href={sample.url} className="underline">{sample.name} · {sample.title}</a>)}</div>
    </div>
    <TextField.Root size="3" value={search} placeholder="查字、词、拼音或课名" aria-label="查字词" onChange={e => setSearch(e.target.value)} />
    <div className="flex flex-wrap gap-2">
      {(Object.keys(filters) as Filter[]).map(key =>
        <Button key={key} variant={filter === key ? 'solid' : 'soft'} color={key === '含选写字' ? 'red' : 'teal'}
          aria-pressed={filter === key} onClick={() => setFilter(key)}>{key} {rows.filter(filters[key]).length}</Button>)}
      <Button color="orange" variant={filter === '写字表' ? 'solid' : 'soft'} aria-pressed={filter === '写字表'}
        onClick={() => setFilter('写字表')}>写字表 {coverage.length}</Button>
    </div>
    {filter === '写字表' ? <>
      <p>看拼音已练到 {coverage.filter(c => covered(c, results)).length} / {coverage.length} 个字。整词没有覆盖的字用语境补字练。</p>
      <ul className="divide-y divide-orange-100">{chars.map(c =>
        <li key={c.char} className="flex flex-wrap items-center gap-3 py-3">
          <strong className="text-xl">{c.char}</strong><span>{c.pinyin}</span>
          <span className="min-w-40 flex-1">{c.words.join('、') || (c.example ? '补字 · ' + c.example : '暂缺可练词')}</span>
          <Badge color={covered(c, results) ? 'green' : 'gray'}>{covered(c, results) ? '已练到' : '未练到'}</Badge>
          <span className="text-sm text-text-secondary">{c.lesson}</span>
        </li>)}</ul>
    </> : <>
      <p>共 {words.length} 词 · 各来源有重叠，同一词只列一次。点日练题号可去原页答题。</p>
      <ul className="divide-y divide-orange-100">{words.map(row => <li key={row.word} className="space-y-1 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <strong className="text-xl">{row.word}</strong>{row.pinyin}
          <Badge color={row.outside ? 'red' : 'teal'}>{row.category}</Badge>
          {row.evidence.length > 1 && <Badge color="orange">样题复现</Badge>}
          <span><QuizBlankText display={row.advice} /></span>
        </div>
        {row.note && <p className={row.outside ? 'text-red-800' : 'text-text-secondary'}>{row.note}</p>}
        <p className="text-sm text-text-secondary">{row.lesson} · {row.sources.join('、')}
          {!!row.evidence.length && '　见题材料 ' + row.evidence.join('、')}</p>
        <div className="flex flex-wrap gap-3">
          {row.positions.map(p => <Link key={p.day + '-' + p.position}
            href={`/workbook/g2a-cn-${p.day}?q=${p.position - 1}`} prefetch={false} className="text-sm font-bold text-teal-800 underline">
            第 {p.day} 天第 {p.position} 题{p.early && !row.outside ? `（“${p.early}”后面才学写）` : ''}
          </Link>)}
        </div>
      </li>)}</ul>
    </>}
  </div>
}

export function WordAudit(props: Parameters<typeof AuditContent>[0]) {
  return <AppDialog presentation="bottom-drawer" title="逐词查范围 · 写字表覆盖"
    trigger={<Button color="teal" variant="soft">查词语来源和书写范围</Button>}>
    <AuditContent {...props} />
  </AppDialog>
}
