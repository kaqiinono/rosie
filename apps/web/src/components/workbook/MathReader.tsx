'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from '@rosie/core'
import { MathTopicIcon } from './art/MathTopicIcon'
import { WorkbookIcon } from './art/WorkbookIcon'
import { AppDialog, PracticeCompanion, Check, Grid2X2, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { examPages, questionById, variantPages, mathReviewBook, progress, progressKey, type Book, type RecordRow, shelfHref, type Page, type ReviewQuestion } from '@rosie/workbook'
import { Paddle } from '../workbook-preview/paddle'
import { fresh, setScratch, type Practice } from '../workbook-preview/practice'
import WorkbookScratch from './WorkbookScratch'
import { SaveIndicator, waitForWorkbookSave, type Target, type WorkbookSaveHandle } from './SaveIndicator'
import RestartSection from './RestartSection'
import WorkbookSectionMenu, { useSectionSwitch } from './WorkbookSectionMenu'
import { MathSectionMenu } from './MathSectionMenu'
import { MathAnswer } from './MathAnswer'
import { MathSolution } from './MathFigure'
import { changeAnswer, entriesFor, mark, mathStatus, mistakes, ready, restart, setMapNotes } from './math-attempt'
import { rulerComplete } from './math-ruler'

import { mixedIndex, readHistory, selectMixed, selfField } from './math-history'
import { BatchExercise } from './BatchExercise'

type TextBook = {
  book:Book
  pages:Page[]
  records?:RecordRow[]
  original:ReactNode
  notice:ReactNode
  back?:{page:Page;index:number;number?:string}
}
type Props = { owner:string; page:Page; questions:ReviewQuestion[]; mode?:string; focus?:number; textBook?:TextBook }

export default function MathReader({owner,page,questions,mode,focus=-1,textBook}:Props) {
  const directory=shelfHref(textBook?.book ?? mathReviewBook)
  const [target,setTarget] = useState<Target & {round:ReviewQuestion[];replacement?:ReviewQuestion[]}>()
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
          .eq('user_id',owner).eq('page_key',progressKey(page.key)).abortSignal(signal).maybeSingle(),
        supabase.from('workbook_moderation').select('status,note').eq('page_key',page.key).abortSignal(signal).maybeSingle(),
      ])
      if (signal.aborted) return
      if (row.error || flag.error) throw Error('读取失败')
      if (flag.data?.status==='hold') { setError('这个专项已暂停。');return }
      setNote(flag.data?.note ?? '')
      const initial:Practice = row.data?.attempt ?? fresh()
      const wrong:number[] = row.data?.summary?.wrong ?? []
      const previous=initial.mathReview
      const retry=previous?.retry
      const legacy=previous?.legacy??(previous?.history?[]:questions.flatMap((_,i)=>initial.checked[i]||wrong.includes(i)?[i]:[]))
      initial.mathReview={...previous,legacy,wrong,retry:retry?.some(i=>!initial.checked[i])?retry:undefined}
      const mix=mixedIndex(page.key)
      let round=questions,replacement:ReviewQuestion[]|undefined
      if(mix>=0) {
        const {data,error}=await supabase.from('workbook_moderation').select('page_key').eq('status','hold').abortSignal(signal)
        if(error) throw error
        const hidden=new Set<string>((data??[]).map(r=>r.page_key))
        const ids=previous?.ids
        const scope=mix===3 && mode?.startsWith('skill-')?mode.slice(6):undefined
        const newRound=mode==='restart'||!!scope||mode==='suggest'
        const saved=ids?.flatMap(id=>questionById.get(id)??[])??[]
        const blocked=saved.some(q=>q.source!=='变体'||hidden.has(variantPages[q.topic!].key))
        if(!ids?.length||newRound) {
          const list=selectMixed(mix,await readHistory(owner,signal),hidden,scope)
          if(!list.length || mix===2&&list.length<2) {setError('当前没有可练习的题目。');return}
          if(!ids?.length) {
            round=list
            initial.mathReview.ids=list.map(q=>q.id!)
          } else replacement=list
        }
        if(ids?.length) {
          if(blocked||saved.length!==ids.length) {
            if(!replacement) {setError('本轮部分题目暂停开放，请返回目录换一组。');return}
            round=replacement
            initial.index=0
            initial.mathReview.retry=undefined
          } else round=saved
        }
      }
      if(signal.aborted) return
      const indexes=initial.mathReview.retry??round.map((_,i)=>i)
      if (!indexes.includes(initial.index)) initial.index=indexes[0]
      if (indexes.includes(focus)) initial.index=focus
      else if (initial.checked[initial.index]) {
        initial.index = indexes.find(i=>i>initial.index && !initial.checked[i]) ??
          indexes.find(i=>!initial.checked[i]) ?? initial.index
      }
      setTarget({owner,page,storageKey:progressKey(page.key),initial,wrong,revision:row.data?.revision ?? 0,round,replacement})
    }
    load().catch(()=>{if (!signal.aborted) setError('未能读取进度，已暂停写入。')})
    return ()=>controller.abort()
  },[owner,page,questions,retry,mode,focus])
  if (!target) return <PageShell title={page.group} backHref={directory}>
    <p role="status">{error || '正在打开专项…'}</p>
    {error && <Button onClick={()=>{setError('');setRetry(n=>n+1)}}>重试</Button>}
  </PageShell>
  return <Exercise target={target} initial={target.round} replacement={target.replacement} mode={mode} note={note} textBook={textBook}/>
}

function Exercise({target,initial,replacement,mode,note,textBook}:{target:Target;initial:ReviewQuestion[];replacement?:ReviewQuestion[];mode?:string;note:string;textBook?:TextBook}) {
  const directory=shelfHref(textBook?.book ?? mathReviewBook)
  const [run,setRun] = useState(0)
  const [questions,setQuestions]=useState(initial)
  const page=target.page
  const exam=examPages.includes(page)
  const contrast=mixedIndex(page.key)===2
  const source=page.group
  const unavailable=!!replacement&&replacement===initial
  const [practice,setPractice] = useState(target.initial)
  const saveRef = useRef<WorkbookSaveHandle>(null)
  const reviewRef=useRef<HTMLDivElement>(null)
  const sections = useSectionSwitch(page,saveRef)
  const [paddle] = useState(()=>new Paddle(()=>{}))
  useEffect(()=>()=>paddle.close(),[paddle])
  const waitingSelf=exam&&target.initial.mathReview?.sealed&&!target.initial.mathReview.retry&&
    initial.some((_,i)=>!target.initial.checked[i])
  const [confirm,setConfirm] = useState(!waitingSelf&&(!!replacement || mode==='restart' || (mode==='retry' && target.wrong.length>0)))
  const [selfReview,setSelfReview] = useState(false)
  const [menu,setMenu] = useState(false)
  const [editing,setEditing] = useState(false)
  const {index,checked,mathReview} = practice
  const indexes = mathReview?.retry ?? questions.map((_,i)=>i)
  const q = questions[index]
  const entries = entriesFor(q,practice,index)
  const canCheck = ready(q,entries)
  const hasWork = q.fields.some(f=>f.work)
  const graded = !!checked[index]
  const locked = graded && !editing
  const statuses = questions.map((_,i)=>mathStatus(practice,i))
  const correct = statuses[index]==='答对了'
  const self = selfField(q,entries[0])
  const pointRuler = q.figure?.kind==='ruler' && !self
  const sealedExam = !!(exam && mathReview?.sealed && !mathReview.retry)
  const checkingSelf = !!self && !locked && (selfReview || sealedExam)
  const showSolution = locked || checkingSelf
  const errors = showSolution ? mistakes(q,entries) : []
  const total = indexes.length
  const finished = indexes.filter(i=>checked[i]).length
  const score = indexes.filter(i=>statuses[i]==='答对了').length
  const wrong=indexes.filter(i=>checked[i] && statuses[i]==='再想想')
  const pending=indexes.filter(i=>!checked[i])
  const nextWrong=wrong.find(i=>i>index)??wrong.find(i=>i!==index)
  const next = indexes.find(i=>i>index && !checked[i]) ?? indexes.find(i=>!checked[i] && i!==index)
  const position = indexes.indexOf(index)
  function go(i:number) {
    setMenu(false)
    setSelfReview(false)
    setEditing(false)
    setPractice(prev=>({...prev,index:i}))
    window.scrollTo({top:0})
  }
  function review(i:number) {
    go(i)
    requestAnimationFrame(()=>{
      const root=reviewRef.current
      const item=root?.querySelector<HTMLElement>('[data-math-mistake]')??root
      item?.focus({preventScroll:true})
      item?.scrollIntoView({block:'center'})
    })
  }
  function submit(selfCorrect?:boolean) {
    setSelfReview(false)
    setEditing(false)
    const at=exam&&!mathReview?.retry&&mathReview?.submittedAt?mathReview.submittedAt:Date.now()
    setPractice(prev=>mark(prev,q,source,at,selfCorrect))
  }
  function start(reset:boolean) {
    if(!reset&&unavailable) {window.location.assign(directory);return}
    if (reset) {
      setRun(n => n+1)
      const cleared=restart(practice,mode==='retry')
      if(!replacement&&mode==='restart'&&mixedIndex(page.key)>=0) cleared.mathReview={...cleared.mathReview,wrong:[],ids:questions.map(q=>q.id!)}
      if(replacement) {
        setQuestions(replacement)
        cleared.mathReview={...cleared.mathReview,wrong:[],ids:replacement.map(q=>q.id!)}
      }
      setPractice(cleared)
    }
    setConfirm(false)
    window.history.replaceState(null,'',window.location.pathname)
  }
  const confirmation=<AppDialog presentation="bottom-drawer" title={mode==='retry'?'错题重练':'开始新一轮'} open={confirm} onOpenChange={value=>{if(!value) start(false)}}>
    <p className="mb-4">{mode==='retry'?
      '将重新练习本轮的 '+target.wrong.length+' 道错题。':
      '替换当前这组的作答和草稿。历史记录和其他练习保持不变。'}</p>
    <div className="flex gap-3">
      <Button variant="soft" color="gray" onClick={()=>start(false)}>{unavailable?'返回目录':'保留原练习'}</Button>
      <Button color="teal" onClick={()=>start(true)}>确认开始</Button>
    </div>
  </AppDialog>
  if(unavailable&&confirm) return confirmation
  const batch=(exam||contrast)&&!mathReview?.retry&&!mathReview?.sealed
  const before=textBook?.pages.filter(p=>p.page<page.page).at(-1)
  const after=textBook?.pages.find(p=>p.page>page.page)
  const sectionMenu=textBook ? <WorkbookSectionMenu book={textBook.book} pages={textBook.pages} current={page}
    records={textBook.records} saveRef={saveRef} disabled={sections.busy} onOpen={()=>setMenu(false)}
    progress={progress(statuses,checked,mathReview?.wrong??[])}/> : <MathSectionMenu owner={target.owner} current={page} menu={sections}
    started={practice!==target.initial || !!target.revision} done={questions.every((_,i)=>checked[i])}/>
  const group = textBook ? textBook.pages.filter(p=>p.group===page.group) : [page]
  const restartButton = questions.every((_,i)=>checked[i]) && (!textBook || textBook.records) && <>
    {group.length > 1 && <RestartSection current={page} pages={[page]} singlePage saveRef={saveRef} disabled={sections.busy}/>}
    <RestartSection current={page} pages={group} records={textBook?.records} saveRef={saveRef} disabled={sections.busy}/>
  </>
  const back=textBook?.back
  return <PageShell title={target.page.group} backHref={directory} backLabel={textBook?'返回练习册':'返回专项列表'} width="narrow"
    icon={textBook?<WorkbookIcon book={textBook.book}/>:<MathTopicIcon id={page.key}/>}
    actions={<SaveIndicator target={target} practice={practice} statuses={statuses} saveRef={saveRef}/>}>
    <PracticeCompanion key={run} subject="math" track="workbook" compact />
    {batch?<BatchExercise {...{target,practice,setPractice,questions,paddle,contrast,note,sectionMenu,restartButton}}
      paused={confirm} switching={sections.open}/>:<>
    <div className="mx-auto max-w-2xl space-y-4">
      {sealedExam && <StickerCard tone="sky" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-lg">本卷报告</strong>
          <span className="text-sm text-text-secondary">用时约 {Math.ceil((mathReview?.seconds??0)/60)} 分钟</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge size="3" color="green">答对 {score} 题</Badge>
          <Badge size="3" color="orange">错题 {wrong.length} 道</Badge>
          {!!pending.length && <Badge size="3" color="indigo">待自评 {pending.length} 道</Badge>}
        </div>
        {!!wrong.length && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="查看错题">
          <strong className="text-orange-800">看错题</strong>
          {wrong.map(i=><Button key={i} size="3" className="min-h-11" color="orange"
            variant={i===index?'solid':'soft'} aria-current={i===index?'step':undefined} onClick={()=>review(i)}>第 {i+1} 题</Button>)}
        </div>}
        {!!pending.length && <div className="flex flex-wrap items-center gap-2" role="group" aria-label="待自评题目">
          <strong>去自评</strong>
          {pending.map(i=><Button key={i} size="3" className="min-h-11" color="indigo"
            variant={i===index?'solid':'soft'} aria-current={i===index?'step':undefined} onClick={()=>go(i)}>第 {i+1} 题</Button>)}
        </div>}
        {(['基础','变体','提升'] as const).map(level=>{
          const part=indexes.filter(i=>questions[i].level===level&&checked[i])
          return part.length?<Badge key={level} className="mr-2">{level} {part.filter(i=>statuses[i]==='答对了').length}/{part.length}</Badge>:null
        })}
      </StickerCard>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3">
          <strong>{mathReview?.retry?'错题重练 · ':''}{textBook?'P'+page.page+' · 原题 '+q.number:'第 '+(index+1)+' 题'}</strong>
          <span className="text-sm">已练 {finished}/{total} · 答对 {score}</span>
        </div>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {sectionMenu}
          {textBook?.original}
          <WorkbookScratch key={index} question={q} index={index} objects={practice.scratch?.[index]}
            onChange={items=>setPractice(prev=>setScratch(prev,index,items))}/>
          <Button variant="soft" onClick={()=>setMenu(true)}><Grid2X2 size={16} aria-hidden/>题卡</Button>
        </div>
      </div>
      <Progress aria-label="专项进度" value={100*finished/total} color="teal"/>
      {waitingSelf&&finished<total&&<p>请先核对剩余自评题，完成后可重练。</p>}
      {textBook?.notice}
      {back && index===0 && <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
        <span>续题已合并到上页</span>
        <Button variant="soft" color="teal" disabled={sections.busy}
          onClick={()=>void sections.go(back.page,back.index)}>接着练上页第 {back.number} 题</Button>
        {sections.footer}
      </div>}
      {note && <p className="text-sm text-orange-800">{note}</p>}
      <StickerCard className="space-y-4">
        <h2 className="text-lg font-bold leading-relaxed">{q.prompt}</h2>
        <div ref={reviewRef} tabIndex={-1} className="scroll-mt-20">
        <MathAnswer key={index} exam={sealedExam} q={q} entries={entries} locked={showSolution || sealedExam} errors={errors} paddle={paddle}
          mapNotes={mathReview?.mapNotes?.[index]} annotate={sealedExam?undefined:strokes=>setPractice(p=>setMapNotes(p,index,strokes))}
          modifyRuler={locked && !sealedExam ? ()=>setEditing(true) : undefined}
          edit={items=>{
            const auto=pointRuler && rulerComplete(items[0])
            const at=Date.now()
            if(auto) setEditing(false)
            setPractice(prev=>{
              if(prev.index!==index || prev.checked[index]!==checked[index]) return prev
              const next=changeAnswer(prev,items)
              return auto ? mark(next,q,source,at) : next
            })
          }}
          choose={letter=>{
            setEditing(false)
            const at=Date.now()
            setPractice(prev=>mark(changeAnswer(prev,[{text:letter,strokes:[]}]),q,source,at))
          }}/>
        </div>
        {locked ? <div className="flex flex-wrap items-center gap-2">
          <Badge size="3" color={correct?'green':'orange'} role="status">{correct?'答对了':errors.length?'这道题需要订正':'还要练习'}</Badge>
          {sealedExam && nextWrong!==undefined && <Button variant="soft" color="orange" onClick={()=>review(nextWrong)}>下一道错题</Button>}
          {self && <span className="text-sm">{!correct && !errors.length?'自评时选了“还要练习”，可以再对照下面的参考答案。':self.kind==='open'?'含自评':'自评'}</span>}
          {(!exam || mathReview?.retry) && <Button variant="soft" color="gray" onClick={()=>setEditing(true)}>修改作答</Button>}
        </div> : checkingSelf ? <div className="space-y-2">
          {errors.length>0 && <p className="font-bold text-orange-800">第 {errors.map(i=>i+1).join('、')} 问需要订正。本组记为错题。</p>}
          <p>{textBook?'请核对每一问，图形和开放题可以有不同的正确答法。':self.kind==='drawing'?'请核对图形和位置。':'请对照价目表，检查自编问题、商品单价、算式和单位是否对应。'}</p>
        </div> : <div className="flex flex-wrap items-center gap-2">
          {!q.choices && !pointRuler && <Button size="3" color="teal" disabled={!canCheck}
            className={hasWork?'min-h-12 w-full':undefined}
            onClick={()=>self?setSelfReview(true):submit()}>{hasWork && <Check size={20} aria-hidden/>}{self?'对照答案':'检查本题'}</Button>}
          {editing && graded && <Button color="gray" variant="soft" onClick={()=>setEditing(false)}>取消修改</Button>}
          {!canCheck && !q.choices && (!hasWork || q.fields.length>1 || entries.some(e=>e?.mathInk!==undefined || (e?.work?.length??0)>1)) && <span className="text-sm text-text-secondary">
            {pointRuler?'放好三个图形后自动检查。':
              entries.some(e=>e?.mathInk!==undefined)?'请先识别手写的字。':
              self?.kind==='drawing'?'画完并填好各栏再核对。':
              q.fields[0].kind==='category'?'请给每个图案分类。':
              hasWork?'请填完各栏，多余的空行可以删除。':
              q.fields.every(f=>f.options)?'点选答案后检查。':'请填完各栏。'}
          </span>}
        </div>}
        {showSolution && <MathSolution q={q} entries={entries}/>}
        {checkingSelf && <div className="flex flex-wrap gap-3">
          <Button color="orange" size="3" onClick={()=>submit(false)}>还要练习</Button>
          <Button color="teal" size="3" onClick={()=>submit(true)}>{textBook?'核对无误':self.kind==='drawing'?'画对了':'自编题正确'}</Button>
          {!sealedExam && <Button color="gray" variant="soft" onClick={()=>setSelfReview(false)}>修改作答</Button>}
        </div>}
      </StickerCard>
      {finished===total && <StickerCard tone="success" className="space-y-2">
        <strong>{mathReview?.retry?'本轮错题已练完':textBook?'本页已完成':'本专项已完成'} · 正确率 {Math.round(100*score/total)}%</strong>
        <p>答对 {score} 题，{total-score} 题需巩固。</p>
        {restartButton}
        <Button asChild color="teal"><Link href={directory}>{textBook?'返回练习册':'返回专项列表'}</Link></Button>
      </StickerCard>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button size="3" variant="soft" color="gray" disabled={position<=0} onClick={()=>go(indexes[position-1])}>上一题</Button>
        {mathReview?.retry && (!(exam||contrast)||finished===total) && <Button variant="soft" color="indigo" onClick={()=>{
          setPractice(prev=>({...prev,mathReview:{...prev.mathReview,wrong:prev.mathReview?.wrong ?? [],retry:undefined}}))
        }}>查看全部题</Button>}
        {next!==undefined && locked ?
          <Button size="3" color="teal" onClick={()=>go(next)}>{sealedExam?'下一道自评题':'下一道未练题'}</Button> :
          <Button size="3" variant="soft" disabled={position>=total-1} onClick={()=>go(indexes[position+1])}>下一题</Button>}
      </div>
      {textBook && <div className="flex flex-wrap items-center justify-center gap-3">
        {before && <Button variant="soft" disabled={sections.busy} onClick={()=>void sections.go(before)}>上一页 · P{before.page}</Button>}
        {after && <Button variant={finished===total?'solid':'soft'} color="teal" disabled={sections.busy}
          onClick={()=>void sections.go(after)}>{after.group===page.group?'下一页':'下一专项'} · P{after.page}</Button>}
        {(!back||index!==0) && sections.footer}
      </div>}
    </div>
    <AppDialog title="题卡" presentation="bottom-drawer" open={menu} onOpenChange={setMenu}>
      <p className="mb-3">绿色为答对，橙色为错题，{sealedExam?'紫色为待自评':'灰色为未提交'}。</p>
      <div className="flex flex-wrap gap-3">{indexes.map(i=>
        <Button key={i} size="4" variant={i===index?'solid':'soft'} aria-current={i===index?'step':undefined}
          color={!checked[i]?(sealedExam?'indigo':'gray'):statuses[i]==='答对了'?'green':'orange'}
          onClick={()=>sealedExam && wrong.includes(i)?review(i):go(i)}>{questions[i].number??i+1}</Button>)}</div>
    </AppDialog>
    </>}
    {confirmation}
  </PageShell>
}
