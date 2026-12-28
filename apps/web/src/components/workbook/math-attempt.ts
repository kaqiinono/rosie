import { record } from './math-history'
import { handwrittenRuler, rulerComplete, rulerTargets } from './math-ruler'
import { workErrors, type ReviewQuestion } from '@rosie/workbook'
import { clearScratch, fresh, type Entry, type Practice, type Status } from '../workbook-preview/practice'

export function entriesFor(q:ReviewQuestion,p:Practice,i:number) {
  return q.fields.map((_,j)=>p.answers[i+'-'+j])
}

export function ready(q:ReviewQuestion,entries:(Entry|undefined)[]) {
  if(entries.some(entry=>entry?.mathInk!==undefined)) return false
  if(q.figure?.kind==='ruler') return handwrittenRuler(entries[0]) || rulerComplete(entries[0])
  if (q.figure?.kind==='animals' && q.fields[0].kind==='category') {
    return entries.flatMap(e=>e?.text.split('、').filter(Boolean) ?? []).length===q.figure.animals.length
  }
  return q.fields.every((f,j)=>{
    const entry=entries[j]
    if(f.work) {
      if(!entry || ((f.work==='free'||f.options) && !entry.text.trim())) return false
      if(!entry.work) return f.work!=='free' && !f.options && /[=＝]/.test(entry.text)
      return entry.work.length>0 && entry.work.every(line=>line.trim())
    }
    return f.kind==='drawing' ? !!entry?.strokes.length :
      f.kind==='equation' && f.options ? entry?.text.length===2 : !!entry?.text.trim()
  })
}

function normalize(text:string) {
  return text.normalize('NFKC').replace(/\s/g,'').replace(/[xX*]/g,'×').replace(/\//g,'÷')
    .replace(/−/g,'-').replace(/[。.]$/,'').replace(/\(([\u4e00-\u9fff])\)$/,'$1')
}

export function mistakes(q:ReviewQuestion,entries:(Entry|undefined)[]) {
  if(q.figure?.kind==='ruler' && !handwrittenRuler(entries[0])) {
    return rulerTargets(q.figure).flatMap((n,i)=>entries[0]?.ruler?.[i]===n?[]:[i])
  }
  const values=entries.map(entry=>normalize(entry?.text??''))
  return q.fields.flatMap((field,j)=>{
    const rows=entries[j]?.work
    if(field.work && rows) {
      if(!rows.length || workErrors(field.work,rows).some(Boolean)) return [j]
      if(!field.options) return []
    }
    if (field.kind==='drawing' || field.kind==='open') return []
    const text = values[j]
    if (field.accept) return field.accept(text,values) ? [] : [j]
    const accepted = [field.answer,...(field.alternatives ?? [])]
    if (!accepted.some(item=>normalize(item)===text)) return [j]
    if (field.kind==='reading') {
      const formula = normalize(entries[j-1]?.text ?? '')
      const first = Number(formula[0])
      if (text[0]!=='零一二三四五六七八九'[first]) return [j]
    }
    return []
  })
}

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
