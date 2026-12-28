'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { MathTopicIcon } from './art/MathTopicIcon'
import { WorkbookIcon } from './art/WorkbookIcon'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { basicPages, variantPages, examPages, mixedPages, mathQuestions, mathReviewBook, type Page } from '@rosie/workbook'
import { percent } from './math-history'
import { useLibrary } from './useLibrary'

const MathReport=dynamic(()=>import('./MathReport'))

export default function MathDirectory({owner}:{owner:string}) {
  const {data,error,refresh}=useLibrary(owner)
  const [report,setReport]=useState(false)
  const hidden=new Set(data?.flags.filter(f=>f.status==='hold').map(f=>f.page_key))
  const saved=new Map(data?.records.map(r=>[r.page_key,r.summary]))
  const visible=(p:Page)=>!hidden.has(p.key)
  const pages=[...basicPages,...variantPages,...examPages].filter(visible)
  const done=pages.filter(p=>saved.get(p.key)?.done).length
  function entry(page:Page,label:string) {
    if(!visible(page)) return null
    const row=saved.get(page.key)
    const href='/workbook/'+page.key
    const exam=examPages.includes(page),mixed=mixedPages.includes(page)
    const total=row?.count??(mixed?10:mathQuestions(page)!.length)
    const note=data?.flags.find(f=>f.page_key===page.key)?.note
    return <div key={page.key} className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <strong>{label}</strong>
        <span>{row?.complete??0}/{total} 已判 · {row?percent(row.correct,row.assessed):'—'}</span>
      </div>
      <Progress aria-label={label+'进度'} color="teal" value={100*(row?.complete??0)/total}/>
      {note&&<p className="text-sm">{note}</p>}
      <div className="flex flex-wrap gap-2">
        <Button asChild color="teal" size="3"><Link href={href} prefetch={false}>
          {row?.done?'回顾':row?'继续':exam?'开始考试':'开始练习'}
        </Link></Button>
        {!!row?.wrong.length && (!exam||row.done) && <Button asChild color="orange" variant="soft" size="3">
          <Link href={href+'?mode=retry'} prefetch={false}>错题重练 · {row.wrong.length}</Link>
        </Button>}
        {row&&<Button asChild color="gray" variant="soft" size="3">
          <Link href={href+'?mode=restart'} prefetch={false}>{mixed?'换一组':exam?'重新考试':'重练'}</Link>
        </Button>}
      </div>
    </div>
  }
  return <PageShell title={mathReviewBook.title} backHref="/workbook?stage=g2a" icon={<WorkbookIcon book={mathReviewBook}/>}>
    {error&&<p role="alert">{error} <Button onClick={refresh}>重试</Button></p>}
    {!data&&!error&&<p role="status">正在读取专项进度…</p>}
    {data&&<div className="space-y-5">
      <StickerCard tone="sky" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong>二上数学 · 已完成 {done}/{pages.length} 组专项练习和试卷</strong>
          <AppDialog presentation="bottom-drawer" size="preview" title="数学学习报告" open={report} onOpenChange={setReport}
            trigger={<Button size="3" color="indigo"><MathTopicIcon id="report" size={26}/>学习报告</Button>}>
            {report&&<MathReport owner={owner} hidden={hidden}/>}
          </AppDialog>
        </div>
        <Progress aria-label="整册完成进度" color="teal" value={100*done/(pages.length||1)}/>
        <p className="text-sm">目录显示本轮成绩，含自评。学习报告按首次作答统计。</p>
      </StickerCard>
      <div className="grid gap-4 sm:grid-cols-2">
        {basicPages.map((p,i)=>(visible(p)||visible(variantPages[i]))&&<StickerCard key={p.key} className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-bold"><MathTopicIcon id={p.key} size={38}/>{p.group}<Badge color="gray" className="ml-auto">{String(i+1).padStart(2,'0')}</Badge></h2>
          {entry(p,'基础练习')}
          {entry(variantPages[i],'变体练习')}
        </StickerCard>)}
      </div>
      <StickerCard tone="paper" className="space-y-4">
        <h2 className="flex items-center gap-2 text-xl font-bold"><MathTopicIcon id="mix" size={38}/>变体混合练习<Badge color="gray" className="ml-auto">11</Badge></h2>
        <p>随机练十种题型，或根据学习记录补弱。对比练习每两题一起核对。</p>
        <div className="grid gap-5 sm:grid-cols-2">{mixedPages.map((p,i)=>i<3||saved.has(p.key)?entry(p,p.group):null)}</div>
      </StickerCard>
      <StickerCard tone="sky" className="space-y-4">
        <h2 className="flex items-center gap-2 text-xl font-bold"><MathTopicIcon id="exam" size={38}/>综合试卷<Badge color="gray" className="ml-auto">12</Badge></h2>
        <p>每套 12 题，覆盖十个专项。交卷后统一批改。</p>
        <div className="grid gap-5 sm:grid-cols-2">{examPages.map((p,i)=>entry(p,p.group+' · '+
          ['基础巩固','题型变化','思维转换','易错提升','期末模拟'][Math.floor(i/2)]))}</div>
      </StickerCard>
    </div>}
  </PageShell>
}
