'use client'

import Link from 'next/link'
import { LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { mathQuestions, mathReviewBook } from '@rosie/workbook'
import { useLibrary } from './useLibrary'

export default function MathDirectory({owner}:{owner:string}) {
  const {data,error,refresh} = useLibrary(owner)
  const flags = new Map(data?.flags.map(flag=>[flag.page_key,flag]))
  const pages = mathReviewBook.pages.filter(p=>flags.get(p.key)?.status!=='hold')
  const saved = new Map(data?.records.map(row=>[row.page_key,row.summary]))
  const count = pages.reduce((sum,p)=>sum+mathQuestions(p)!.length,0)
  const done = pages.reduce((sum,p)=>sum+(saved.get(p.key)?.complete ?? 0),0)
  return <PageShell title={mathReviewBook.title} backHref="/workbook?stage=g2a"
    icon={<LearningIcon name="calculator" size={28}/>}>
    {error && <p role="alert">{error} <Button onClick={refresh}>重试</Button></p>}
    {!data && !error && <p role="status">正在读取专项进度…</p>}
    {data && <div className="space-y-5">
      <StickerCard tone="sky" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>二年级上册 · {pages.length} 个专项</strong>
          <span>已练 {done} / {count} 题（含题组）</span>
        </div>
        <Progress aria-label="整册完成进度" color="teal" value={100*done/(count||1)}/>
      </StickerCard>
      <div className="grid gap-4 sm:grid-cols-2">
        {pages.map(page=>{
          const row = saved.get(page.key)
          const amount = mathQuestions(page)!.length
          const href = '/workbook/'+page.key
          const note = flags.get(page.key)?.note
          return <StickerCard key={page.key} className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Badge color={row?.done?'teal':'indigo'}>{String(page.page).padStart(2,'0')}</Badge>{page.group}
            </h2>
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <span>已练 {row?.complete ?? 0} / {amount} {page.page===10?'组':'题'}</span>
              <span>正确率 {row?.assessed ? Math.round(100*row.correct/row.assessed)+'%' : '—'}</span>
            </div>
            <Progress aria-label={page.group+'进度'} color="teal" value={100*(row?.complete ?? 0)/amount}/>
            {note && <p className="text-sm">{note}</p>}
            <div className="mt-auto flex flex-wrap gap-2">
              <Button asChild color="teal" size="3"><Link href={href} prefetch={false}>
                {row?.done?'回顾练习':row?'继续练习':'开始练习'}
              </Link></Button>
              {!!row?.wrong.length && <Button asChild color="orange" variant="soft" size="3">
                <Link href={href+'?mode=retry'} prefetch={false}>错题重练 · {row.wrong.length}</Link>
              </Button>}
              {row && <Button asChild color="gray" variant="soft" size="3">
                <Link href={href+'?mode=restart'} prefetch={false}>重新练习</Link>
              </Button>}
            </div>
          </StickerCard>
        })}
      </div>
    </div>}
  </PageShell>
}
