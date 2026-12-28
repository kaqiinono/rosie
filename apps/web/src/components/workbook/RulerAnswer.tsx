import { useState } from 'react'
import { InlineHandwritingPad } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { Entry } from '../workbook-preview/practice'
import { RulerGuide, RulerMarks, rulerSize } from './MathFigure'
import { handwrittenRuler, shapes, type Ruler } from './math-ruler'

const names=['圆形','正方形','三角形']
const ticks=Array.from({length:11},(_,n)=>n)

export function RulerAnswer({figure,entry,locked,errors,change,modify}:{
  figure:Ruler; entry:Entry; locked:boolean; errors:number[]
  change:(entry:Entry)=>void; modify?:()=>void
}) {
  const [selected,setSelected]=useState<number>()
  const marks=entry.ruler??[null,null,null]
  const empty=marks.indexOf(null)
  const active=selected??(empty<0?errors[0]??0:empty)
  const canSelect=!locked || !!modify
  function select(i:number) {
    if(locked) modify?.()
    setSelected(i)
  }
  function place(n:number) {
    if(locked || marks[active]===n) return
    const next=[...marks]
    const occupied=marks.indexOf(n)
    // A repeated tap while advancing to the next shape must not remove the last one.
    if(occupied>=0 && marks[active]===null) return
    if(occupied>=0) next[occupied]=marks[active]
    next[active]=n
    setSelected(next.includes(null)?undefined:active)
    change({text:'',strokes:[],ruler:next})
  }
  if(handwrittenRuler(entry)) return <div className="space-y-2">
    <InlineHandwritingPad fullWidth crossGuides compactTools guide={<RulerGuide origin={figure.origin}/>}
      canvasSize={rulerSize} label="画图" strokes={entry.strokes} readOnly={locked} onDrawingChange={()=>{}}
      onChange={strokes=>change({text:'',strokes})}/>
    {!locked && <Button variant="soft" onClick={()=>change({text:'',strokes:[]})}>清除手写，改用点选</Button>}
  </div>
  return <div className="space-y-2">
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="选择图形">
      {shapes.map((shape,i)=><Button key={shape} size="3" style={{paddingInline:2,minHeight:44}}
        color={errors.includes(i)?'orange':marks[i]!==null?'teal':'indigo'}
        variant={!locked && active===i?'solid':'soft'} aria-pressed={!locked && active===i}
        aria-label={names[i]+(marks[i]===null?'未放置':'在'+marks[i]+'厘米')}
        aria-disabled={!canSelect} onClick={()=>{if(canSelect) select(i)}}>
        <span className="text-xl">{shape}</span>{marks[i]??'—'}{errors.includes(i)?' ✕':''}
      </Button>)}
    </div>
    <p role="status" className="text-sm text-text-secondary">
      {locked ? errors.length ? errors.map(i=>shapes[i]).join('、')+' 的位置需要订正。' : '三个图形都放对了。'
        : marks[active]===null ? <>点尺子上空着的数字放置 {shapes[active]}。点图形可以换位置。</>
        : <>点数字移动 {shapes[active]}。选有图形的数字可以交换位置。</>}
    </p>
    <svg className="block w-full" viewBox="0 0 1100 300" role="img" aria-label={'厘米尺，小旗在刻度'+(figure.origin??0)}>
      <RulerGuide origin={figure.origin} hideNumbers/>
      <RulerMarks marks={marks} active={locked?undefined:active} errors={errors} select={canSelect?select:undefined}/>
    </svg>
    <div className="grid grid-cols-11" role="group" aria-label="厘米刻度">
      {ticks.map(n=><Button key={n} size="3" variant={marks.includes(n)?'solid':'soft'}
        color={marks.includes(n)?'teal':'indigo'} aria-label={n+'厘米'} aria-disabled={locked || (marks[active]===null && marks.includes(n))}
        tabIndex={locked?-1:0} style={{paddingInline:0,minWidth:0,minHeight:44,marginInline:1}}
        onClick={()=>place(n)}>{n}</Button>)}
    </div>
  </div>
}
