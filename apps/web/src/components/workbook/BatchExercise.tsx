'use client'

import { useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { AppDialog, Grid2X2, StickerCard } from '@rosie/ui'
import { Button, Progress } from '@rosie/ui/themes'
import type { ReviewQuestion } from '@rosie/workbook'
import type { Paddle } from '../workbook-preview/paddle'
import type { Practice } from '../workbook-preview/practice'
import { changeAnswer, entriesFor, mark, mathStatus, mistakes, ready, setMapNotes } from './math-attempt'
import { selfField } from './math-history'
import { MathAnswer } from './MathAnswer'
import { MathSolution } from './MathFigure'
import type { Target } from './SaveIndicator'
import WorkbookScratch from './WorkbookScratch'
import { setScratch } from '../workbook-preview/practice'

type Props={
  questions:ReviewQuestion[]; target:Target; practice:Practice; setPractice:Dispatch<SetStateAction<Practice>>
  contrast:boolean; paddle:Paddle; note:string; paused:boolean
  sectionMenu:ReactNode; switching:boolean
}

export function BatchExercise({questions,target,practice,setPractice,contrast,paddle,note,paused,sectionMenu,switching}:Props) {
  const {index,checked}=practice
  const [confirm,setConfirm]=useState(false)
  const [menu,setMenu]=useState(false)
  const seconds=useRef(practice.mathReview?.seconds??0)
  useEffect(()=>{
    if(paused||contrast) return
    let last=Date.now()
    function active(){last=Date.now()}
    function storeTime(){
      const value=seconds.current
      setPractice(p=>p.mathReview?.sealed||p.mathReview?.seconds===value?p:
        {...p,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],seconds:value}})
    }
    if(switching) {
      if(seconds.current) storeTime()
      return
    }
    const tick=setInterval(()=>{
      if(document.hidden||Date.now()-last>60000) return
      if(++seconds.current%30===0) storeTime()
    },1000)
    const visibility=()=>{if(document.hidden) storeTime();else active()}
    window.addEventListener('pointerdown',active)
    window.addEventListener('keydown',active)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      clearInterval(tick)
      window.removeEventListener('pointerdown',active)
      window.removeEventListener('keydown',active)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[paused,contrast,setPractice,switching])
  const indexes=questions.map((_,i)=>i)
  const done=indexes.filter(i=>ready(questions[i],entriesFor(questions[i],practice,i)))
  const start=contrast?index-index%2:index
  const shown=contrast?[start,start+1]:[index]
  const range=contrast?shown:indexes
  const missing=range.find(i=>!done.includes(i))
  const needsSelf=(i:number)=>selfField(questions[i],entriesFor(questions[i],practice,i)[0])
  const statuses=indexes.map(i=>mathStatus(practice,i))
  const go=(i:number)=>{
    setMenu(false)
    setPractice(p=>({...p,index:i,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],seconds:seconds.current}}))
    window.scrollTo({top:0})
  }
  function handIn(){
    if(missing!==undefined||range.some(i=>checked[i])) return
    const now=Date.now()
    let next=practice
    for(const i of range) {
      if(needsSelf(i)) continue
      next=mark({...next,index:i},questions[i],target.page.group,now)
    }
    const pending=indexes.find(i=>!next.checked[i])
    const history=next.mathReview?.history??[]
    const sealed=!contrast
    setPractice({...next,index:sealed?pending??0:index,mathReview:{...next.mathReview,wrong:next.mathReview?.wrong??[],
      submittedAt:contrast?undefined:now,seconds:seconds.current,history:history.map(e=>e.at===now?{...e,seconds:seconds.current}:e),sealed}})
    setConfirm(false)
    window.scrollTo({top:0})
  }
  const scratch=(i:number)=><WorkbookScratch key={i} index={i} question={questions[i]} objects={practice.scratch?.[i]}
    onChange={items=>setPractice(p=>setScratch(p,i,items))}/>
  return <>
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{contrast?'对比练习 · 第 '+(start/2+1)+' 组':'交卷后统一批改'} · 已填 {done.length}/{questions.length}</strong>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {sectionMenu}
          {!contrast&&scratch(index)}
          <Button variant="soft" onClick={()=>setMenu(true)}><Grid2X2 size={16} aria-hidden/>题卡</Button>
        </div>
      </div>
      <Progress aria-label="已填" value={100*done.length/questions.length}/>
      {note&&<p>{note}</p>}
      {shown.map(i=>{
        const q=questions[i]
        const entries=entriesFor(q,practice,i)
        const reviewed=contrast && !!checked[i]
        function edit(values:Parameters<typeof changeAnswer>[1]) {
          setPractice(p=>p.checked[i]?p:{...changeAnswer({...p,index:i},values),index:p.index})
        }
        return <StickerCard key={i} className="space-y-3">
          <div className="flex justify-between gap-2">
            <strong>第 {i+1} 题</strong>
            {contrast&&scratch(i)}
          </div>
          <h2 className="text-lg font-bold">{q.prompt}</h2>
          <MathAnswer q={q} entries={entries} locked={!!checked[i]} errors={reviewed?mistakes(q,entries):[]} paddle={paddle}
            mapNotes={practice.mathReview?.mapNotes?.[i]} annotate={reviewed?undefined:strokes=>setPractice(p=>setMapNotes(p,i,strokes))}
            edit={edit} choose={letter=>edit([{text:letter,strokes:[]}])}/>
          {reviewed&&<><strong role="status">{statuses[i]}</strong><MathSolution q={q}/></>}
        </StickerCard>
      })}
      {contrast&&indexes.every(i=>checked[i])&&<StickerCard tone="success">
        <p>本轮对比练习已完成，共答对 {statuses.filter(s=>s==='答对了').length} / {questions.length} 题。</p>
        <Button onClick={()=>setPractice(p=>({...p,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],sealed:true}}))}>逐题回顾</Button>
      </StickerCard>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button size="3" color="gray" variant="soft" disabled={!start} onClick={()=>go(start-shown.length)}>上一{contrast?'组':'题'}</Button>
        {!checked[start]&&<Button size="3" color="teal" disabled={contrast&&missing!==undefined}
          onClick={()=>contrast?handIn():setConfirm(true)}>{contrast?'核对这一组':'交卷'}</Button>}
        <Button size="3" disabled={start+shown.length>=questions.length} onClick={()=>go(start+shown.length)}>下一{contrast?'组':'题'}</Button>
      </div>
    </div>
    <AppDialog presentation="bottom-drawer" title="题卡" open={menu} onOpenChange={setMenu}>
      <div className="flex flex-wrap gap-3">{indexes.map(i=><Button key={i} size="4" color={done.includes(i)?'teal':'gray'}
        variant={shown.includes(i)?'solid':'soft'} onClick={()=>go(i)}>{i+1} {done.includes(i)?'已填':'未填'}</Button>)}</div>
    </AppDialog>
    <AppDialog presentation="bottom-drawer" title="提交试卷" open={confirm} onOpenChange={setConfirm}>
      {missing===undefined?<div className="space-y-4">
        <p>交卷后锁定本次答案。{range.some(needsSelf) && '请继续核对需要自评的题目。'}</p>
        <Button size="3" onClick={handIn}>确认交卷</Button>
      </div>:<Button onClick={()=>{setConfirm(false);go(missing)}}>继续填写第 {missing+1} 题</Button>}
    </AppDialog>
  </>
}
