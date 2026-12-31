import { recognizeInk } from '@rosie/chinese'
import type { HandwritingPoint, HandwritingStroke } from '@rosie/ui'
import type { Field } from './sheets'
import type { Paddle, Prediction, Rows } from './paddle'
import { resolveReading, type Entry } from './practice'

type Ink = readonly HandwritingStroke[]

// Small independent symbol vocabulary for the preview. No answer key is used for transcription.
// Each pair is an (x,y) point in tenths of a square; spaces separate pen strokes.
const examples = {
  '0': ['51221317385978878251', '51211317396987837151', '51211317385978837151'],
  '1': ['5159','6139','235159','345159','5159 3979'],
  '2': ['133161827453281979','133171837555291989','13216182745337392979'],
  '3': ['1231718364456587793918','1171434586793918','1231718364457587793918'],
  '4': ['611686 7279','511676 7179','411676 6269','151686 6169'],
  '5': ['8111145487793918','31145476783919 3181','7111145487793918'],
  '6': ['7123162839698775531536','6123162839698775533526','71231528396987755315'],
  '7': ['118139','118149','11714149','118139 3565'],
  '8': ['51211368877939182564837151','5121133558876939182564837151','5121133565876939182764837151','5121133575837151 45172969877545'],
  '9': ['8555251321518389','817555251321618249','817545231321618149','81552513215181 8189'],
  '+': ['1585 5159'],
  '−': ['1585'],
  '×': ['1189 8119'],
  '÷': ['1585 52 58'],
}

function sample(stroke: HandwritingStroke) {
  const lengths = [0]
  for (let i = 1; i < stroke.length; i++) {
    lengths.push(lengths[i-1] + Math.hypot(stroke[i].x-stroke[i-1].x, stroke[i].y-stroke[i-1].y))
  }
  let end = 0
  return Array.from({ length: 20 }, (_, i) => {
    const d = lengths[lengths.length-1] * i / 19
    while (end < stroke.length - 1 && lengths[end] < d) end++
    const start = Math.max(0,end-1)
    const t = (d-lengths[start]) / (lengths[end]-lengths[start] || 1)
    return {
      x: stroke[start].x + t*(stroke[end].x-stroke[start].x),
      y: stroke[start].y + t*(stroke[end].y-stroke[start].y),
    }
  })
}

function shape(ink: Ink) {
  const points = ink.flatMap(sample)
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const left = Math.min(...xs), top = Math.min(...ys)
  const w = Math.max(...xs)-left, h = Math.max(...ys)-top
  const size = Math.max(w,h)
  return { size, points: points.map(p => ({
    x: (p.x-left-w/2)/(size || 1), y: (p.y-top-h/2)/(size || 1),
  })) }
}

const templates = Object.entries(examples).map(([symbol, paths]) => ({
  symbol,
  shapes: paths.map(path => shape(path.split(' ').map(part =>
    (part.match(/../g) ?? []).map(pair => ({ x: +pair[0], y: +pair[1] })),
  )).points),
}))

function distance(a: HandwritingPoint[], b: HandwritingPoint[]) {
  return a.reduce((sum,p) => {
    let best = Infinity
    for (const q of b) best = Math.min(best,(p.x-q.x)**2 + (p.y-q.y)**2)
    return sum + best
  },0) / a.length
}

async function traceSymbol(kind: Field['kind'], ink: Ink) {
  if (kind === 'sentence') return null
  if (kind === 'hanzi') return recognizeInk(ink.map(stroke => [...stroke]))
  if (!ink.length || ink.length > 4) return null
  const { size, points } = shape(ink)
  if (size < 160) return null
  const ranked = templates.filter(t => /\d/.test(t.symbol) === (kind === 'digit'))
    .map(({ symbol, shapes }) => ({
      symbol, cost: Math.min(...shapes.map(s => distance(s,points) + distance(points,s))),
    })).sort((a,b) => a.cost-b.cost)
  const [first, second] = ranked
  return first.cost < 0.027 && second.cost > first.cost*1.45 + 0.004 ? first.symbol : null
}

function symbol(kind: Field['kind'], text: string) {
  if (kind === 'hanzi') return /^\p{Script=Han}$/u.test(text) ? text : ''
  const normal = text.normalize('NFKC')
  if (kind === 'digit') return /^\d$/.test(normal) ? normal : ''
  return /^[+\-−×÷xX*/]$/.test(normal) ? normal.replace(/[xX*]/,'×').replace('/','÷').replace('-','−') : ''
}

// Only evidence from the handwriting enters this decision. Never consult the answer key.
function combine(kind: Field['kind'], rows: Rows, trace: string, context?: Prediction) {
  if (kind === 'sentence') {
    const ocr = rows.map(row => row[0]?.text ?? '').join('')
    const local = rows.every(row => row[0]?.score >= 0.80) ? ocr : ''
    return { trace, ocr, local, candidates: [] }
  }
  const row = rows.length === 1 ? rows[0] : []
  const top = row[0]
  const ocr = top ? symbol(kind,top.text) : ''
  const word = context && context.score >= 0.55 ? symbol(kind,context.text) : ''
  const candidates = Array.from(new Set([trace,ocr,word,...row.map(p => symbol(kind,p.text))].filter(Boolean))).slice(0,4)
  let local = ''
  // For a lone Chinese glyph, cross-check an isolated trace or uncertain OCR at submission.
  if (trace && (!ocr || ocr === trace) && (!word || word === trace)) {
    if (kind !== 'hanzi' || ocr || word) local = trace
  } else if (ocr && !trace && (!word || word === ocr) &&
      top.score >= (word ? 0.60 : kind === 'hanzi' ? 0.95 : 0.90)) local = ocr
  return { trace,ocr,word,local,candidates, ...(kind === 'hanzi' && ocr && { ocrScore: top.score }) }
}

export async function recognizeField(paddle: Paddle, kind: Field['kind'], entries: (Entry | undefined)[], signal: AbortSignal) {
  const completeWord = kind === 'hanzi' && entries.length > 1 && entries.every(e => e?.strokes.length)
  const word = completeWord ? await paddle.read(entries.map(e => e!.strokes),false,signal) : []
  return Promise.all(entries.map(async (entry,i) => {
    if (!entry?.strokes.length || entry.confirmed || signal.aborted) return entry
    const [trace,rows] = await Promise.all([
      traceSymbol(kind,entry.strokes).catch(() => null),
      paddle.read([entry.strokes],kind === 'sentence',signal),
    ])
    const evidence = combine(kind,rows,trace ?? '',word.length === entries.length ? word[i][0] : undefined)
    const text = resolveReading({ ...evidence, vision: entry.vision })
    return { ...entry, ...evidence, text, reading: false }
  }))
}
