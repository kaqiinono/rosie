import { record } from './math-history'
import type { ReviewQuestion } from '@rosie/workbook'
import { clearScratch, fresh, type Entry, type Practice, type Status } from '../workbook-preview/practice'

import { entriesFor, mistakes } from './math-grading'
export { entriesFor, ready, referenceAnswer, correctionReason, mistakes } from './math-grading'

export function mathStatus(p:Practice,i:number):Status {
  if (!p.checked[i]) return '未做'
  return p.reviews[i]?.result==='正确' ? '答对了' : '再想想'
}

export function setMapNotes(p:Practice,i:number,strokes:Entry['strokes']):Practice {
  const mapNotes={...p.mathReview?.mapNotes}
  if(strokes.length) mapNotes[i]=strokes
  else delete mapNotes[i]
  return {...p,mathReview:{...p.mathReview,wrong:p.mathReview?.wrong??[],mapNotes}}
}

export function changeAnswer(p:Practice,entries:Record<number,Entry>):Practice {
  const i = p.index
  const answers = {...p.answers}
  for (const [j,entry] of Object.entries(entries)) answers[i+'-'+j]=entry
  if (!p.checked[i]) return {...p,answers}
  return {...p,answers,checked:{...p.checked,[i]:false},reviews:{...p.reviews,[i]:undefined}}
}

export function mark(p:Practice,q:ReviewQuestion,source:string,at:number,selfCorrect?:boolean):Practice {
  const i = p.index
  const correct = !mistakes(q,entriesFor(q,p,i)).length && (selfCorrect ?? true)
  const wrong = new Set(p.mathReview?.wrong)
  if (correct) wrong.delete(i)
  else wrong.add(i)
  return {...p,checked:{...p.checked,[i]:true},
    reviews:{...p.reviews,[i]:{result:correct?'正确':'错误',self:selfCorrect!==undefined}},
    mathReview:{...p.mathReview,history:q.id ? [...(p.mathReview?.history??[]),record(p,q,entriesFor(q,p,i),correct,source,at)] : p.mathReview?.history,
      wrong:[...wrong].sort((a,b)=>a-b)}}
}

export function restart(p:Practice,retry:boolean):Practice {
  const wrong = p.mathReview?.wrong ?? []
  if (!retry) return {...fresh(),mathReview:{wrong:[],legacy:p.mathReview?.legacy,history:p.mathReview?.history}}
  const remaining = new Set(wrong)
  const answers = Object.fromEntries(Object.entries(p.answers).filter(([key])=>!remaining.has(Number(key.split('-')[0]))))
  const checked = {...p.checked}, reviews = {...p.reviews}
  const mapNotes={...p.mathReview?.mapNotes}
  for (const i of wrong) { delete checked[i]; delete reviews[i]; delete mapNotes[i] }
  return {...clearScratch(p,wrong),index:wrong[0] ?? 0,answers,checked,reviews,mathReview:{...p.mathReview,mapNotes,wrong,retry:wrong,sealed:true}}
}
