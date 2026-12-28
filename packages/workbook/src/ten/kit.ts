import type { Diagram, ReviewField as Field, ReviewFigure, ReviewQuestion } from '../math-review'

export type Pages = Record<number,ReviewQuestion[]>
type Input = string | Field
export const art = (height:number,paths:string[],labels:Diagram['labels']=[],width=400):Diagram =>
  ({kind:'diagram',height,width,paths,labels})
export const rows = (...lines:string[]):Diagram => ({kind:'diagram',rows:lines,width:400,height:lines.length*34})
export const pick = (label:string,choices:string,answer:string):Field =>
  ({label,options:choices.split(' '),answer})
export function many(label:string,choices:string,answer:string):Field {
  return {...pick(label,choices,answer),multiple:true}
}
export const open = (label:string,answer:string):Field => ({kind:'open',label,answer})
export const draw = (label:string,answer:string,guide:Diagram=art(170,[])):Field => ({kind:'drawing',label,answer,guide})
export function eq(label:string,answer:string,...others:string[]):Field {
  const alternatives=[answer,...others].flatMap(s=>[s,s.replace(/(\d+)×(\d+)/,'$2×$1')])
  return {kind:'equation',label,answer,alternatives}
}
export const blanks = (labels:string,answers:string) =>
  labels.split(' ').map((s,i)=>s+':'+answers.split(' ')[i])
export function q(title:string,fields:Input[],explanation:string,figure?:ReviewFigure,reminder=''):ReviewQuestion {
  const pos=title.indexOf(' ')
  return {number:title.slice(0,pos),prompt:title.slice(pos+1),figure,explanation,reminder,
    fields:fields.map(f=>{
      if(typeof f!=='string') return f
      const [label,solutions]=f.split(':')
      const [answer,...alternatives]=solutions.split('|')
      return {label,answer,alternatives}
    })}
}
export function choice(title:string,options:string,letter:string,why:string,figure?:ReviewFigure):ReviewQuestion {
  return {...q(title,['选择:'+letter],why,figure),choices:options.split(' ')}
}
export const cmp = (labels:string,signs:string) =>
  labels.split(' ').map((label,i)=>pick(label,'＞ ＜ ＝',signs[i]))
export function ops(label:string,...answers:string[]):Field {
  return {label,answer:answers[0],alternatives:answers.slice(1),kind:'equation',options:['＋','－','×','÷']}
}
export const n = (count:number)=>Array.from({length:count},(_,i)=>i)
export function grid(cols:number,count:number,step:number,x:number,y:number) {
  return [...n(cols+1).map(i=>'M'+(x+i*step)+' '+y+'v'+count*step),
    ...n(count+1).map(i=>'M'+x+' '+(y+i*step)+'h'+cols*step)]
}
