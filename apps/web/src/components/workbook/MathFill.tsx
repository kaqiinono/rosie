import { Fragment, useEffect, useRef, useState } from 'react'
import { ChevronRight, InlineHandwritingPad, StickerCard } from '@rosie/ui'
import { Badge, Button, TextArea, TextField } from '@rosie/ui/themes'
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
  step?:number
  correction?:string
}

const empty:Entry['strokes']=[]
const symbols=Array.from('＋－×÷＝（）')
const numerals=Array.from('一二三四五六七八九十零')
const unitPattern=/[（(]([\u4e00-\u9fff]+)[）)]$/

function FieldTitle({step,label}:{step?:number;label:string}) {
  return <strong className="flex items-center gap-2">
    {step && <Badge size="2" color="indigo" radius="full">第 {step} 步</Badge>}{label}
  </strong>
}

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

type NumberCell = {
  label:string
  value:string
  single:boolean
  write:(value:string)=>void
  error?:boolean
}

/** One keypad stays below the whole row as the child moves between blanks. */
export function NumberRow({cells,operators,selected,select,locked,next}:{
  cells:NumberCell[]
  operators?:string[]
  selected:number
  select:(i:number)=>void
  locked:boolean
  next?:()=>void
}) {
  const inputs=useRef<(HTMLInputElement|null)[]>([])
  const cell=cells[selected]
  const advance=(i:number)=>{
    if(i+1<cells.length) {
      select(i+1)
      inputs.current[i+1]?.focus({preventScroll:true})
    } else {
      inputs.current[i]?.blur()
      if(next) next()
      else select(-1)
    }
  }
  function write(i:number,text:string) {
    const target=cells[i]
    if(locked || !/^\d*$/.test(text) || text.length>40) return
    const digit=target.single && text.length>target.value.length
    target.write(digit?text.slice(-1):text)
    if(digit && !target.value && (i+1<cells.length || next)) advance(i)
  }
  return <div className="space-y-3">
    <div className={operators?'flex flex-wrap items-center gap-2':'flex flex-wrap items-center gap-x-5 gap-y-2'}>
      {cells.map(({label,value,error},i)=>{
        const active=!locked && i===selected
        const input=<TextField.Root size="3" radius="large" variant="soft" inputMode="none"
          aria-label={label} aria-invalid={error || undefined} ref={node=>{inputs.current[i]=node}}
          color={error?'orange':active?'amber':value?'blue':'gray'} readOnly={locked} value={value} placeholder="?"
          className={'min-h-11 w-14 shrink-0 font-bold tabular-nums sm:w-16 [&_input]:text-center '+
            (error?'outline-2 outline-offset-1 outline-orange-600':active?'outline-2 outline-offset-1 outline-amber-400':'')}
          onFocus={e=>{if(!locked){select(i);e.currentTarget.select()}}}
          onClick={()=>{if(!locked) select(i)}} onChange={e=>write(i,e.target.value)}
          onKeyDown={event=>{
            if(locked) return
            if(event.key==='Enter') { event.preventDefault();advance(i) }
            if(event.key==='Escape') { event.currentTarget.blur();select(-1) }
          }}/>
        const groups=/^(表示几个几 · 有)?几组$/.test(label)
        const each=/^每组(?:有)?几(.)$/.exec(label)
        return operators ? <Fragment key={i}>
          {i>0 && <span className="text-xl font-bold">{operators[i-1]}</span>}{input}
        </Fragment> : <label key={i} className="flex min-w-0 items-center gap-2 font-bold">
          <span>{groups?'一共':each?'每组':label}</span>{input}{groups?'组':each?.[1]}
        </label>
      })}
    </div>
    {!locked && cell && <div className="mx-auto w-full max-w-sm space-y-2" data-math-keypad="">
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm text-text-secondary" aria-live="polite">{cell.label}</strong>
        <Button type="button" color="gray" variant="soft" onClick={()=>select(-1)}>收起</Button>
      </div>
      <NumberPad mode="digits" value={cell.value} onValueChange={text=>write(selected,text)} onClose={()=>select(-1)}
        actionKey={<Button type="button" size="3" color="teal" radius="large" className="min-w-0 touch-manipulation px-1"
          onClick={()=>advance(selected)}>{selected+1<cells.length || next?'下一空':'完成'}</Button>}/>
    </div>}
  </div>
}

// Only split fixed, unit-free equations. A free-form or older answer must stay editable as written.
function equationCells(field:ReviewField,text:string) {
  if(field.kind!=='equation' || field.work || field.options || field.accept) return
  const shapes=[field.answer,...(field.alternatives??[])].map(value=>/^(\d+)([×÷+])(\d+)(?:=(\d+))?$/.exec(value))
  const shape=shapes[0]
  if(!shape || !shapes.every(s=>s && s[2]===shape[2] && !!s[4]===!!shape[4])) return
  const op=shape[2]
  const operators=shape[4]?[op,'＝']:[op]
  const normalized=text.normalize('NFKC').replace(/\s/g,'').replace(/[xX*]/g,'×').replace(/\//g,'÷')
  const parts=normalized ? normalized.split(/[×÷+=]/) : Array<string>(operators.length+1).fill('')
  if(normalized && normalized.replace(/[\d□]/g,'')!==op+(shape[4]?'=':'')) return
  if(!parts.every(s=>/^(?:\d+|□)?$/.test(s))) return
  const labels=op==='×'?['第一个乘数','第二个乘数','积']:op==='÷'?['被除数','除数','商']:['第一个加数','第二个加数','和']
  const groups=[1,3]
  return {operators,parts:parts.map((part,i)=>({
    label:labels[i],value:part==='□'?'':part,single:i<2 && shapes.every(s=>s?.[groups[i]]?.length===1)
  }))}
}

function EquationRow({model,field,active,activate,change,next,locked,step,correction}:MathFillProps & {
  model:NonNullable<ReturnType<typeof equationCells>>
}) {
  const {operators,parts}=model
  const expected=correction?.split(/[×÷+=＝]/)
  const [current,setCurrent]=useState(()=>Math.max(0,parts.findIndex(p=>!p.value)))
  function write(i:number,value:string) {
    const items=parts.map((part,j)=>j===i?value:part.value)
    const text=items.some(Boolean)?items.map((s,j)=>(j?operators[j-1]:'')+(s||'□')).join(''):''
    change({text,strokes:[]})
  }
  return <div className="space-y-2">
    <FieldTitle step={step} label={field.label}/>
    <NumberRow cells={parts.map((part,i)=>({...part,error:!!expected && expected[i]!==part.value,
      write:value=>write(i,value)}))} operators={operators}
      selected={active?current:-1} locked={locked} next={next}
      select={i=>{if(i>=0) setCurrent(i);activate(i>=0)}}/>
  </div>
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

function Digits({field,entry,change,active,activate,locked,next,question,step}:MathFillProps) {
  const equation=field.kind==='equation'
  const needsUnit=equation && unitPattern.test(field.answer)
  const label=needsUnit?'算式和单位':equation?'算式':'数字'
  function write(text:string) {
    if(!locked && text.length<=46 && (equation || /^\d*$/.test(text))) change({text,strokes:[]})
  }
  return <div className="space-y-2">
    <FieldTitle step={step} label={field.label}/>
    <TextField.Root size="3" variant="soft" color={active&&!locked?'amber':entry.text?'blue':'gray'}
      aria-label={field.label} placeholder={'点这里填'+label} value={entry.text}
      readOnly={locked} inputMode="none" onFocus={()=>activate(true)} onClick={()=>activate(true)}
      onChange={e=>write(e.target.value)}/>
    {active && !locked && <MathKeypad value={entry.text} question={question} equation={equation} needsUnit={needsUnit}
      onChange={write} close={()=>activate(false)} next={next}/>}
  </div>
}

function Characters({field,entry,change,active,activate,locked,paddle,next,step,correction}:MathFillProps) {
  const [erasing,setErasing]=useState(false)
  const [handwriting,setHandwriting]=useState(false)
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
  const reading=field.kind==='reading'
  const guided=reading || (!open && (field.label.includes('口诀') || /^[零一二三四五六七八九十得]+$/.test(field.answer)))
  const allowYi=reading && [field.answer,...(field.alternatives??[])].some(s=>s.includes('乘以'))
  const words=reading ? ['乘',...(allowYi?['乘以']:[]),'等于'] : ['得']
  const shortcuts=[...numerals,...(position===undefined?words:Array.from(new Set(words.join(''))))]
  const keys=guided && !handwriting && !ink.length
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
      <FieldTitle step={step} label={reading?'读算式':field.label}/>
      {!locked && <Button size="2" color="indigo" variant="soft" aria-expanded={active} disabled={busy}
        onClick={()=>activate(!active)}>{active?'收起':keys?'点字':'手写'}</Button>}
    </div>
    {locked ? <p className="text-lg whitespace-pre-wrap break-words">
      {correction && <Badge size="2" color="orange" className="mr-2">你写的</Badge>}
      <span className={correction?'font-bold text-orange-800':undefined}>{entry.text}</span>
    </p> :
      active && keyboard ? <TextArea aria-label={field.label} value={entry.text} maxLength={limit} onChange={e=>write(e.target.value)}/> :
      <div className="flex flex-wrap gap-1">
        {!chars.length && !guided && <Button variant="soft" color="gray" onClick={()=>activate(true)}>点这里手写</Button>}
        {chars.map((ch,i)=><Button key={i} color={i===position?'orange':'blue'} size="3"
          variant={i===position?'solid':'soft'} aria-pressed={i===position} disabled={busy||!!ink.length}
          className={guided?'min-h-11 min-w-11 px-1':undefined}
          aria-label={'改第'+(i+1)+'个字 '+ch} onClick={()=>{
            activate(true);setPosition(i===position?undefined:i);setNotice('');setNumbers(false);setKeyboard(false)
          }}>{ch}</Button>)}
        {guided && <Button type="button" size="3" radius="large" disabled={busy||!!ink.length}
          color={active && position===undefined?'amber':'gray'} variant="soft" className="min-h-11 min-w-11"
          aria-label={'继续填写'+field.label} onClick={()=>{setPosition(undefined);activate(true)}}>
          {chars.length?'＋':'点这里填'}
        </Button>}
      </div>}
    {!locked && active && <>
      {chars.length>0 && !keyboard && !keys && <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">{ink.length?'请先识别或清除笔迹。':'点错字可以单独重写。'}</span>
        <Button color="gray" variant="soft" disabled={busy||!!ink.length}
          onClick={()=>write(chars.filter((_,i)=>i!==(position??chars.length-1)).join(''))}>{position===undefined?'退格':'删掉这个字'}</Button>
      </div>}
      {!keyboard && !numbers && keys && <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={reading?'算式读法键盘':'汉字键盘'}>
        {shortcuts.map(s=><Button type="button" key={s} size="3" radius="large" variant="soft"
          color={numerals.includes(s)?'indigo':'teal'} data-soft-outline="none"
          className={'min-h-11 min-w-0 touch-manipulation px-1 '+(s==='得'?'col-span-2':'')} onClick={()=>insert(s)}>{s}</Button>)}
        <Button type="button" radius="large" color="gray" variant="soft" disabled={!chars.length}
          className={'min-h-11 min-w-0 px-1 '+(shortcuts.length<14?'col-span-2':'')}
          onClick={()=>write(chars.filter((_,i)=>i!==(position??chars.length-1)).join(''))}>{position===undefined?'退格':'删字'}</Button>
      </div>}
      {!keyboard && !numbers && !keys && <>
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
      </>}
      {numbers && <>
        <KeyRow keys={[...symbols,'？','。']} press={insert}/>
        <NumberPad mode="digits" value={entry.text} onClose={()=>setNumbers(false)}
          onValueChange={text=>text.length>entry.text.length?insert(text.slice(-1)):write(text)}/>
      </>}
      <div className="flex flex-wrap gap-2">
        {guided && !keyboard && <Button color="indigo" variant="soft" disabled={busy||!!ink.length}
          onClick={()=>{setHandwriting(keys);activate(true)}}>{keys?'手写':'点字'}</Button>}
        {open && !keyboard && <Button variant="soft" disabled={busy||!!ink.length} onClick={()=>setNumbers(!numbers)}>
          {numbers?'切回手写':'数字和算式'}</Button>}
        {!numbers && <Button color="gray" variant="soft" disabled={busy||!!ink.length}
          onClick={()=>{setKeyboard(!keyboard);setPosition(undefined)}}>{keyboard?(keys?'切回点字':'切回手写'):guided?'键盘':'键盘输入'}</Button>}
        {(next || guided) && <Button color="teal" className="ml-auto min-h-11" disabled={busy||!!ink.length}
          onClick={next??(()=>activate(false))}>{next?'下一空':'完成'}</Button>}
      </div>
      {notice && <p className="text-sm text-orange-800" role="status">{notice}</p>}
    </>}
    {!active && !!ink.length && <p className="text-sm text-orange-800">还有笔迹待识别</p>}
  </div>
}

export function MathFill(props:MathFillProps) {
  const {field}=props
  const model=equationCells(field,props.entry.text)
  if(model) return <EquationRow {...props} model={model}/>
  return field.kind==='equation' || /^\d+$/.test(field.answer) ? <Digits {...props}/> : <Characters {...props}/>
}
