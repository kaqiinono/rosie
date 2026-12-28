import type { ReviewQuestion } from '@rosie/workbook'
import { clearScratch, fresh, type Entry, type Practice, type Status } from '../workbook-preview/practice'

export function entriesFor(q:ReviewQuestion,p:Practice,i:number) {
  return q.fields.map((_,j)=>p.answers[i+'-'+j])
}

export function ready(q:ReviewQuestion,entries:(Entry|undefined)[]) {
  if (q.figure?.kind==='animals') {
    return entries.flatMap(e=>e?.text.split('、').filter(Boolean) ?? []).length===q.figure.animals.length
  }
  return q.fields.every((f,j)=>f.kind==='drawing' ? !!entries[j]?.strokes.length : !!entries[j]?.text.trim())
}

function normalize(text:string) {
  return text.normalize('NFKC').replace(/\s/g,'').replace(/[xX*]/g,'×').replace(/\//g,'÷')
    .replace(/[。.]$/,'').replace(/\(([\u4e00-\u9fff])\)$/,'$1')
}

export function mistakes(q:ReviewQuestion,entries:(Entry|undefined)[]) {
  return q.fields.flatMap((field,j)=>{
    if (field.kind==='drawing' || field.kind==='open') return []
    const text = normalize(entries[j]?.text ?? '')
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

export function changeAnswer(p:Practice,entries:Record<number,Entry>):Practice {
  const i = p.index
  const answers = {...p.answers}
  for (const [j,entry] of Object.entries(entries)) answers[i+'-'+j]=entry
  if (!p.checked[i]) return {...p,answers}
  return {...p,answers,checked:{...p.checked,[i]:false},reviews:{...p.reviews,[i]:undefined}}
}

export function mark(p:Practice,q:ReviewQuestion,selfCorrect?:boolean):Practice {
  const i = p.index
  const correct = !mistakes(q,entriesFor(q,p,i)).length && (selfCorrect ?? true)
  const wrong = new Set(p.mathReview?.wrong)
  if (correct) wrong.delete(i)
  else wrong.add(i)
  return {...p,checked:{...p.checked,[i]:true},
    reviews:{...p.reviews,[i]:{result:correct?'正确':'错误',self:selfCorrect!==undefined}},
    mathReview:{...p.mathReview,wrong:[...wrong].sort((a,b)=>a-b)}}
}

export function restart(p:Practice,retry:boolean):Practice {
  const wrong = p.mathReview?.wrong ?? []
  if (!retry) return {...fresh(),mathReview:{wrong:[]}}
  const remaining = new Set(wrong)
  const answers = Object.fromEntries(Object.entries(p.answers).filter(([key])=>!remaining.has(Number(key.split('-')[0]))))
  const checked = {...p.checked}, reviews = {...p.reviews}
  for (const i of wrong) { delete checked[i]; delete reviews[i] }
  return {...clearScratch(p,wrong),index:wrong[0] ?? 0,answers,checked,reviews,mathReview:{wrong,retry:wrong}}
}
