'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { supabase } from '@rosie/core'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { mathReviewBook, shelfHref, type Page, type ReviewQuestion } from '@rosie/workbook'
import { Paddle } from '../workbook-preview/paddle'
import { fresh, setScratch, type Practice } from '../workbook-preview/practice'
import WorkbookScratch from './WorkbookScratch'
import { SaveIndicator, waitForWorkbookSave, type Target } from './SaveIndicator'
import { MathAnswer } from './MathAnswer'
import { MathSolution } from './MathFigure'
import { changeAnswer, entriesFor, mark, mathStatus, mistakes, ready, restart } from './math-attempt'

const directory = shelfHref(mathReviewBook)
type Props = { owner:string; page:Page; questions:ReviewQuestion[]; mode?:string }

export default function MathReader({owner,page,questions,mode}:Props) {
  const [target,setTarget] = useState<Target>()
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  const [note,setNote] = useState('')
  useEffect(()=>{
    const controller = new AbortController()
    const {signal} = controller
    async function load() {
      await waitForWorkbookSave(owner)
      if (signal.aborted) return
      const [row,flag] = await Promise.all([
        supabase.from('workbook_progress').select('attempt,revision,summary')
          .eq('user_id',owner).eq('page_key',page.key).abortSignal(signal).maybeSingle(),
        supabase.from('workbook_moderation').select('status,note').eq('page_key',page.key).abortSignal(signal).maybeSingle(),
      ])
      if (signal.aborted) return
      if (row.error || flag.error) throw Error('读取失败')
      if (flag.data?.status==='hold') { setError('这个专项已暂停。');return }
      setNote(flag.data?.note ?? '')
      const initial:Practice = row.data?.attempt ?? fresh()
      const wrong:number[] = row.data?.summary?.wrong ?? []
      const retry = initial.mathReview?.retry
      initial.mathReview = {wrong,retry:retry?.some(i=>!initial.checked[i]) ? retry : undefined}
      const indexes = initial.mathReview.retry ?? questions.map((_,i)=>i)
      if (!indexes.includes(initial.index)) initial.index=indexes[0]
      if (initial.checked[initial.index]) {
        initial.index = indexes.find(i=>i>initial.index && !initial.checked[i]) ??
          indexes.find(i=>!initial.checked[i]) ?? initial.index
      }
      setTarget({owner,page,initial,wrong,revision:row.data?.revision ?? 0})
    }
    load().catch(()=>{if (!signal.aborted) setError('未能读取进度，已暂停写入。')})
    return ()=>controller.abort()
  },[owner,page,questions,retry])
  if (!target) return <PageShell title={page.group} backHref={directory}>
    <p role="status">{error || '正在打开专项…'}</p>
    {error && <Button onClick={()=>{setError('');setRetry(n=>n+1)}}>重试</Button>}
  </PageShell>
  return <Exercise target={target} questions={questions} mode={mode} note={note}/>
}

function Exercise({target,questions,mode,note}:{target:Target;questions:ReviewQuestion[];mode?:string;note:string}) {
  const [practice,setPractice] = useState(target.initial)
  const [paddle] = useState(()=>new Paddle(()=>{}))
  useEffect(()=>()=>paddle.close(),[paddle])
  const [confirm,setConfirm] = useState(mode==='restart' || (mode==='retry' && target.wrong.length>0))
  const [solution,setSolution] = useState(false)
  const [menu,setMenu] = useState(false)
  const [editing,setEditing] = useState(false)
  const {index,checked,mathReview} = practice
  const indexes = mathReview?.retry ?? questions.map((_,i)=>i)
  const q = questions[index]
  const entries = entriesFor(q,practice,index)
  const canCheck = ready(q,entries)
  const graded = !!checked[index]
  const locked = graded && !editing
  const statuses = questions.map((_,i)=>mathStatus(practice,i))
  const correct = statuses[index]==='答对了'
  const errors = locked || solution ? mistakes(q,entries) : []
  const self = q.fields.find(f=>f.kind==='drawing' || f.kind==='open')
  const total = indexes.length
  const finished = indexes.filter(i=>checked[i]).length
  const score = indexes.filter(i=>statuses[i]==='答对了').length
  const next = indexes.find(i=>i>index && !checked[i]) ?? indexes.find(i=>!checked[i] && i!==index)
  const position = indexes.indexOf(index)
  function go(i:number) {
    setMenu(false)
    setEditing(false)
    setPractice(prev=>({...prev,index:i}))
    window.scrollTo({top:0})
  }
  function submit(selfCorrect?:boolean) {
    setSolution(false)
    setEditing(false)
    setPractice(prev=>mark(prev,q,selfCorrect))
  }
  function start(reset:boolean) {
    if (reset) setPractice(prev=>restart(prev,mode==='retry'))
    setConfirm(false)
    window.history.replaceState(null,'',window.location.pathname)
  }
  return <PageShell title={target.page.group} backHref={directory} backLabel="返回专项列表" width="narrow"
    actions={<Button variant="soft" color="indigo" onClick={()=>setMenu(true)}>题卡</Button>}>
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{mathReview?.retry?'错题重练 · ':''}第 {index+1} 题</strong>
        <WorkbookScratch key={index} question={q} index={index} objects={practice.scratch?.[index]}
          onChange={items=>setPractice(prev=>setScratch(prev,index,items))}/>
        <span>已练 {finished}/{total} · 答对 {score}</span>
        <SaveIndicator target={target} practice={practice} statuses={statuses}/>
      </div>
      <Progress aria-label="专项进度" value={100*finished/total} color="teal"/>
      {note && <p className="text-sm text-orange-800">{note}</p>}
      <StickerCard className="space-y-4">
        <h2 className="text-lg font-bold leading-relaxed">{q.prompt}</h2>
        <MathAnswer key={index} q={q} entries={entries} locked={locked} errors={errors} paddle={paddle}
          edit={items=>setPractice(prev=>prev.index===index && prev.checked[index]===checked[index] ? changeAnswer(prev,items) : prev)}
          choose={letter=>{
            setEditing(false)
            setPractice(prev=>mark(changeAnswer(prev,[{text:letter,strokes:[]}]),q))
          }}/>
        {locked ? <div className="flex flex-wrap items-center gap-2">
          <Badge size="3" color={correct?'green':'orange'} role="status">{correct?'答对了':'再想想'}</Badge>
          {self && <span className="text-sm">{self.kind==='open'?'含自评':'自评'}</span>}
          <Button variant="soft" color="indigo" onClick={()=>setSolution(true)}>答案与解析</Button>
          <Button variant="soft" color="gray" onClick={()=>setEditing(true)}>修改作答</Button>
        </div> : <div className="flex flex-wrap items-center gap-2">
          {!q.choices && <Button size="3" color="teal" disabled={!canCheck}
            onClick={()=>self?setSolution(true):submit()}>{self?'对照答案':'检查本题'}</Button>}
          {editing && graded && <Button color="gray" variant="soft" onClick={()=>setEditing(false)}>取消修改</Button>}
          {!canCheck && !q.choices && <span className="text-sm text-text-secondary">
            {self?.kind==='drawing'?'画完再核对。':q.figure?.kind==='animals'?'还有动物没有分类。':'请填完各栏，手写后记得识别。'}
          </span>}
        </div>}
      </StickerCard>
      {finished===total && <StickerCard tone="success" className="space-y-2">
        <strong>{mathReview?.retry?'本轮错题已练完':'本专项已完成'} · 正确率 {Math.round(100*score/total)}%</strong>
        <p>答对 {score} 题，{total-score} 题需巩固。</p>
        <Button asChild color="teal"><Link href={directory}>返回专项列表</Link></Button>
      </StickerCard>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="3" variant="soft" color="gray" disabled={position<=0} onClick={()=>go(indexes[position-1])}>上一题</Button>
        {mathReview?.retry && <Button variant="soft" color="indigo" onClick={()=>{
          setPractice(prev=>({...prev,mathReview:{wrong:prev.mathReview?.wrong ?? []}}))
        }}>查看全部题</Button>}
        {next!==undefined && locked ?
          <Button size="3" color="teal" onClick={()=>go(next)}>下一道未练题</Button> :
          <Button size="3" variant="soft" disabled={position>=total-1} onClick={()=>go(indexes[position+1])}>下一题</Button>}
      </div>
    </div>
    <AppDialog title="题卡" presentation="bottom-drawer" open={menu} onOpenChange={setMenu}>
      <p className="mb-3">绿色为答对，橙色为错题，灰色为未提交。</p>
      <div className="flex flex-wrap gap-3">{indexes.map(i=>
        <Button key={i} size="4" variant={i===index?'solid':'soft'} aria-current={i===index?'step':undefined}
          color={!checked[i]?'gray':statuses[i]==='答对了'?'green':'orange'} onClick={()=>go(i)}>{i+1}</Button>)}</div>
    </AppDialog>
    <AppDialog title="答案与解析" presentation="bottom-drawer" open={solution} onOpenChange={setSolution}>
      <div className="space-y-4">
        {self && !locked && <div className="space-y-2">
          {errors.length>0 && <p className="font-bold text-orange-800">第 {errors.map(i=>i+1).join('、')} 问需要订正。本组记为错题。</p>}
          <p>{self.kind==='drawing'?'请核对图形和位置。':'请核对第（3）问，自己的问题可以和示例不同。'}</p>
          <MathAnswer q={q} locked entries={entries} errors={errors} paddle={paddle} edit={()=>{}} choose={()=>{}}/>
        </div>}
        <MathSolution q={q}/>
        {self && !locked && <div className="flex flex-wrap gap-3">
          <Button color="orange" size="3" onClick={()=>submit(false)}>还要练习</Button>
          <Button color="teal" size="3" onClick={()=>submit(true)}>{self.kind==='drawing'?'画对了':'第（3）问正确'}</Button>
        </div>}
      </div>
    </AppDialog>
    <AppDialog title={mode==='retry'?'错题重练':'重新练习'} open={confirm} onOpenChange={value=>{if (!value) start(false)}}>
      <p className="mb-4">{mode==='retry'?
        `只清空本专项 ${target.wrong.length} 道错题的作答和草稿，其他题目保持原样。`:
        '清空本专项的作答、草稿和成绩，从第 1 题重新开始。其他专项不受影响。'}</p>
      <div className="flex gap-3">
        <Button variant="soft" color="gray" onClick={()=>start(false)}>保留原练习</Button>
        <Button color="teal" onClick={()=>start(true)}>确认开始</Button>
      </div>
    </AppDialog>
  </PageShell>
}
