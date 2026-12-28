import { useRef, useState } from 'react'
import { InlineHandwritingPad } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import type { ReviewQuestion } from '@rosie/workbook'
import { MathWork } from './MathWork'
import { MathFill, type FillProps } from './MathFill'
import type { Entry } from '../workbook-preview/practice'
import { Paddle } from '../workbook-preview/paddle'
import { DiagramGuide, MapGuide, MathFigure } from './MathFigure'
import { Picture } from './art/QuestionArt'
import { RulerAnswer } from './RulerAnswer'

const blank: Entry = {text:'',strokes:[]}
const colors=['blue','green','violet'] as const

function Options({field,entry,change,locked,hideLabel=false}:FillProps & {hideLabel?:boolean}) {
  const symbols=field.kind==='equation'
  const selected=entry.text.split('、')
  const savedDirection=/^([东南西北])[方面边]$/.exec(entry.text)?.[1]
  const options=field.options!
  function toggle(value:string) {
    const text=symbols ? entry.text+value : !field.multiple ? value :
      options.filter(option=>selected.includes(option)!==(option===value)).join('、')
    change({text,strokes:[]})
  }
  let slot=0
  return <div className="space-y-2">
    {!hideLabel && <strong className="text-lg">{symbols ? field.label.replace(/○/g,()=>entry.text[slot++]??'○') : field.label}</strong>}
    {field.multiple && <Badge className="ml-2">多选</Badge>}
    <div className="flex flex-wrap gap-2">
      {options.map(value=>{
        const active=!symbols && (selected.includes(value) || savedDirection===value)
        return <Button key={value} size="3" variant={active?'solid':'soft'} color={active?'teal':'gray'}
          aria-pressed={symbols?undefined:active} disabled={locked ? !active : symbols && entry.text.length>=2}
          onClick={()=>{if(!locked) toggle(value)}}>{value}</Button>
      })}
      {symbols && !locked && <Button size="3" variant="soft" disabled={!entry.text}
        onClick={()=>change({text:entry.text.slice(0,-1),strokes:[]})}>退格</Button>}
    </div>
  </div>
}

export function MathAnswer({q,entries,edit,choose,locked,paddle,errors,mapNotes,annotate,modifyRuler}:{
  q:ReviewQuestion;entries:(Entry|undefined)[];edit:(entries:Record<number,Entry>)=>void
  choose:(letter:string)=>void;locked:boolean;paddle:Paddle;errors:number[]
  mapNotes?:Entry['strokes'];annotate?:(strokes:Entry['strokes'])=>void;modifyRuler?:()=>void
}) {
  const values = entries.map(e=>e??blank)
  const [category,setCategory] = useState(0)
  const [activePad,setActivePad] = useState(()=>q.fields.length===1?0:entries.findIndex(e=>e?.mathInk!==undefined))
  const fields=useRef<(HTMLDivElement|null)[]>([])
  function showNext(j:number) {
    setActivePad(j)
    requestAnimationFrame(()=>fields.current[j]?.scrollIntoView({block:'center'}))
  }
  const figure = q.figure
  if (figure?.kind==='ruler') {
    return <RulerAnswer figure={figure} entry={values[0]} locked={locked} errors={errors}
      change={entry=>edit([entry])} modify={modifyRuler}/>
  }
  if (figure?.kind==='animals' && q.fields[0].kind==='category') {
    const selected = values.map(v=>v.text.split('、').filter(Boolean))
    const remaining=figure.animals.length-selected.flat().length
    const tone=(j:number)=>q.fields[j]?.label==='红色'?'red':q.fields[j]?.label==='蓝色'?'blue':colors[j]
    return <div className="space-y-3">
      {!locked && <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">先选一类，再点图案。点同类取消，点其他类改分。</p>
        <Badge role="status" color={remaining?'orange':'teal'}>{remaining?'还有 '+remaining+' 个未分':'已全部分类'}</Badge>
      </div>}
      <div className="flex flex-wrap gap-2">
        {q.fields.map((f,j)=><Button key={j} size="3" color={tone(j)} disabled={locked} aria-pressed={category===j}
          variant={category===j?'solid':'soft'} onClick={()=>setCategory(j)}>{f.label} · {selected[j].length}</Button>)}
      </div>
      <div className="grid grid-cols-5 gap-2">
        {figure.animals.map((animal,i)=>{
          const n = String(i+1)
          const owner = selected.findIndex(list=>list.includes(n))
          return <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-sm">{n}</span>
            <Button size="3" variant={owner<0?'outline':'soft'} color={owner<0?'gray':tone(owner)}
              style={{paddingInline:2,width:'100%',maxWidth:68,minHeight:58,
                border:owner<0?'2px dashed var(--gray-8)':'2px solid var(--'+tone(owner)+'-9)'}}
              aria-label={'编号'+n+animal+'，'+(owner<0?'未分类':'已分到'+q.fields[owner].label)}
              aria-pressed={owner===category} aria-disabled={locked} tabIndex={locked?-1:0}
              onClick={()=>!locked && edit(selected.map((list,j)=>{
                const next = list.filter(value=>value!==n)
                if (j===category && owner!==category) next.push(n)
                return {text:next.sort((a,b)=>Number(a)-Number(b)).join('、'),strokes:[]}
              }))}><Picture symbol={animal} size={38} decorative/></Button>
            {owner<0?<span className="text-sm text-text-secondary">未分</span>:
              <Badge color={tone(owner)} variant="solid">✓ {q.fields[owner].label.slice(0,2)}</Badge>}
          </div>
        })}
      </div>
      {q.fields.map((f,i)=><p key={i}><Badge color={tone(i)}>{f.label}</Badge>　{values[i].text || '—'} {errors.includes(i) && <Badge color="orange">再看看</Badge>}</p>)}
    </div>
  }
  return <div className="space-y-4">
    {figure?.kind==='map' ? <div className="mx-auto max-w-md space-y-2">
      {!locked && <p className="text-sm text-text-secondary">可以在图上画路线，再到下面选答案。</p>}
      <InlineHandwritingPad fullWidth crossGuides label="上北下南的路线图"
        canvasSize={{width:1440,height:860}} guide={<g transform="scale(4)"><MapGuide figure={figure}/></g>}
        strokes={mapNotes??blank.strokes} readOnly={!annotate} onChange={strokes=>annotate?.(strokes)} onDrawingChange={()=>{}}/>
    </div> : <MathFigure figure={figure}/>}
    {q.choices ? <div className="grid gap-3">{q.choices.map((text,i)=>{
      const letter = 'ABCD'[i]
      const active = values[0].text===letter
      return <Button key={letter} size="3" color={active?'indigo':'gray'} variant={active?'solid':'soft'}
        aria-pressed={active} disabled={locked && !active} style={{whiteSpace:'normal',height:'auto',minHeight:48,paddingBlock:10,justifyContent:'start',textAlign:'left'}}
        onClick={()=>{if (!locked) choose(letter)}}>{letter}. {text}</Button>
    })}</div> : q.fields.map((field,j)=><div key={j} ref={node=>{fields.current[j]=node}} className="space-y-1">
      {field.work ? <>
        <MathWork field={field} question={q} entry={values[j]} locked={locked} paddle={paddle}
          active={activePad===j} activate={show=>setActivePad(show?j:-1)}
          next={j+1<q.fields.length?()=>showNext(j+1):undefined}
          change={value=>edit({[j]:value})}/>
        {field.options && <Options field={field} entry={values[j]} locked={locked} paddle={paddle}
          change={value=>edit({[j]:{...value,work:values[j].work}})}/>}
      </> : field.guide ? <div className="space-y-2">
        <strong>{field.label}</strong>
        <InlineHandwritingPad fullWidth crossGuides compactTools
          guide={<g transform="scale(4)"><DiagramGuide figure={field.guide}/></g>}
          canvasSize={{width:field.guide.width*4,height:field.guide.height*4}}
          label={field.label} strokes={values[j].strokes} readOnly={locked} onDrawingChange={()=>{}}
          onChange={strokes=>edit({[j]:{text:'',strokes}})}/>
      </div> : field.options ?
        <Options field={field} entry={values[j]} locked={locked} paddle={paddle}
          hideLabel={q.fields.length===1 && q.prompt.includes(field.label) && field.options.every(s=>/^[东南西北]$/.test(s))}
          change={value=>edit({[j]:value})}/> :
        <MathFill field={field} question={q} entry={values[j]} locked={locked} paddle={paddle}
          active={activePad===j} activate={show=>setActivePad(show?j:-1)}
          next={j+1<q.fields.length?()=>showNext(j+1):undefined}
          change={value=>edit({[j]:value})}/>}
      {errors.includes(j) && (!field.work || !values[j].work || (field.options && values[j].text!==field.answer)) && <Badge color="orange">这一栏再想想</Badge>}
    </div>)}
  </div>
}
