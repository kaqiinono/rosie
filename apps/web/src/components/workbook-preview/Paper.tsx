import { useRef, useState, type PointerEvent } from 'react'
import type { HandwritingPoint } from '@rosie/ui'
import { cells, visibleText, type Cell, type Entry, type Practice, type Status } from './practice'
import type { Sheet } from './sheets'

type Props = {
  sheet: Sheet
  practice: Practice
  statuses: Status[]
  givenVisible: (cell: Cell) => boolean
  onSelect: (question: number, active: number) => void
  onWrite: (cell: Cell, strokes: Entry['strokes']) => void
}

function path(points: readonly HandwritingPoint[]) {
  return points.map((p,i) => (i ? 'L' : 'M') + p.x + ' ' + p.y).join(' ')
}

function PaperCell({ cell, position, entry, selected, status, select, write, region, showGiven }: {
  position: number
  showGiven: boolean
  region?: boolean
  cell: Cell
  entry?: Entry
  selected: boolean
  status?: Status
  select: () => void
  write: Props['onWrite']
}) {
  const [x,y,w,h] = cell.box
  const sentence = cell.field.kind === 'sentence'
  const side = region ? h : Math.min(w,h)
  const left = sentence || region ? x : x + (w-side)/2, top = y + (h-side)/2
  const pointer = useRef<number | null>(null)
  const stroke = useRef<HandwritingPoint[]>([])
  const [draft,setDraft] = useState<HandwritingPoint[]>([])
  const writable = !!region && !cell.given && !cell.field.options
  const color = cell.given ? '#0f766e' : status === '答对了' ? '#047857' : status === '再想想' ? '#be123c' :
    status && entry?.strokes.length && !entry.text && !entry.reading ? '#b45309' : '#1d4ed8'
  function add(event: PointerEvent<SVGGElement>) {
    const matrix = event.currentTarget.getScreenCTM()
    if (!matrix || stroke.current.length >= 1000) return
    const p = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
    const clamp = (n: number, limit = side) => Math.min(limit,Math.max(0,n))*1000/side
    const point = { x: clamp(p.x-left,sentence || region ? w : side), y: clamp(p.y-top) }
    const last = stroke.current.at(-1)
    if (region && last && Math.hypot(point.x-last.x,point.y-last.y)*side < 650) return
    stroke.current.push(region ? {x:Math.round(point.x),y:Math.round(point.y)} : point)
    setDraft([...stroke.current])
  }
  function cancel() {
    pointer.current = null
    stroke.current = []
    setDraft([])
  }
  const text = cell.given ? (showGiven ? cell.given : '○') : region ? '' : visibleText(entry,!!status)
  // A keypad correction supersedes the ink on the sheet. The pad keeps the original strokes.
  const corrected = entry?.confirmed && text && (cell.field.kind === 'digit' || cell.field.kind === 'op')
  const ink = cell.given || corrected ? [] : entry?.strokes ?? []
  const label = `第${cell.question+1}题，第${position+1}格，` + (cell.given ? '选写格 ' : '') + (text || (ink.length ? '已书写' : '空白'))
  return <g role="button" aria-label={label} aria-pressed={selected} tabIndex={0} style={{ cursor: writable ? 'crosshair' : 'pointer', touchAction: writable ? 'none' : 'auto' }}
    onKeyDown={e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select() }
    }}
    onClick={writable ? undefined : select}
    onPointerDown={e => {
      if (!writable || pointer.current !== null || !e.isPrimary || e.button !== 0) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      pointer.current = e.pointerId
      select()
      add(e)
    }}
    onPointerMove={e => { if (pointer.current === e.pointerId) add(e) }}
    onPointerUp={e => {
      if (pointer.current !== e.pointerId) return
      add(e)
      const points = stroke.current
      cancel()
      if (points.some(p => Math.hypot(p.x-points[0].x,p.y-points[0].y) > 3)) {
        if (ink.length < 1000) write(cell,[...ink,points])
      }
    }}
    onPointerCancel={cancel} onLostPointerCapture={cancel}>
    <rect x={x} y={y} width={w} height={h} rx={2} style={{ touchAction: writable ? 'none' : 'auto' }} fill={text || ink.length ? '#fff' : '#bfdbfe'}
      fillOpacity={region ? 0.045 : text || ink.length ? 0.96 : selected ? 0.7 : 0.42}
      stroke={color} strokeWidth={selected ? 1.6 : 0.65} strokeDasharray={selected || text ? undefined : '3 2'} />
    {ink.length || draft.length ?
      <g pointerEvents="none" transform={`translate(${left} ${top}) scale(${side/1000})`} stroke={region ? '#1d4ed8' : color} strokeWidth={region ? 1850/side : 43} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {ink.map((line,i) => <path key={i} d={path(line)} />)}
        {draft.length > 0 && <path d={path(draft)} />}
      </g> : text &&
      <text x={x+w/2} y={y+h/2} textAnchor="middle" dominantBaseline="central" fill={color}
        fontSize={Math.min(h*0.86,w/(text.length+0.12))} fontWeight="bold">{text}</text>}
  </g>
}

function ScanLayers({sheet,index}:{sheet:Sheet;index:number}) {
  const fixes = sheet.questions[index].printFixes
  return <>
    <image href={sheet.image.src} width={sheet.width} height="1010" preserveAspectRatio="none" />
    {sheet.extra && <image href={sheet.extra.src} y="1010" width="720" height="38" preserveAspectRatio="none" />}
    {fixes?.map(({box:[x,y,w,h],text,size}) => <g key={x} pointerEvents="none">
      <rect x={x} y={y} width={w} height={h} fill="white"/>
      <text x={x+w/2} y={y+h/2} textAnchor="middle" dominantBaseline="central"
        fontFamily="serif" fontSize={size}>{text}</text>
    </g>)}
  </>
}

export function ScanCrop({sheet,index,box}:{sheet:Sheet;index:number;box?:Sheet['questions'][number]['crop']}) {
  return <svg viewBox={(box ?? sheet.questions[index].crop).join(' ')} className="block h-auto w-full" aria-label={box?'题图':'原卷题面'}>
    <ScanLayers sheet={sheet} index={index}/>
  </svg>
}

/** Only the active question is interactive. Guide pages have a full-page crop and no cells. */
export default function Paper({ sheet, practice, statuses, givenVisible, onSelect, onWrite }: Props) {
  const i = practice.index
  const q = sheet.questions[i]
  const { crop } = q
  return <svg viewBox={crop.join(' ')} className="mx-auto block h-auto w-full select-none bg-white"
    style={!q.region && !q.guide ? { maxWidth: Math.max(q.daily ? 176 : 220,crop[2]*1.55) } : undefined} aria-label={sheet.name}>
    <ScanLayers sheet={sheet} index={i}/>
    {cells(q,i).map((cell,j) =>
      <PaperCell key={cell.key} cell={cell} position={j} entry={practice.answers[cell.key]} selected={practice.active === j}
        region={q.region} showGiven={givenVisible(cell)} status={practice.checked[i] ? statuses[i] : undefined}
        select={() => onSelect(i,j)} write={onWrite} />)}
  </svg>
}
