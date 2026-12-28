'use client'

import Link from 'next/link'
import { useState,useEffect } from 'react'
import { AppDialog, StickerCard, InlineHandwritingPad } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { basicPages, variantPages, examPages, mixedPages, mathQuestions, questionById, skillNames,
  type ReviewQuestion } from '@rosie/workbook'
import { accuracy, keyOf, mastery, percent, readHistory, selectMixed, summarize, type MathEvent } from './math-history'
import { MathFigure, MathSolution, RulerGuide, rulerSize } from './MathFigure'
import { waitForWorkbookSave } from './SaveIndicator'

const day=(at:number)=>new Date(at+8*3600000).toISOString().slice(0,10)
const item=(e:MathEvent)=>questionById.get(e.id)!
const auto=(e:MathEvent)=>!e.self
const rate=(events:MathEvent[])=>events.filter(e=>e.correct).length/events.length
const label=(events:MathEvent[])=>accuracy(events)+'（'+events.length+'题）'
const exercise='/workbook/'+mixedPages[3].key+'?mode='

export default function MathReport({owner,hidden}:{owner:string;hidden:Set<string>}) {
  const [events,setEvents]=useState<MathEvent[]>()
  const [error,setError]=useState(false)
  const [request,setRequest]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    waitForWorkbookSave(owner).then(()=>readHistory(owner,controller.signal)).then(rows=>{
      if(!controller.signal.aborted) setEvents(rows)
    }).catch(()=>{if(!controller.signal.aborted)setError(true)})
    return ()=>controller.abort()
  },[owner,request])
  if(error) return <p role="alert">历史记录读取失败。<Button onClick={()=>{setError(false);setRequest(n=>n+1)}}>重试</Button></p>
  if(!events) return <p role="status">正在汇总练习记录…</p>
  return <Analysis events={events} hidden={hidden}/>
}

function Analysis({events,hidden}:{events:MathEvent[];hidden:Set<string>}) {
  const [days,setDays]=useState(0)
  const [topic,setTopic]=useState<number>()
  const [detail,setDetail]=useState<ReviewQuestion>()
  const [today]=useState(()=>Date.now())
  const from=days?day(today-(days-1)*86400000):''
  const visible=events.filter(e=>day(e.at)>=from)
  const {first,latest}=summarize(events)
  const firsts=Array.from(first.values()).filter(e=>day(e.at)>=from)
  const objective=firsts.filter(auto)
  const reviewed=new Set(visible.map(e=>e.id))
  const incorrect=objective.filter(e=>!e.correct)
  const fixed=incorrect.filter(e=>latest.get(e.id)?.correct)
  const causes=new Map<string,number>()
  for(const e of incorrect) {
    const reason=e.reason??'错因待确认'
    causes.set(reason,(causes.get(reason)??0)+1)
  }
  const skills=skillNames.flatMap((names,t)=>names.map((name,s)=>{
    const key=t+'-'+s
    const rows=firsts.filter(e=>keyOf(item(e))===key)
    const covered=visible.some(e=>keyOf(item(e))===key)
    const status=mastery(rows)
    const again=rows.some(e=>{
      const last=latest.get(e.id)
      return last && !last.correct && last.at>e.at
    })||
      (rows.length>5&&rows.slice(-1).some(e=>!e.correct)&&mastery(rows.slice(0,-1))==='已掌握')
    return {key,name,t,s,rows,status,covered,again}
  }))
  const passed=skills.filter(s=>s.status==='已掌握')
  const weak=skills.filter(s=>s.status==='重点加强')
  const gaps=skills.filter(s=>!s.covered)
  const exams=examPages.map(page=>{
    const questions=mathQuestions(page)!
    const rows=firsts.filter(e=>questions.some(q=>q.id===e.id))
    return {page,questions,rows}
  })
  const suggestions=selectMixed(3,events,hidden)
  const suggested=new Map<string,number>()
  for(const q of suggestions) suggested.set(keyOf(q),(suggested.get(keyOf(q))??0)+1)
  const dates=Array.from(new Set(visible.map(e=>day(e.at))))
  const totals=[
    ['独立题目',reviewed.size,questionById.size],['变体覆盖',skills.length-gaps.length,skills.length],
    ['已掌握',passed.length,skills.length],['首次答对',objective.filter(e=>e.correct).length,objective.length],
    ['已订正',fixed.length,incorrect.length],['首次交卷',exams.filter(x=>x.rows.length).length,examPages.length],
  ] as const
  function dots(questions:ReviewQuestion[]) {
    return <div className="flex flex-wrap gap-2">{questions.map((q,i)=>{
      const e=first.get(q.id!),corrected=latest.get(q.id!)?.correct
      const seen=reviewed.has(q.id!)
      const state=!seen?'未练':!e?'无首答记录':e.self?'自评':e.correct?'首次正确':corrected?'已订正':'待订正'
      return <Button key={q.id} size="3" radius="full" variant="soft" disabled={!seen} aria-label={'第'+(i+1)+'题 '+state}
        color={!seen||!e?'gray':e.self?'blue':e.correct?'green':corrected?'orange':'red'} onClick={()=>setDetail(q)}>
        {i+1}
      </Button>
    })}</div>
  }
  return <div className="mx-auto max-w-3xl space-y-5 pb-5">
    <div className="flex gap-2">{[7,30,0].map(n=><Button key={n} size="3" variant={days===n?'solid':'soft'} aria-pressed={days===n}
      onClick={()=>setDays(n)}>{n?'近'+n+'天':'全部'}</Button>)}</div>
    <p className="text-sm">按上海日期统计。覆盖按本期练过的题去重，首答只算本期第一次遇到的新题。订正状态更新到今天。含自评的题组单列，旧进度不推算首答。</p>
    {!visible.length&&<StickerCard tone="paper">本期还没有新增判题记录。完成练习并同步后，这里会显示学习情况。</StickerCard>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {totals.map(([name,n,d])=><StickerCard key={name} size="sm" tone="sky" className="space-y-2">
        <p>{name}</p><strong className="text-xl">{n} / {d}</strong>
        <Progress aria-label={name} value={100*n/(d||1)} color="teal"/><span>{percent(n,d)}</span>
      </StickerCard>)}
    </div>
    <p>待加强 {weak.length} 类 · 未覆盖 {gaps.length} 类 · 含自评首答 {firsts.length-objective.length} 题</p>
    <StickerCard tone="paper" className="space-y-3">
      <h3 className="font-bold">每日练习量与新题正确率</h3>
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {dates.reverse().map(d=>{
          const rows=visible.filter(e=>day(e.at)===d)
          const newRows=objective.filter(e=>day(e.at)===d)
          return <div key={d} className="space-y-1 text-sm">
            <div className="flex flex-wrap justify-between gap-2"><span>{d} · {rows.length} 次</span><span>新题 {label(newRows)}</span></div>
            <Progress aria-label={d+'新题正确率'} value={newRows.length?100*rate(newRows):0} color="indigo"/>
          </div>
        })}
      </div>
    </StickerCard>
    <h3 className="text-lg font-bold">专项掌握度与覆盖地图</h3>
    <p className="text-sm">每类有效首答不足 3 题时暂不判定。低于 70% 重点加强，至少 5 题、正确率达到 90% 且最近 3 题全对才算掌握。其他情况继续巩固。</p>
    {basicPages.map((page,t)=>{
      const rows=objective.filter(e=>item(e).topic===t)
      const [base,variant,exam]=['基础','变体','试卷'].map(source=>rows.filter(e=>item(e).source===source))
      const group=skills.filter(s=>s.t===t)
      const gap=base.length>=3&&variant.length>=3&&rate(base)-rate(variant)>=.2-1e-9
      return <StickerCard key={page.key} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong>{page.group}</strong><Button variant="soft" size="3" aria-expanded={topic===t} onClick={()=>setTopic(topic===t?undefined:t)}>
            覆盖 {group.filter(s=>s.covered).length}/{group.length} · {topic===t?'收起':'展开'}
          </Button>
        </div>
        <p className="text-sm">基础 {label(base)} · 变体 {label(variant)} · 试卷 {label(exam)}</p>
        <p className="text-sm">掌握 {group.filter(s=>s.status==='已掌握').length} 类 · 待加强 {group.filter(s=>s.status==='重点加强').length} 类 · 未覆盖 {group.filter(s=>!s.covered).length} 类</p>
        {gap&&<Badge color="orange">变式掌握不稳定</Badge>}
        {topic===t&&<>
          <p className="text-sm">绿 · 首次正确　橙 · 订正通过　红 · 待订正　蓝 · 含自评　灰 · 未练或缺少首答记录</p>
          <strong>基础题</strong>{dots(mathQuestions(page)!)}
          {group.map(s=><div key={s.key} className="space-y-2 border-t-2 border-kid-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {hidden.has(mixedPages[3].key)||hidden.has(variantPages[t].key)?s.name:
                <Button asChild size="3" variant="soft"><Link prefetch={false} href={exercise+'skill-'+s.key}>{s.name} · 加练</Link></Button>}
              <span>{label(s.rows.filter(auto))} · {s.covered&&!s.rows.length?'本期仅复练':s.status}</span>
            </div>
            {s.again&&<Badge color="orange">需要复习</Badge>}
            {dots(mathQuestions(variantPages[t])!.filter(q=>q.skill===s.s))}
          </div>)}
          <p className="text-sm">题号显示专项题，变体正确率同时计入试卷中对应的新题。</p>
        </>}
      </StickerCard>
    })}
    <StickerCard tone="paper" className="space-y-3">
      <h3 className="font-bold">错因与订正</h3>
      <p>首次答错 {incorrect.length} 题 · 目前已订正 {fixed.length} 题</p>
      {Array.from(causes).sort((a,b)=>b[1]-a[1]).map(([why,n])=><p key={why}>{why} · {n} 题</p>)}
      {dots(incorrect.map(item))}
      {skills.map(s=>{
        const errors=s.rows.filter(e=>auto(e)&&!e.correct)
        if(!errors.length) return null
        const corrected=errors.flatMap(e=>events.find(x=>x.id===e.id&&x.correct&&x.at>e.at)??[])
        const after=Math.min(...corrected.map(e=>e.at))
        const fresh=s.rows.filter(e=>auto(e)&&e.at>after)
        return <p key={s.key}>{s.name} · 首错 {errors.length} 题 · 已订正 {errors.filter(e=>latest.get(e.id)?.correct).length} 题 · 订正后同类新题 {label(fresh)}</p>
      })}
    </StickerCard>
    <StickerCard className="space-y-4">
      <h3 className="font-bold">综合试卷 · 首次交卷</h3>
      {exams.map(({page,questions,rows})=><div key={page.key} className="space-y-2">
        <strong>{page.group} · {rows.length?label(rows.filter(auto)):'本期无首交'}</strong>
        {!!rows.length&&<>
          <p className="text-sm">用时约 {Math.ceil((rows[0].seconds??0)/60)} 分钟 · 含自评 {rows.filter(e=>e.self).length} 题 · 首错 {rows.filter(e=>!e.correct).length} 题 · 未自评 {questions.length-rows.length} 题</p>
          <div className="flex flex-wrap gap-2">{['基础','变体','提升'].map(level=>{
            const part=rows.filter(e=>item(e).level===level)
            return part.length?<Badge key={level}>{level} {part.filter(e=>e.correct).length}/{part.length}（含自评）</Badge>:null
          })}</div>
          {dots(questions)}
        </>}
      </div>)}
    </StickerCard>
    <StickerCard tone="sky" className="space-y-3">
      <h3 className="font-bold">本期提醒</h3>
      {!weak.length&&!gaps.length&&<p>已覆盖全部变体，可关注样本不足和需要复习的题型。</p>}
      {weak.length>0&&<p>优先巩固 {weak.slice(0,3).map(s=>s.name).join('、')}。</p>}
      {!!gaps.length&&<p>本期还没覆盖 {gaps.slice(0,4).map(s=>s.name).join('、')}{gaps.length>4?'等':''}。</p>}
      <h3 className="font-bold">下一轮建议 · 根据全部历史</h3>
      {Array.from(suggested).map(([key,n])=>{
        const rows=Array.from(first.values()).filter(e=>keyOf(item(e))===key)
        return <p key={key}>{skills.find(s=>s.key===key)?.name} · {n} 题 · {mastery(rows)}</p>
      })}
      {!!suggestions.length&&!hidden.has(mixedPages[3].key)&&<Button asChild size="3" color="teal">
        <Link prefetch={false} href={exercise+'suggest'}>按推荐练习 {suggestions.length} 题</Link>
      </Button>}
    </StickerCard>
    <AppDialog presentation="bottom-drawer" title="原题与作答记录" open={!!detail} onOpenChange={v=>{if(!v)setDetail(undefined)}}>
      {detail&&<div className="mx-auto max-w-xl space-y-4">
        <h3 className="font-bold">{detail.prompt}</h3><MathFigure figure={detail.figure}/>
        {detail.choices?.map((choice,i)=><p key={choice}>{'ABC'[i]}. {choice}</p>)}
        {events.filter(e=>e.id===detail.id).map((e,i)=><StickerCard key={i} size="sm" tone="paper">
          <p>{day(e.at)} · {e.source} · {e.legacy?'旧题复练':i?'再次作答':'首次作答'} · {e.correct?'正确':'错误'} {e.self?'（含自评）':''}</p>
          {e.answers.map((answer,j)=>answer&&<p key={j} className="whitespace-pre-line break-words">{detail.fields[j]?.label}　{answer}</p>)}
          {e.drawing&&detail.figure?.kind==='ruler'&&<InlineHandwritingPad fullWidth crossGuides compactTools
            canvasSize={rulerSize} guide={<RulerGuide origin={detail.figure.origin}/>} label="历史画图"
            strokes={e.drawing} readOnly onDrawingChange={()=>{}} onChange={()=>{}}/>}
        </StickerCard>)}
        <MathSolution q={detail}/>
      </div>}
    </AppDialog>
  </div>
}
