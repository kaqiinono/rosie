import { useRef, useState } from 'react'
import { Check, InlineHandwritingPad, StickerCard, X } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import type { ReviewField, ReviewQuestion } from '@rosie/workbook'
import { MathWork } from './MathWork'
import { MathFill, NumberRow, type FillProps } from './MathFill'
import type { Entry } from '../workbook-preview/practice'
import { Paddle } from '../workbook-preview/paddle'
import { DiagramGuide, FieldSolution, MapGuide, MathFigure } from './MathFigure'
import { correctionReason, referenceAnswer } from './math-attempt'
import { Picture } from './art/QuestionArt'
import { RulerAnswer } from './RulerAnswer'
import { rulerTargets, shapes } from './math-ruler'

const blank: Entry = {text:'',strokes:[]}
const colors=['blue','green','violet'] as const

function numeric(field:ReviewField) {
  return !field.kind && !field.work && !field.options && !field.guide && /^\d+$/.test(field.answer)
}

// Group only adjacent number blanks. The stored field indices never change.
function inputRows(fields:ReviewField[]) {
  const rows:number[][]=[]
  fields.forEach((field,i)=>{
    const last=rows.at(-1)
    if(last && last.length<4 && numeric(field) && numeric(fields[last[0]])) last.push(i)
    else rows.push([i])
  })
  return rows
}

function Correction({q,entries,i}:{q:ReviewQuestion;entries:Entry[];i:number}) {
  const field=q.fields[i]
  const reason=correctionReason(q,entries,i)
  const label=field.kind==='reading'?'应该读作':field.work||field.accept?'参考写法':'正确答案'
  return <StickerCard variant="soft" tone="warning" size="sm" radius="md" className="space-y-1 break-words">
    <div className="flex items-center gap-1 font-bold text-orange-900">
      <X size={18} aria-hidden/>{field.kind==='reading'?'读算式':field.label} · 需要订正
    </div>
    <div className="flex flex-wrap items-baseline gap-x-2 text-green-900">
      <span>{label}</span><div><FieldSolution q={q} entries={entries} i={i}/></div>
    </div>
    {reason && <p className="text-sm leading-relaxed">{reason}</p>}
  </StickerCard>
}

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

export function MathAnswer({q,entries,edit,choose,locked,paddle,errors,mapNotes,annotate,modifyRuler,exam=false}:{
  q:ReviewQuestion;entries:(Entry|undefined)[];edit:(entries:Record<number,Entry>)=>void
  choose:(letter:string)=>void;locked:boolean;paddle:Paddle;errors:number[]
  exam?:boolean
  mapNotes?:Entry['strokes'];annotate?:(strokes:Entry['strokes'])=>void;modifyRuler?:()=>void
}) {
  const values = entries.map(e=>e??blank)
  const [category,setCategory] = useState(0)
  const [activePad,setActivePad] = useState(()=>q.fields.length===1?0:entries.findIndex(e=>e?.mathInk!==undefined))
  const fields=useRef<(HTMLDivElement|null)[]>([])
  function showNext(j:number) {
    setActivePad(j)
    if(j>=0) requestAnimationFrame(()=>fields.current[j]?.scrollIntoView({block:'nearest'}))
  }
  const figure = q.figure
  if (figure?.kind==='ruler') {
    const targets=rulerTargets(figure)
    return <div className="space-y-2" data-math-mistake={errors.length>0||undefined} tabIndex={errors.length?-1:undefined}>
      <RulerAnswer figure={figure} entry={values[0]} locked={locked} errors={errors}
        change={entry=>edit([entry])} modify={modifyRuler}/>
      {errors.map(i=><p key={i} className="font-bold text-orange-900">
        {shapes[i]} 放在了 {values[0].ruler?.[i]} 厘米，应该放在 {targets[i]} 厘米。
      </p>)}
    </div>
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
      {q.fields.map((f,i)=><div key={i} data-math-mistake={errors.includes(i)||undefined} tabIndex={errors.includes(i)?-1:undefined}>
        <Badge color={tone(i)}>{f.label}</Badge>　{values[i].text || '—'}
        {errors.includes(i) && <Correction q={q} entries={values} i={i}/>}
      </div>)}
    </div>
  }
  const rows=inputRows(q.fields)
  const steps=rows.length>1 && (figure?.kind==='packs' || q.fields.some(f=>f.kind==='reading' || f.label.includes('口诀')))
  const filled=steps ? values.filter(e=>e.text.trim() && !e.text.includes('□') && e.mathInk===undefined).length : 0
  return <div className="space-y-4">
    {errors.length>0 && q.fields.length>1 && <div className="flex flex-wrap items-center gap-2">
      <strong className="text-orange-900">错在</strong>
      {errors.map(i=><Button key={i} color="orange" variant="soft" className="min-h-11"
        style={{height:'auto',whiteSpace:'normal'}} onClick={()=>{
          const row=fields.current[i]
          row?.focus({preventScroll:true})
          row?.scrollIntoView({block:'center'})
        }}>
        {steps && <>第 {rows.findIndex(row=>row.includes(i))+1} 步 · </>}
        {q.fields[i].kind==='reading'?'读算式':q.fields[i].label}
      </Button>)}
    </div>}
    {figure?.kind==='map' ? <div className="mx-auto max-w-md space-y-2">
      {!locked && <p className="text-sm text-text-secondary">可以在图上画路线，再到下面选答案。</p>}
      <InlineHandwritingPad fullWidth crossGuides label="上北下南的路线图"
        canvasSize={{width:1440,height:860}} guide={<g transform="scale(4)"><MapGuide figure={figure}/></g>}
        strokes={mapNotes??blank.strokes} readOnly={!annotate} onChange={strokes=>annotate?.(strokes)} onDrawingChange={()=>{}}/>
    </div> : <MathFigure figure={figure}/>}
    {q.choices ? <div className="grid gap-3" data-math-mistake={errors.length>0||undefined} tabIndex={errors.length?-1:undefined}>{q.choices.map((text,i)=>{
      const letter = 'ABCD'[i]
      const active = values[0].text===letter
      if(locked) {
        const correct=letter===q.fields[0].answer
        return <StickerCard key={letter} variant="soft" size="sm" radius="md" tone={correct?'success':active?'warning':'white'}
          className="flex items-center gap-2">
          <strong>{letter}.</strong><span className="min-w-0 flex-1">{text}</span>
          {correct ? <Badge color="green"><Check size={16} aria-hidden/>正确答案</Badge> :
            active && <Badge color="orange"><X size={16} aria-hidden/>你的选择</Badge>}
        </StickerCard>
      }
      return <Button key={letter} size="3" color={active?'indigo':'gray'} variant={active?'solid':exam?'surface':'soft'}
        radius={exam?'large':undefined}
        aria-pressed={active} style={{whiteSpace:'normal',height:'auto',minHeight:48,paddingBlock:10,justifyContent:'start',textAlign:'left'}}
        onClick={()=>choose(letter)}>
        {exam ? <>
          <Badge size="3" radius="full" variant={active?'solid':'soft'} color={active?'amber':'indigo'}
            className="size-8 shrink-0 justify-center">{letter}</Badge>
          <span className="min-w-0 break-words leading-relaxed">{text}</span>
        </> : <>{letter}. {text}</>}
      </Button>
    })}
      {errors.length>0 && <p className="font-bold text-orange-800">{correctionReason(q,values,0)}</p>}
    </div> : rows.map((row,step)=>{
      const j=row[0]
      const field=q.fields[j]
      const following=rows[step+1]?.[0]
      const next=following===undefined?undefined:()=>showNext(following)
      const activate=(open:boolean)=>showNext(open?j:-1)
      const wrong=row.filter(i=>errors.includes(i))
      return <div key={j} ref={node=>{for(const i of row) fields.current[i]=node}}
        data-math-mistake={wrong.length>0||undefined} tabIndex={wrong.length?-1:undefined}
        className="scroll-mt-20 scroll-mb-4 space-y-2">
      {steps && numeric(field) && <div className="flex items-center gap-2">
        <Badge size="2" radius="full" color="indigo">第 {step+1} 步</Badge>
        <strong>{step===0&&figure?.kind==='packs'?'数一数':'填一填'}</strong>
        {step===0 && !locked && <span className="ml-auto text-sm text-text-secondary tabular-nums">已填 {filled}/{values.length}</span>}
      </div>}
      {numeric(field) ? <NumberRow cells={row.map(i=>{
        const f=q.fields[i]
        return {label:f.label,value:values[i].text,error:errors.includes(i),
          single:!f.accept && /^\d$/.test(f.answer) && !/多少|总数|得数|^积$/.test(f.label) &&
            (f.alternatives??[]).every(s=>/^\d\D*$/.test(s)),
          write:(text:string)=>edit({[i]:{text,strokes:[]}})}
      })} selected={row.indexOf(activePad)} locked={locked} next={next}
        select={i=>showNext(i<0?-1:row[i])}/> : field.work ? <>
        <MathWork field={field} question={q} entry={values[j]} locked={locked} paddle={paddle}
          active={activePad===j} activate={show=>setActivePad(show?j:-1)} next={next}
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
        <MathFill field={field} question={q} entry={values[j]} locked={locked} paddle={paddle} step={steps?step+1:undefined}
          correction={wrong.length?referenceAnswer(q,values,j):undefined}
          active={activePad===j} activate={activate} next={next}
          change={value=>edit({[j]:value})}/>}
      {wrong.map(i=><Correction key={i} q={q} entries={values} i={i}/>)}
    </div>})}
  </div>
}
