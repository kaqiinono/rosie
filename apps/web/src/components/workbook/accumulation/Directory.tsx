'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { accumulationModes, type Book, type AccumulationSection } from '@rosie/workbook'
import { WorkbookIcon } from '../art/WorkbookIcon'
import { useLibrary } from '../useLibrary'
import { accuracy, byUnit, itemHref, studyItems } from './report'

const paths = [
  ['variant', '换个问法', 'sky'], ['use', '生活中怎么用', 'mint'],
  ['original', '回到原卷', 'peach'], ['exam', '交卷后看解析', 'violet'],
] as const

export default function Directory({ owner, book }: { owner: string; book: Book }) {
  const { data, error, refresh } = useLibrary(owner)
  const [mode, setMode] = useState<AccumulationSection['kind']>('variant')
  const flags = new Map(data?.flags.map(f => [f.page_key, f]))
  const pages = book.pages.filter(p => flags.get(p.key)?.status !== 'hold')
  const saved = new Map(data?.records.map(r => [r.page_key, r.summary]))
  const items = studyItems(pages, data?.records ?? [])
  const units = byUnit(items)
  const wrong = items.filter(item => item.wrong)
  const recommendations = units.filter(u => u.suggestion && (u.due || u.weak || u.wrong.length))
    .sort((a, b) => b.due - a.due || a.stats.rate - b.stats.rate)
  const recent = data?.records.find(r => !r.summary.done && pages.some(p => p.key === r.page_key))
  const resume = pages.find(p => p.key === recent?.page_key)
  const next = recommendations[0]?.suggestion ?? items.find(item => !item.score &&
    ['variant', 'use', 'compare'].includes(item.page.accumulation!.kind))
  const visible = pages.filter(p => p.accumulation?.kind === mode)
  return <PageShell title="日积月累专项训练" backHref="/workbook?stage=g2a" icon={<WorkbookIcon book={book}/>} width="narrow">
    {error && <p role="alert">{error} <Button onClick={refresh}>重试</Button></p>}
    {!data && !error && <p role="status">正在读取练习进度…</p>}
    {data && <div className="space-y-5">
      <StickerCard tone="paper" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge color="orange">二上语文 · 已练 {items.filter(item => item.score).length} / {items.length} 题</Badge>
            <h2 className="mt-2 text-xl font-bold">{resume?.group ?? (next ? next.page.group : '挑一组再练练')}</h2>
          </div>
          {(resume || next) && <Button size="3" color="teal" asChild>
            <Link prefetch={false} href={resume ? '/workbook/' + resume.key : itemHref(next!)}>
              {resume ? '继续练习' : next?.score ? '再练一次' : '试试新题'}
            </Link>
          </Button>}
        </div>
        <div className="flex flex-wrap gap-2">
          <AppDialog presentation="bottom-drawer" title="智能补弱"
            trigger={<Button variant="soft" color="teal">智能补弱 · {recommendations.length}</Button>}>
            <p className="mb-3 text-sm leading-6">做错后优先换一道同单元的新题。第 1、3、7 天再练，没赶上的复习合在一起。</p>
            {!recommendations.length && <p>今天没有要补的题，可以继续练新题。</p>}
            {recommendations.map(u => <div key={u.title} className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div><strong>{u.title}</strong><p className="text-sm">{u.due ? '第 ' + u.due + ' 天复习' : u.wrong.length ? '错后再练' : u.label}</p></div>
              <Button asChild size="3"><Link prefetch={false} href={itemHref(u.suggestion!)}>
                {u.suggestion?.score ? '再练一次' : '换道新题'}
              </Link></Button>
            </div>)}
          </AppDialog>
          <AppDialog presentation="bottom-drawer" title="我的错题"
            trigger={<Button variant="soft" color="orange">我的错题 · {wrong.length}</Button>}>
            {!wrong.length && <p>还没有需要订正的题。</p>}
            <div className="space-y-3">{wrong.map(item =>
              <StickerCard key={itemHref(item)} asChild interactive size="sm">
                <Link prefetch={false} href={itemHref(item)} className="block space-y-1">
                  <strong>{item.page.group} · 去订正</strong>
                  <p className="line-clamp-2 text-sm">{item.q.prompt}</p>
                </Link>
              </StickerCard>)}</div>
          </AppDialog>
          <AppDialog presentation="bottom-drawer" size="preview" title="学习报告"
            trigger={<Button color="indigo" variant="soft">学习报告</Button>}>
            <p className="mb-4 text-sm leading-6">只统计每道题的第一次作答。掌握情况看变式和拓展，至少练 5 题、首答正确率达到 90% 且没有待订正的错题，才算掌握。</p>
            <div className="grid gap-3 sm:grid-cols-2">{units.map(u =>
              <StickerCard key={u.title} size="sm" className="space-y-2">
                <div className="flex justify-between gap-2">
                  <strong>{u.title}</strong><Badge color={u.weak ? 'orange' : 'teal'}>{u.label}</Badge>
                </div>
                {Object.entries(accumulationModes).map(([kind, label]) => <div key={kind} className="flex justify-between text-sm">
                  <span>{label}</span><span>{accuracy(u.all.filter(item => item.page.accumulation?.kind === kind)).label}</span>
                </div>)}
                {!!u.suggestion && <Button asChild variant="soft"><Link prefetch={false} href={itemHref(u.suggestion)}>
                  {u.suggestion.score ? '再练一道' : '练一道新题'}
                </Link></Button>}
              </StickerCard>)}</div>
          </AppDialog>
        </div>
      </StickerCard>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {paths.map(([kind, desc, tone]) => {
          const list = items.filter(item => item.page.accumulation?.kind === kind)
          return <StickerCard key={kind} asChild tone={tone} interactive size="sm">
            <Button variant={mode === kind ? 'solid' : 'soft'} color={mode === kind ? 'teal' : 'gray'}
              aria-pressed={mode === kind} onClick={() => setMode(kind)}
              style={{ height: 'auto', padding: 12, whiteSpace: 'normal' }}>
              <span className="grid gap-1 text-left">
                <strong className="text-lg">{accumulationModes[kind]}</strong>
                <span className="text-sm">{desc}</span>
                <span>{list.filter(item => item.score).length}/{list.length} 题</span>
              </span>
            </Button>
          </StickerCard>
        })}
      </div>
      <Button color="teal" size="3" variant={mode === 'compare' ? 'solid' : 'soft'} aria-pressed={mode === 'compare'}
        onClick={() => setMode('compare')}>跨单元辨析 · {items.filter(item => item.page.accumulation?.kind === 'compare').length} 题</Button>
      <h2 className="text-xl font-bold">{accumulationModes[mode]}</h2>
      {!visible.length && <p>这部分正在整理中。</p>}
      <div className="grid gap-3 sm:grid-cols-2">{visible.map(page => {
        const row = saved.get(page.key)
        const count = items.filter(item => item.page === page).length
        const section = page.accumulation!
        const title = mode === 'compare' || mode === 'exam' ? page.group : '第 ' + section.number + ' 单元 · ' + units[section.number - 1].title
        const note = flags.get(page.key)?.note
        return <StickerCard key={page.key} asChild interactive>
          <Link href={'/workbook/' + page.key} prefetch={false} className="block space-y-3">
            <div className="flex items-center justify-between gap-2">
              <strong>{title}</strong>
              <Badge color={row?.done ? 'teal' : 'orange'}>{row?.done ? '回顾' : row ? '继续' : '开始'}</Badge>
            </div>
            <Progress color="teal" aria-label={title} value={(row?.complete ?? 0) / count * 100}/>
            <div className="flex justify-between gap-2 text-sm">
              <span>已填 {row?.complete ?? 0} / {count} 题</span>
              {!!row?.assessed && <span>答对 {row.correct} 题</span>}
            </div>
            {note && <p className="text-sm text-orange-800">{note}</p>}
          </Link>
        </StickerCard>
      })}</div>
    </div>}
  </PageShell>
}
