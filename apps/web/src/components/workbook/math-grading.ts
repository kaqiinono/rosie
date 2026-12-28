import { handwrittenRuler, rulerComplete, rulerTargets } from './math-ruler'
import { workErrors, type ReviewQuestion } from '@rosie/workbook'
import type { Entry, Practice } from '../workbook-preview/practice'

export function selfField(q:ReviewQuestion,entry?:Entry) {
  if(q.figure?.kind==='ruler' && !handwrittenRuler(entry)) return undefined
  return q.fields.find(f=>f.kind==='drawing'||f.kind==='open')
}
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
    if(f.kind==='equation' && entry?.text.includes('□')) return false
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

const digits='零一二三四五六七八九'

// Pick a published solution for display only. Keep a valid order even when just the product was wrong.
export function referenceAnswer(q:ReviewQuestion,entries:(Entry|undefined)[],i:number):string {
  const field=q.fields[i]
  const text=normalize(entries[i]?.text??'')
  const options=[field.answer,...(field.alternatives??[])]
  if(field.kind==='reading' && q.fields[i-1]?.kind==='equation') {
    const equation=normalize(referenceAnswer(q,entries,i-1))
    const first=digits[Number(equation[0])]
    const readings=options.filter(s=>s.startsWith(first))
    return readings.find(s=>normalize(s)===text)??readings[0]??field.answer
  }
  if(field.kind==='equation' && !field.work && !field.accept) {
    const left=text.split('=')[0]
    const factors=left.split('×')
    return options.find(s=>normalize(s)===text) ??
      options.find(s=>normalize(s).split('=')[0]===left) ??
      (factors.length===2 ? options.find(s=>{
        const pair=normalize(s).split('=')[0].split('×')
        return pair.length===2 && pair.some((n,j)=>n===factors[j])
      }) : undefined) ?? field.answer
  }
  return field.answer
}

export function correctionReason(q:ReviewQuestion,entries:(Entry|undefined)[],i:number) {
  const field=q.fields[i]
  const text=normalize(entries[i]?.text??'')
  if(field.kind==='reading' && q.fields[i-1]?.kind==='equation') {
    const formula=referenceAnswer(q,entries,i-1)
    const mnemonic=q.fields.find(f=>f.label.includes('口诀'))?.answer
    const hint=text===mnemonic?'你写的是乘法口诀。':text.includes('乘')&&text[0]!==referenceAnswer(q,entries,i)[0]?'先读乘号左边的数。':''
    return hint+'读 '+formula+' 时，按顺序读出“乘”和“等于”。'
  }
  if(field.label.includes('口诀')) return '口诀先说较小的乘数，再说较大的乘数和积。'
  if(q.choices) return q.reasons?.['ABCD'.indexOf(text)] || q.explanation
  if(field.kind==='equation' && !field.work && !field.accept && text.includes('=')) {
    const solution=normalize(referenceAnswer(q,entries,i))
    if(solution.split('=')[0]===text.split('=')[0]) return '列式对了，再算一算等号右边的得数。'
  }
  return q.traps?.[text] || q.reminder || q.explanation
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
      if (text[0]!==digits[first]) return [j]
    }
    return []
  })
}

