import { useEffect, useRef, useState } from 'react'
import { ChevronRight, InlineHandwritingPad, StickerCard } from '@rosie/ui'
import { Button, TextArea, TextField } from '@rosie/ui/themes'
import NumberPad from '@rosie/math-kit/components/shared/NumberPad'
import { applyEraserAt } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-geometry'
import { workSteps, type ReviewField, type ReviewQuestion } from '@rosie/workbook'
import type { Entry } from '../workbook-preview/practice'
import type { Paddle } from '../workbook-preview/paddle'

export type FillProps = {
  field:ReviewField
  entry:Entry
  change:(entry:Entry)=>void
  paddle:Paddle
  locked:boolean
}
export type MathFillProps=FillProps & {
  active:boolean
  activate:(open:boolean)=>void
  next?:()=>void
  question:ReviewQuestion
}

const empty:Entry['strokes']=[]
const symbols=Array.from('＋－×÷＝（）')
const numerals=Array.from('零一二三四五六七八九十')
const unitPattern=/[（(]([\u4e00-\u9fff]+)[）)]$/

function unitsFor(q:ReviewQuestion) {
  const source=[q.prompt,...q.fields.map(f=>f.label),...(q.figure?.kind==='prices'?q.figure.goods:[])].join('')
  const common=['元','个','人','本']
  const units=[...'盒份支张块串杯枝颗件根方把束辆只架页节台盆朵瓶顶天米组袋名座格','厘米']
  const needed=q.fields.flatMap(f=>f.work && f.work!=='free'?f.work.flatMap(root=>workSteps(root).map(s=>s.unit)):[])
  return Array.from(new Set([...common,...units.filter(s=>source.includes(s)),...needed]))
}

function eraseAt(ink:Entry['strokes'],x:number,y:number) {
  const lines=ink.map((points,i)=>({kind:'stroke' as const,points:[...points],color:'black',lineWidth:12,id:String(i)}))
  let id=lines.length
  return applyEraserAt(lines,x,y,32,()=>String(id++)).flatMap(item=>item.kind==='stroke'?[item.points]:[])
}

function KeyRow({keys,press}:{keys:string[];press:(key:string)=>void}) {
  return <div className="flex flex-wrap gap-2">{keys.map(s=>
    <Button key={s} type="button" size="3" color="indigo" variant="soft" className="min-h-11 min-w-11"
      onClick={()=>press(s)}>{s}</Button>)}</div>
}

type KeypadProps = {
  value:string
  question:ReviewQuestion
  equation:boolean
  needsUnit:boolean
  onChange:(text:string)=>void
  close:()=>void
  addRow?:()=>void
  next?:()=>void
}

export function MathKeypad({value:line,question,equation,needsUnit,onChange,close,addRow,next}:KeypadProps) {
  const unit=needsUnit?line.match(unitPattern)?.[1]:undefined
  const value=unit ? line.replace(unitPattern,'') : line
  function put(text:string,suffix=unit) {
    if(text.length<=40) onChange(text+(text && suffix?'（'+suffix+'）':''))
  }
  return <StickerCard tone="paper" size="sm" radius="md" elevation="flat" data-math-keypad=""
    className={'@container mx-auto w-full space-y-2 '+(equation?'':'max-w-sm')}>
    {equation && <div className="grid grid-cols-4 gap-2 @min-[320px]:grid-cols-7" role="group" aria-label="运算符">
      {symbols.map(s=><Button key={s} type="button" size="3" radius="large" color="indigo"
        variant="soft" data-soft-outline="none"
        className={'min-h-11 min-w-0 touch-manipulation px-1 '+(s==='＝'?'col-span-2 @min-[320px]:col-span-1':'')}
        onClick={()=>put(value+s)}><span className="text-xl font-bold">{s}</span></Button>)}
    </div>}
    <NumberPad mode="digits" value={value} onValueChange={text=>put(text)} onClose={close}
      actionKey={addRow && <Button type="button" size="3" color="teal" radius="large"
        className="min-w-0 touch-manipulation px-1" disabled={!value.trim()} onClick={addRow}>
        <span className="flex flex-col items-center gap-1 text-sm leading-tight">
          <span aria-hidden className="text-2xl leading-none">＋</span>添加算式
        </span>
      </Button>}/>
    {needsUnit && <div className="flex items-start gap-2 border-t-2 border-kid-line pt-2" role="group" aria-label="选择单位">
      <strong className="px-1 text-sm leading-11">单位</strong>
      <div className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-2">
        {unitsFor(question).map(s=><Button key={s} type="button" color="teal" size="3" radius="large"
          className="min-h-11 min-w-0 px-1" data-soft-outline="none" disabled={!value}
          aria-pressed={s===unit} variant={s===unit?'solid':'soft'} onClick={()=>put(value,s===unit?'':s)}>{s}</Button>)}
      </div>
    </div>}
    {next && <Button type="button" size="3" radius="large" className="w-full" color="teal" onClick={next}>
      下一空<ChevronRight size={18} aria-hidden/>
    </Button>}
  </StickerCard>
}

function Digits({field,entry,change,active,activate,locked,next,question}:MathFillProps) {
  const equation=field.kind==='equation'
  const needsUnit=equation && unitPattern.test(field.answer)
  const label=needsUnit?'算式和单位':equation?'算式':'数字'
  function write(text:string) {
    if(!locked && text.length<=46 && (equation || /^\d*$/.test(text))) change({text,strokes:[]})
  }
  return <div className="space-y-2">
    <strong>{field.label}</strong>
    <TextField.Root size="3" aria-label={field.label} placeholder={'点这里填'+label} value={entry.text}
      readOnly={locked} inputMode="none" onFocus={()=>activate(true)} onClick={()=>activate(true)}
      onChange={e=>write(e.target.value)}/>
    {active && !locked && <MathKeypad value={entry.text} question={question} equation={equation} needsUnit={needsUnit}
      onChange={write} close={()=>activate(false)} next={next}/>}
  </div>
}

function Characters({field,entry,change,active,activate,locked,paddle,next}:MathFillProps) {
  const [erasing,setErasing]=useState(false)
  const [drawing,setDrawing]=useState(false)
  const [keyboard,setKeyboard]=useState(false)
  const [numbers,setNumbers]=useState(false)
  const [notice,setNotice]=useState('')
  const [job,setJob]=useState<AbortController>()
  const [position,setPosition]=useState<number|undefined>(typeof entry.mathInk==='number'?entry.mathInk:undefined)
  useEffect(()=>()=>job?.abort(),[job])
  const open=field.kind==='open'
  const limit=open?120:40
  const chars=Array.from(entry.text)
  const ink=entry.mathInk!==undefined || !entry.text ? entry.strokes : empty
  const busy=!!job || drawing
  const shortcuts=field.kind==='reading' ? [...numerals,'乘','等于'] :
    field.label.includes('口诀')||/^[零一二三四五六七八九十得]+$/.test(field.answer) ? [...numerals,'得'] : []
  function write(text:string) {
    change({text,strokes:[]})
    setPosition(undefined)
    setNotice('')
    setErasing(false)
  }
  function insert(text:string) {
    if(position!==undefined && Array.from(text).length!==1) {
      setNotice('一次只改一个字，请重写这个字。')
      return
    }
    const updated=[...chars]
    updated.splice(position??chars.length,position===undefined?0:1,text)
    if(updated.join('').length>limit) {setNotice('这一栏写满了，请先删去几个字。');return}
    write(updated.join(''))
  }
  async function read() {
    const request=new AbortController()
    setJob(request)
    try {
      const rows=await paddle.read([ink],position===undefined,request.signal)
      if(request.signal.aborted) return
      const text=rows.map(row=>row[0]?.text??'').join('').trim()
      if(text) insert(text)
      else setNotice('没认清，请重写或切换键盘。')
    } catch {
      if(!request.signal.aborted) setNotice('暂时无法识别，可以切换键盘。')
    } finally {
      if(!request.signal.aborted) setJob(undefined)
    }
  }
  const prompt=position===undefined?'写好后点「识别笔迹」，可以分几次写。':'只重写第 '+(position+1)+' 个字「'+chars[position]+'」。'
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{field.label}</strong>
      {!locked && <Button size="2" color="indigo" variant="soft" aria-expanded={active} disabled={busy}
        onClick={()=>activate(!active)}>{active?'收起':'手写'}</Button>}
    </div>
    {locked ? <p className="text-lg whitespace-pre-wrap break-words">{entry.text}</p> :
      active && keyboard ? <TextArea aria-label={field.label} value={entry.text} maxLength={limit} onChange={e=>write(e.target.value)}/> :
      <div className="flex flex-wrap gap-1">
        {!chars.length && <Button variant="soft" color="gray" onClick={()=>activate(true)}>点这里手写</Button>}
        {chars.map((ch,i)=><Button key={i} color={i===position?'orange':'indigo'} size="3"
          variant={i===position?'solid':'soft'} aria-pressed={i===position} disabled={busy||!!ink.length}
          aria-label={'改第'+(i+1)+'个字 '+ch} onClick={()=>{
            activate(true);setPosition(i===position?undefined:i);setNotice('');setNumbers(false);setKeyboard(false)
          }}>{ch}</Button>)}
      </div>}
    {!locked && active && <>
      {chars.length>0 && !keyboard && <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">{ink.length?'请先识别或清除笔迹。':'点错字可以单独重写。'}</span>
        <Button color="gray" variant="soft" disabled={busy||!!ink.length}
          onClick={()=>write(chars.filter((_,i)=>i!==(position??chars.length-1)).join(''))}>{position===undefined?'退格':'删掉这个字'}</Button>
      </div>}
      {!keyboard && !numbers && <>
        <p className="text-sm">{prompt}</p>
        <div className={position!==undefined?'mx-auto max-w-64':undefined}>
          <InlineHandwritingPad fullWidth crossGuides compactTools guide={position===undefined?<g/>:undefined}
            canvasSize={{width:position===undefined?1400:540,height:position===undefined?420:540}}
            label={field.label} readOnly={!!job} onDrawingChange={setDrawing} strokes={ink}
            eraseAt={erasing?eraseAt:undefined} onChange={strokes=>{
              setNotice('')
              if(!strokes.length) setErasing(false)
              change({text:entry.text,strokes,mathInk:strokes.length?position??'append':undefined})
            }}
            trailingAction={!!ink.length && !job && <Button disabled={drawing} aria-pressed={erasing} color="orange"
              variant={erasing?'solid':'soft'} onClick={()=>setErasing(!erasing)}>{erasing?'换回笔':'局部擦除'}</Button>}/>
        </div>
        <Button color="indigo" size="3" loading={!!job} disabled={busy||!ink.length} onClick={()=>void read()}>识别笔迹</Button>
        {!ink.length && !busy && !!shortcuts.length && <KeyRow keys={position===undefined?shortcuts:shortcuts.flatMap(s=>Array.from(s))} press={insert}/>}
      </>}
      {numbers && <>
        <KeyRow keys={[...symbols,'？','。']} press={insert}/>
        <NumberPad mode="digits" value={entry.text} onClose={()=>setNumbers(false)}
          onValueChange={text=>text.length>entry.text.length?insert(text.slice(-1)):write(text)}/>
      </>}
      <div className="flex flex-wrap gap-2">
        {open && !keyboard && <Button variant="soft" disabled={busy||!!ink.length} onClick={()=>setNumbers(!numbers)}>
          {numbers?'切回手写':'数字和算式'}</Button>}
        {!numbers && <Button color="gray" variant="soft" disabled={busy||!!ink.length}
          onClick={()=>{setKeyboard(!keyboard);setPosition(undefined)}}>{keyboard?'切回手写':'键盘输入'}</Button>}
        {next && <Button color="teal" disabled={busy||!!ink.length} onClick={next}>下一空</Button>}
      </div>
      {notice && <p className="text-sm text-orange-800" role="status">{notice}</p>}
    </>}
    {!active && !!ink.length && <p className="text-sm text-orange-800">还有笔迹待识别</p>}
  </div>
}

export function MathFill(props:MathFillProps) {
  const {field}=props
  return field.kind==='equation' || /^\d+$/.test(field.answer) ? <Digits {...props}/> : <Characters {...props}/>
}
