'use client'

import { useEffect, useRef, useState, type Dispatch, type MouseEvent, type ReactNode, type SetStateAction } from 'react'
import { AppDialog, ChevronLeft, ChevronRight, Grid2X2, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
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
  sectionMenu:ReactNode; restartButton:ReactNode; switching:boolean
}

function HandInButton({onHandIn,disabled,children}:{
  onHandIn:(at:number)=>void; disabled?:boolean; children:ReactNode
}) {
  return <Button type="button" size="3" color="teal" disabled={disabled}
    onClick={()=>onHandIn(Date.now())}>{children}</Button>
}

export function BatchExercise({questions,target,practice,setPractice,contrast,paddle,note,paused,sectionMenu,restartButton,switching}:Props) {
  const {index,checked}=practice
  const [confirm,setConfirm]=useState<'top'|'bottom'>()
  const [showMissing,setShowMissing]=useState(false)
  const [menu,setMenu]=useState(false)
  const menuTrigger=useRef<HTMLButtonElement>(null)
  const confirmTrigger=useRef<HTMLButtonElement>(null)
  const cancelButton=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(confirm) {
      cancelButton.current?.focus({preventScroll:true})
      cancelButton.current?.scrollIntoView({block:'nearest'})
    }
  },[confirm])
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
    setConfirm(undefined)
    setShowMissing(false)
    setMenu(false)
    setPractice(p=>({...p,index:i,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],seconds:seconds.current}}))
    window.scrollTo({top:0})
  }
  function openConfirm(event:MouseEvent<HTMLButtonElement>,where:'top'|'bottom'){
    if(missing!==undefined) {
      go(missing)
      setShowMissing(true)
      return
    }
    confirmTrigger.current=event.currentTarget
    setConfirm(where)
  }
  function cancelConfirm(){
    setConfirm(undefined)
    confirmTrigger.current?.focus({preventScroll:true})
  }
  function handIn(now:number){
    if(missing!==undefined||range.some(i=>checked[i])) return
    let next=practice
    for(const i of range) {
      if(needsSelf(i)) continue
      next=mark({...next,index:i},questions[i],target.page.group,now)
    }
    const pending=indexes.find(i=>!next.checked[i])
    const history=next.mathReview?.history??[]
    const sealed=!contrast
    setPractice({...next,index:sealed?pending??next.mathReview?.wrong[0]??0:index,mathReview:{...next.mathReview,wrong:next.mathReview?.wrong??[],
      submittedAt:contrast?undefined:now,seconds:seconds.current,history:history.map(e=>e.at===now?{...e,seconds:seconds.current}:e),sealed}})
    setConfirm(undefined)
    window.scrollTo({top:0})
  }
  const scratch=(i:number)=><WorkbookScratch key={i} index={i} question={questions[i]} objects={practice.scratch?.[i]}
    onChange={items=>setPractice(p=>setScratch(p,i,items))}/>
  const confirmation=confirm && <StickerCard role="group" aria-label="提交试卷" tone="paper" variant="soft" size="sm"
    className="flex flex-wrap items-center gap-3" onKeyDown={event=>{if(event.key==='Escape') cancelConfirm()}}>
    <div className="mr-auto">
      <strong>都填好了，交卷吗？</strong>
      <p className="text-sm text-text-secondary">交卷后不能改答案。{range.some(needsSelf) && '还有题目需要自己核对。'}</p>
    </div>
    <div className="ml-auto flex gap-2">
      <Button ref={cancelButton} size="3" color="gray" variant="soft" onClick={cancelConfirm}>再检查</Button>
      <HandInButton onHandIn={handIn}>确认交卷</HandInButton>
    </div>
  </StickerCard>
  return <>
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="tabular-nums">
          {contrast && <>对比练习 · 第 {start/2+1} 组 · </>}已填 {done.length}/{questions.length}
        </strong>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {sectionMenu}
          {contrast ? <Button ref={menuTrigger} variant="soft" onClick={()=>setMenu(true)}>
            <Grid2X2 size={16} aria-hidden/>题卡
          </Button> : <>
            {scratch(index)}
            <Button variant="soft" color="teal" aria-expanded={confirm==='top'} onClick={e=>openConfirm(e,'top')}>交卷</Button>
          </>}
        </div>
      </div>
      <Progress aria-label="已填" value={100*done.length/questions.length}/>
      {confirm==='top' && confirmation}
      {showMissing && missing===index && <p role="status" className="font-bold text-orange-800">
        还有 {questions.length-done.length} 道题没填完，先补上第 {index+1} 题吧。
      </p>}
      {note&&<p>{note}</p>}
      {shown.map(i=>{
        const q=questions[i]
        const entries=entriesFor(q,practice,i)
        const reviewed=contrast && !!checked[i]
        function edit(values:Parameters<typeof changeAnswer>[1]) {
          setConfirm(undefined)
          setPractice(p=>p.checked[i]?p:{...changeAnswer({...p,index:i},values),index:p.index})
        }
        return <StickerCard key={contrast?i:'exam'} className={contrast?'space-y-3':'space-y-4 sm:space-y-5'}>
          {contrast ? <div className="flex justify-between gap-2">
            <strong>第 {i+1} 题</strong>
            {scratch(i)}
          </div> : <div className="flex items-center justify-between gap-2">
            <Badge size="3" color="indigo" radius="full">第 {i+1} 题</Badge>
            <span className="text-sm text-text-secondary">交卷后统一批改</span>
          </div>}
          <h2 className={contrast?'text-lg font-bold':'text-lg font-bold leading-relaxed sm:text-xl'}>{q.prompt}</h2>
          <MathAnswer key={i} exam={!contrast} q={q} entries={entries} locked={!!checked[i]} errors={reviewed?mistakes(q,entries):[]} paddle={paddle}
            mapNotes={practice.mathReview?.mapNotes?.[i]} annotate={reviewed?undefined:strokes=>setPractice(p=>setMapNotes(p,i,strokes))}
            edit={edit} choose={letter=>edit([{text:letter,strokes:[]}])}/>
          {reviewed&&<><strong role="status">{statuses[i]}</strong><MathSolution q={q} entries={entries}/></>}
          {!contrast && <nav aria-label="试卷翻题" className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t-2 border-kid-line pt-4 sm:gap-4 sm:pt-5">
            <Button size={{initial:'2',xs:'3'}} variant="soft" color="gray" className="min-h-12 min-w-0 w-full"
              disabled={i===0} onClick={()=>go(i-1)}>
              <ChevronLeft size={18} aria-hidden className="hidden min-[360px]:block"/>上一题
            </Button>
            <Button ref={menuTrigger} variant="soft" color="indigo" data-soft-outline="none"
              className="min-h-12 tabular-nums" aria-label={`打开题卡，当前第 ${i+1} 题，共 ${questions.length} 题`}
              aria-haspopup="dialog" onClick={()=>setMenu(true)}>
              <Grid2X2 size={17} aria-hidden/>{i+1}/{questions.length}
            </Button>
            {i+1<questions.length ?
              <Button size={{initial:'2',xs:'3'}} className="min-h-12 min-w-0 w-full" onClick={()=>go(i+1)}>
                下一题<ChevronRight size={18} aria-hidden className="hidden min-[360px]:block"/>
              </Button> :
              <Button size={{initial:'2',xs:'3'}} color="teal" className="min-h-12 min-w-0 w-full"
                aria-expanded={confirm==='bottom'} onClick={e=>openConfirm(e,'bottom')}>交卷</Button>}
          </nav>}
          {confirm==='bottom' && confirmation}
        </StickerCard>
      })}
      {contrast&&indexes.every(i=>checked[i])&&<StickerCard tone="success">
        <p>本轮对比练习已完成，共答对 {statuses.filter(s=>s==='答对了').length} / {questions.length} 题。</p>
        {restartButton}
        <Button onClick={()=>setPractice(p=>({...p,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],sealed:true}}))}>逐题回顾</Button>
      </StickerCard>}
      {contrast && <div className="flex flex-wrap justify-between gap-2">
        <Button size="3" color="gray" variant="soft" disabled={!start} onClick={()=>go(start-shown.length)}>上一组</Button>
        {!checked[start]&&<HandInButton disabled={missing!==undefined} onHandIn={handIn}>核对这一组</HandInButton>}
        <Button size="3" disabled={start+shown.length>=questions.length} onClick={()=>go(start+shown.length)}>下一组</Button>
      </div>}
    </div>
    <AppDialog presentation="bottom-drawer" title="题卡" open={menu} onOpenChange={setMenu} returnFocusRef={menuTrigger}>
      <div className="flex flex-wrap gap-3">{indexes.map(i=><Button key={i} size="4" color={done.includes(i)?'teal':'gray'}
        variant={shown.includes(i)?'solid':'soft'} onClick={()=>go(i)}>{i+1} {done.includes(i)?'已填':'未填'}</Button>)}</div>
    </AppDialog>
  </>
}
