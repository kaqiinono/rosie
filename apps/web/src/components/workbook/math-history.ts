import { supabase } from '@rosie/core'
import { workErrors, mathReviewId, mixedPages, questionById, variantPages, variantPool, type ReviewQuestion } from '@rosie/workbook'
import type { Entry, Practice } from '../workbook-preview/practice'
import { handwrittenRuler, shapes } from './math-ruler'

export type MathEvent = {
  id:string
  at:number
  answers:string[]
  correct:boolean
  self:boolean
  reason?:string
  source:string
  seconds?:number
  legacy?:boolean
  drawing?:Entry['strokes']
}
export type MathState = {
  wrong:number[]
  mapNotes?:Record<number,Entry['strokes']>
  retry?:number[]
  history?:MathEvent[]
  legacy?:number[]
  ids?:string[]
  seconds?:number
  sealed?:boolean
  submittedAt?:number
}
export function selfField(q:ReviewQuestion,entry?:Entry) {
  if(q.figure?.kind==='ruler' && !handwrittenRuler(entry)) return undefined
  return q.fields.find(f=>f.kind==='drawing'||f.kind==='open')
}
export function record(p:Practice,q:ReviewQuestion,entries:(Entry|undefined)[],correct:boolean,source:string,at:number):MathEvent {
  const answers=entries.map((e,j)=>{
    const field=q.fields[j]
    if(e?.work) return [field.kind==='open'?e.text:'',...e.work,field.options?e.text:''].filter(Boolean).join('\n')
    return e?.ruler?.map((n,i)=>shapes[i]+' 在 '+n+' 厘米').join('，')??e?.text??''
  })
  const issue=q.fields.flatMap((f,j)=>{
    const rows=entries[j]?.work
    return f.work && rows?workErrors(f.work,rows):[]
  }).find(Boolean)
  const index='ABC'.indexOf(answers[0])
  const unitError=q.fields.some((f,j)=>f.kind==='equation'&&f.answer.includes('（')&&
    !answers[j].normalize('NFKC').replace(/[()。 .]/g,'').endsWith(f.answer.slice(-2,-1))&&
    [f.answer,...(f.alternatives??[])].some(a=>a.split('（')[0]===answers[j].normalize('NFKC').replace(/\s/g,'').replace(/[xX*]/g,'×').replace(/\//g,'÷').replace(/[()\u4e00-\u9fff]/g,'')))
  const second=answers[1]?.normalize('NFKC').replace(/\s/g,'').replace(/\//g,'÷')
  const wrongDivisor=!entries[1]?.work&&q.topic===8&&q.fields.length===2&&second?.includes('÷')&&
    second.split('÷')[1].split('=')[0]!==q.fields[1].answer.split('÷')[1]?.split('=')[0]
  const drawing=q.figure?.kind==='ruler' && handwrittenRuler(entries[0])?entries[0]?.strokes.map(stroke=>
    stroke.map(({x,y})=>({x:Math.round(x),y:Math.round(y)}))):undefined
  return {id:q.id!,at,answers,correct,source,self:!!selfField(q,entries[0]),drawing,
    seconds:q.source==='试卷'?p.mathReview?.seconds:undefined,
    legacy:p.mathReview?.legacy?.includes(p.index)||undefined,
    reason:correct?undefined:issue?.split('，')[0]||q.reasons?.[index]||q.traps?.[answers[0].normalize('NFKC').replace(/[ 个颗支瓶块盒方边面]/g,'')]||
      (unitError?'单位遗漏或错误':wrongDivisor?'换购时除数选错':drawing?'画图自评':entries[0]?.ruler?'图形位置错误':'错因待确认')}
}

function isMathEvent(value:unknown):value is MathEvent {
  if(!value || typeof value!=='object') return false
  const e=value as Record<string,unknown>
  return typeof e.id==='string' && Number.isFinite(e.at) && typeof e.source==='string' &&
    typeof e.correct==='boolean' && typeof e.self==='boolean' &&
    Array.isArray(e.answers) && e.answers.every(answer=>typeof answer==='string') &&
    (e.reason===undefined || typeof e.reason==='string') &&
    (e.seconds===undefined || Number.isFinite(e.seconds)) &&
    (e.legacy===undefined || typeof e.legacy==='boolean') &&
    (e.drawing===undefined || (Array.isArray(e.drawing) && e.drawing.every(stroke=>
      Array.isArray(stroke) && stroke.every(point=>Number.isFinite(point?.x) && Number.isFinite(point?.y)))))
}

export async function readHistory(owner:string,signal:AbortSignal) {
  const {data,error}=await supabase.from('workbook_progress').select('log:attempt->mathReview->history')
    .eq('user_id',owner).like('page_key',mathReviewId+'-%').abortSignal(signal)
  if(error) throw error
  return (data??[]).flatMap<unknown>(({log})=>Array.isArray(log)?log:[])
    .filter(isMathEvent).filter(e=>questionById.has(e.id)).sort((a,b)=>a.at-b.at)
}
export function summarize(events:MathEvent[]) {
  const first=new Map<string,MathEvent>(),latest=new Map<string,MathEvent>()
  for(const e of events) {
    if(!first.has(e.id)&&!e.legacy) first.set(e.id,e)
    latest.set(e.id,e)
  }
  return {first,latest}
}
export const percent=(n:number,d:number)=>d?Math.round(100*n/d)+'%':'—'
export const accuracy=(list:MathEvent[])=>percent(list.filter(e=>e.correct).length,list.length)
export const keyOf=(q:ReviewQuestion)=>q.topic+'-'+q.skill
export function mastery(list:MathEvent[]) {
  if(!list.length) return '尚未练习'
  const auto=list.filter(e=>!e.self)
  if(auto.length<3) return auto.length?'样本不足':'自评记录'
  const rate=auto.filter(e=>e.correct).length/auto.length
  return auto.length>=5&&rate>=.9&&auto.slice(-3).every(e=>e.correct)?'已掌握':rate<.7?'重点加强':'继续巩固'
}
export function shuffle<T>(list:T[]) {
  const result=[...list]
  for(let i=list.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1))
    ;[result[i],result[j]]=[result[j],result[i]]
  }
  return result
}

export function selectMixed(mode:number,events:MathEvent[],hidden:Set<string>,scope?:string) {
  const {first,latest}=summarize(events)
  const pool=variantPool.filter(q=>!hidden.has(variantPages[q.topic!].key))
  const skills=new Map<string,MathEvent[]>()
  for(const e of first.values()) {
    const q=questionById.get(e.id)!
    if(q.skill==null) continue
    const key=keyOf(q)
    if(!skills.has(key)) skills.set(key,[])
    skills.get(key)!.push(e)
  }
  function risk(q:ReviewQuestion) {
    const rows=skills.get(keyOf(q))??[]
    const auto=rows.filter(r=>!r.self)
    if(!auto.length) return rows.length?0:.25
    if(auto.some(r=>latest.get(r.id)?.correct===false)) return 1+auto.filter(r=>!r.correct).length/auto.length
    return auto.filter(r=>!r.correct).length/auto.length
  }
  const seen=(q:ReviewQuestion)=>Number(latest.has(q.id!))
  const byFresh=(a:ReviewQuestion,b:ReviewQuestion)=>seen(a)-seen(b)
  const candidates=(mode===3?pool:shuffle(pool)).sort(byFresh)
  if(scope) return candidates.filter(q=>keyOf(q)===scope)
  if(mode===0) return shuffle(variantPages.flatMap((_,i)=>candidates.find(q=>q.topic===i)??[]))
  if(mode===2) {
    // Each pair uses the same sample parameters, with a different question.
    const pairs=[[6,0,1],[6,1,2],[7,3,4],[8,0,1],[0,1,2],[2,0,5],[3,0,1],[8,4,5]]
    const out:ReviewQuestion[]=[]
    for(const [topic,a,b] of shuffle(pairs)) {
      const group=pool.filter(q=>q.topic===topic)
      const left=group.filter(q=>q.skill===a),right=group.filter(q=>q.skill===b)
      const pair=shuffle(left.map(q=>[q,right.find(r=>r.sample===q.sample)!])).filter(set=>set.every(q=>!out.includes(q)))
        .sort((x,y)=>x.filter(q=>seen(q)).length-y.filter(q=>seen(q)).length)[0]
      if(pair) out.push(...pair)
      if(out.length===10) break
    }
    return out
  }
  const position=new Map(pool.map((q,i)=>[q.id,i]))
  const ordered=[...candidates].sort((a,b)=>risk(b)-risk(a)||byFresh(a,b)||
    (mode===3?(position.get(a.id)!%5)-(position.get(b.id)!%5):0))
  const output:ReviewQuestion[]=[]
  function take(list:ReviewQuestion[],count:number,cap:number) {
    for(const q of list) {
      if(output.includes(q)||output.filter(o=>keyOf(o)===keyOf(q)).length>=cap) continue
      output.push(q)
      if(!--count) break
    }
  }
  if(mode===3) {
    take(ordered.filter(q=>risk(q)>.25&&!seen(q)),9,3)
    if(output.length<15) take(ordered.filter(q=>!seen(q)),15-output.length,1)
    if(output.length<15) take(ordered.filter(q=>!seen(q)),15-output.length,3)
    if(output.length<15) take(ordered,15-output.length,5)
    return output
  }
  take(ordered.filter(q=>skills.has(keyOf(q))&&risk(q)>0),5,2)
  take(ordered.filter(q=>!seen(q)&&skills.get(keyOf(q))?.some(e=>!e.correct)),3,3)
  take(candidates,10-output.length,5)
  return shuffle(output)
}
export const mixedIndex=(pageKey:string)=>mixedPages.findIndex(p=>p.key===pageKey)
