'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Target, Trash2, ZoomIn, ZoomOut } from '@rosie/ui'
import { Button, IconButton, Popover } from '@rosie/ui/themes'
import { scanFigures, type Box } from '@rosie/workbook'
import ScratchPadToolbar from '@rosie/math-kit/components/shared/ScratchPad/ScratchPadToolbar'
import { useScratchPad } from '@rosie/math-kit/components/shared/ScratchPad/useScratchPad'
import { copyPaperFigure, loadHtmlImage } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-figure'
import type { ScratchObject } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-types'
import '@rosie/math-kit/components/shared/ScratchPad/scratch-pad.css'
import type { Sheet } from '../workbook-preview/sheets'
import { ScanCrop } from '../workbook-preview/Paper'
import { drawPrintFixes } from '../workbook-preview/printFixes'
import { MathFigure } from './MathFigure'
import type { ScratchProps } from './WorkbookScratch'

// The original 540-unit question remains the coordinate origin for saved marks.
const promptWidth = 540
const origin = {centerX:promptWidth/2,top:0}
const figureKey = 'workbook-figure'

async function copyScan(sheet:Sheet,index:number,box:Box) {
  const [x,y,w,h] = box
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w*2)
  canvas.height = Math.ceil(h*2)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('canvas')
  ctx.scale(2,2)
  ctx.drawImage(await loadHtmlImage(sheet.image.src),-x,-y,sheet.width,1010)
  if (sheet.extra && y+h>1010) ctx.drawImage(await loadHtmlImage(sheet.extra.src),-x,1010-y,720,38)
  drawPrintFixes(ctx,sheet.questions[index],box)
  return loadHtmlImage(canvas.toDataURL('image/png'))
}

// Only locally resolved figure keys are used. Keep the selected crop on duplication.
function compact(objects:ScratchObject[]):ScratchObject[] {
  return objects.map(obj=>{
    if (obj.kind!=='stroke' && obj.kind!=='highlight') return obj
    return {...obj,points:obj.points.map(p=>({x:Math.round(p.x),y:Math.round(p.y)}))}
  })
}

export default function ScratchPaper({sheet,index,question,objects,onChange}:ScratchProps) {
  const prompt = useRef<HTMLDivElement>(null)
  const gridId = useId()
  const figure = useRef<HTMLDivElement>(null)
  const cached = useRef(new Map<string,Promise<HTMLImageElement>>())
  const figures = useMemo(()=>sheet ? scanFigures(sheet.pageKey,sheet.questions[index].crop)
    .map(box=>({key:'workbook-crop-'+box.map(Math.round).join('-'),box})) : [],[sheet,index])
  const [initial] = useState(objects)
  const [zoom,setZoom] = useState(1)
  const [width,setWidth] = useState(promptWidth)
  const [position,setPosition] = useState(origin)
  const [collapsed,setCollapsed] = useState(false)
  const scale = zoom*Math.min(width/promptWidth,1.4)
  const panBy = useCallback((dx:number,dy:number)=>{
    setPosition(prev=>({centerX:prev.centerX-dx/scale,top:prev.top-dy/scale}))
  },[scale])
  const paperView = useMemo(()=>({
    scale,offsetX:width/2-position.centerX*scale,offsetY:-position.top*scale,panBy,
  }),[scale,width,position,panBy])
  const [copying,setCopying] = useState(false)
  const [failed,setFailed] = useState(false)
  const loadFigure = useCallback(async (key:string)=>{
    if (!figure.current) throw Error('missing figure')
    try {
      let request = cached.current.get(key)
      if (!request) {
        if (sheet) {
          // Old whole-question copies must still line up with their original ink.
          const box = key===figureKey ? sheet.questions[index].crop : figures.find(f=>f.key===key)?.box
          if (!box) throw Error('Unknown scan figure')
          request = copyScan(sheet,index,box)
        } else request = copyPaperFigure(figure.current)
        cached.current.set(key,request)
      }
      const img = await request
      setFailed(false)
      return img
    } catch (error) {
      cached.current.delete(key)
      setFailed(true)
      throw error
    }
  },[sheet,index,figures])
  const pad = useScratchPad('workbook-'+index,{
    initialObjects:initial,paperBackground:true,paperView,loadFigure,
    onObjectsChange:items=>onChange(compact(items)),
  })
  const {containerRef} = pad
  useLayoutEffect(()=>{
    const host = containerRef.current
    if (!host) return
    const measure = ()=>{if (host.clientWidth) setWidth(host.clientWidth)}
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return ()=>observer.disconnect()
  },[containerRef])

  useEffect(()=>{
    const host = containerRef.current
    if (!host) return
    function wheel(event:WheelEvent) {
      if (event.ctrlKey || event.metaKey) return
      event.preventDefault()
      const unit = event.deltaMode===1 ? 16 : event.deltaMode===2 ? host!.clientHeight : 1
      panBy(-event.deltaX*unit,-event.deltaY*unit)
    }
    host.addEventListener('wheel',wheel,{passive:false})
    return ()=>host.removeEventListener('wheel',wheel)
  },[containerRef,panBy])

  function showPrompt(expanded:boolean) {
    setCollapsed(!expanded)
    setPosition(expanded ? origin : {...origin,top:prompt.current?.offsetHeight ?? 0})
  }
  const spacing = 24*scale
  const selecting = pad.tool==='select-box' || pad.tool==='select-lasso'
  const {hasSelection,duplicateSelected,deleteSelected,clearSelection} = pad
  useEffect(()=>{
    function keydown(e:KeyboardEvent) {
      if (!hasSelection || e.defaultPrevented) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='c') {
        e.preventDefault()
        duplicateSelected()
      } else if (e.key==='Backspace' || e.key==='Delete') {
        e.preventDefault()
        deleteSelected()
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[hasSelection,duplicateSelected,deleteSelected])

  async function copy(key:string) {
    setCopying(true)
    try {
      const img = await loadFigure(key)
      if (!prompt.current) return
      const ratio = Math.min(380/img.naturalWidth,320/img.naturalHeight)
      const w = img.naturalWidth*ratio, h = img.naturalHeight*ratio
      const number = pad.getObjects().filter(obj=>obj.kind==='image').length
      const x = (promptWidth-w)/2 + (number%3)*16
      const y = prompt.current.offsetHeight+32+(number%5)*68
      pad.insertImage(key,img.naturalWidth,img.naturalHeight,{x,y,w,h})
      setPosition({centerX:x+w/2,top:y-26})
    } catch {
      setFailed(true)
    } finally { setCopying(false) }
  }

  return <>
    <div className="flex shrink-0 flex-wrap items-center gap-2 pb-2">
      <Button color="indigo" variant="soft" aria-expanded={!collapsed} onClick={()=>showPrompt(collapsed)}>
        <ChevronDown size={15} className={collapsed?'':'rotate-180'}/>{collapsed?'展开题干':'收起题干'}
      </Button>
      {sheet && figures.length>1 ? <Popover.Root>
        <Popover.Trigger>
          <Button color="indigo" variant="soft" loading={copying} disabled={copying}>复制题图 · {figures.length}</Button>
        </Popover.Trigger>
        <Popover.Content aria-label="选择要复制的题图" maxWidth="min(92vw, 480px)"
          style={{maxHeight:'min(55dvh, var(--radix-popover-content-available-height))',overflowY:'auto'}}>
          <p className="mb-2 font-bold">点选要复制的图</p>
          <div className="grid grid-cols-2 gap-2">
            {figures.map(({key,box},i)=><Popover.Close key={key}>
              <Button color="indigo" variant="soft" aria-label={`复制第 ${i+1} 幅图`}
                style={{height:112,padding:8}} onClick={()=>void copy(key)}>
                <span className="block w-full" style={{maxWidth:96*box[2]/box[3]}}>
                  <ScanCrop sheet={sheet} index={index} box={box}/>
                </span>
              </Button>
            </Popover.Close>)}
          </div>
        </Popover.Content>
      </Popover.Root> : (figures.length===1 || question?.figure) && <Button color="indigo" variant="soft" loading={copying}
        disabled={copying} onClick={()=>void copy(figures[0]?.key ?? figureKey)}>{failed?'重试复制':'复制题图'}</Button>}
      <Button color="indigo" variant={selecting?'solid':'soft'} aria-pressed={selecting}
        onClick={()=>pad.setTool('select-box')}>选择</Button>
      <Button color="indigo" variant={pad.tool==='pan'?'solid':'soft'} aria-pressed={pad.tool==='pan'}
        onClick={()=>{clearSelection();pad.setTool('pan')}}>移动纸张</Button>
      <Button color="gray" variant="soft" onClick={()=>{setZoom(1);showPrompt(true)}}>
        <Target size={15}/>回到原点
      </Button>
      <div className="ml-auto flex items-center gap-1">
        <IconButton aria-label="缩小" variant="soft" disabled={zoom<=0.75} onClick={()=>setZoom(zoom-0.25)}><ZoomOut size={18}/></IconButton>
        <Button variant="ghost" color="gray" aria-label="适应宽度" onClick={()=>setZoom(1)}>{zoom*100}%</Button>
        <IconButton aria-label="放大" variant="soft" disabled={zoom>=2.5} onClick={()=>setZoom(zoom+0.25)}><ZoomIn size={18}/></IconButton>
        <Button color="red" variant="soft" onClick={pad.clearAll}><Trash2 size={15}/>清空</Button>
      </div>
    </div>
    {failed && <p role="alert">题图副本加载失败，请重试。</p>}
    <div ref={containerRef} className="scratch-pad-draw-surface relative min-h-0 flex-1 overflow-clip bg-white">
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
        <defs>
          <pattern id={gridId} patternUnits="userSpaceOnUse" width={spacing} height={spacing}
            x={paperView.offsetX%spacing} y={paperView.offsetY%spacing}>
            <circle cx={spacing/2} cy={spacing/2} r={1} fill="#e5e1d9"/>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${gridId})`}/>
      </svg>
      <div className="pointer-events-none absolute left-0 top-0 origin-top-left"
        style={{width:promptWidth,transform:`translate(${paperView.offsetX}px,${paperView.offsetY}px) scale(${scale})`}}>
          <div ref={prompt} aria-hidden={collapsed} className="space-y-3 bg-white px-4 pt-4 text-xl leading-8"
            style={{opacity:collapsed?0:1}}>
            {question && <p className="font-bold">{question.prompt}</p>}
            <div ref={figure}>
              {sheet ? <ScanCrop sheet={sheet} index={index}/> : <MathFigure figure={question?.figure} paper/>}
            </div>
            {question?.choices?.map((option,i)=><p key={i}>{'ABCD'[i]}. {option}</p>)}
            {question && !question.choices && question.fields.filter(f=>f.kind!=='drawing'||f.guide).map((f,i)=>
              <div key={i}>{f.label}　{f.options?.join('　')??(!f.label.startsWith('（') && '＿＿＿')}
                {f.guide && <MathFigure figure={f.guide} paper/>}</div>)}
          </div>
          <div className="px-4 pt-5">
            <div className="border-t-2 border-dashed border-kid-line pt-1 text-sm text-text-secondary">演算区</div>
          </div>
      </div>
      <canvas ref={pad.canvasRef} className="absolute inset-0 touch-none select-none" aria-label="数学草稿纸"
        style={{cursor:pad.tool==='pan'?'grab':selecting?'default':'crosshair'}}
        onPointerDown={pad.handlePointerDown} onPointerMove={pad.handlePointerMove}
        onPointerUp={pad.handlePointerUp} onPointerCancel={pad.handlePointerUp}
        onLostPointerCapture={pad.handleLostPointerCapture} onPointerLeave={pad.handlePointerLeave}/>
    </div>
    {hasSelection && <div className="flex shrink-0 flex-wrap items-center gap-2 pt-2">
      <Button color="indigo" onClick={duplicateSelected}>复制选中项</Button>
      <Button color="red" variant="soft" onClick={deleteSelected}>删除</Button>
      <Button color="gray" variant="soft" onClick={clearSelection}>取消选择</Button>
      <span className="text-sm">拖动选区移动，拖角缩放</span>
    </div>}
    <div className="shrink-0 overflow-x-auto pb-2 pt-3">
      <ScratchPadToolbar planPractice tool={pad.tool}
        onToolChange={tool=>{clearSelection();pad.setTool(tool)}}
        colorId={pad.colorId} onColorChange={pad.pickColor}
        highlightColorId={pad.highlightColorId} onHighlightColorChange={pad.pickHighlightColor}
        strokeWidth={pad.strokeWidth} onStrokeWidthChange={pad.setStrokeWidth}
        highlightWidth={pad.highlightWidth} onHighlightWidthChange={pad.setHighlightWidth}
        shapeFillEnabled={pad.shapeFillEnabled} onShapeFillChange={pad.setShapeFillEnabled}
        triangleVariant={pad.triangleVariant} onTriangleVariantChange={pad.setTriangleVariant}
        eraserWidth={pad.eraserWidth} onEraserWidthChange={pad.setEraserWidth}
        canUndo={pad.canUndo} onUndo={pad.undo} canRedo={pad.canRedo} onRedo={pad.redo}
        onClear={pad.clearAll}/>
    </div>
  </>
}
