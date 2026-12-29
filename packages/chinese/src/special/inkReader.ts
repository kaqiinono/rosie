import type { HandwritingStroke } from '@rosie/ui'
import { Paddle, type Rows } from '@rosie/ui/handwriting-ocr'
import type { SpecialCell } from './types'
import type { LocalReading } from './inkPolicy'

type Ink = SpecialCell['strokes']
export function compactStroke(stroke: HandwritingStroke, limit: number): Ink[number] {
  // Keep endpoints and enough intermediate points to reproduce the child's original path.
  const count = Math.min(stroke.length, limit)
  return Array.from({ length: count }, (_, i) => {
    const p = stroke[Math.round(i * (stroke.length - 1) / Math.max(1, count - 1))]
    return { x: Math.round(p.x), y: Math.round(p.y) }
  })
}

type Job = { candidates: string[]; result: LocalReading | null; done: Promise<LocalReading | null> }

// Identity follows the immutable stroke array. Undo, rewriting and compacting replace it.
// Keep the model warm across questions, never cache an answer by character or cell number.
const jobs = new WeakMap<Ink, Job>()
let paddle: Paddle | undefined
let worker: Worker | undefined
let idle: ReturnType<typeof setTimeout> | undefined
let sequence = 0
const pending = new Map<number, (value: string | null) => void>()

function closeTrace() {
  worker?.terminate()
  worker = undefined
  pending.forEach(resolve => resolve(null))
  pending.clear()
}

function readTrace(strokes: Ink): Promise<string | null> {
  if (!worker) {
    const current = new Worker(new URL('./trace.worker.ts', import.meta.url), { type: 'module' })
    worker = current
    current.onmessage = ({ data }) => {
      if (worker === current) pending.get(data.id)?.(data.trace)
    }
    current.onerror = () => { if (worker === current) closeTrace() }
  }
  const reader = worker
  const id = ++sequence
  return new Promise(resolve => {
    const timer = setTimeout(closeTrace, 7500)
    pending.set(id, value => {
      clearTimeout(timer)
      pending.delete(id)
      resolve(value)
    })
    try { reader.postMessage({ id, strokes }) } catch { closeTrace() }
  })
}

function inkEngine() {
  clearTimeout(idle)
  idle = setTimeout(() => {
    closeTrace()
    paddle?.close()
    paddle = undefined
  }, 90_000)
  const engine: Paddle = paddle ??= new Paddle(status => {
    if (status === 'failed' && paddle === engine) paddle = undefined
  })
  return engine
}

export function prepareInkReader() {
  void inkEngine().load()
}

async function recognize(strokes: Ink, job: Job): Promise<LocalReading | null> {
  const engine = inkEngine()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const [trace, rows] = await Promise.all([
      readTrace(strokes),
      Promise.race([
        engine.read([strokes], false, controller.signal),
        new Promise<Rows>(resolve => controller.signal.addEventListener('abort', () => resolve([]), { once: true })),
      ]),
    ])
    if (controller.signal.aborted && !trace) return null
    // 只从笔迹中取候选字。选字后的判分仍需独立核对。
    if (rows.length === 1) job.candidates = rows[0].map(row => row.text).filter(text => /^[\u3400-\u9fff]$/.test(text)).slice(0, 4)
    const top = rows[0]?.[0]
    const single = rows.length === 1 && top && /^[\u3400-\u9fff]$/.test(top.text)
    return {
      trace, ocr: single ? top.text : null, score: single ? top.score : 0,
      ambiguous: rows.length > 1 || (!!top && !single) || (rows[0]?.[1]?.score ?? 0) >= 0.15,
    }
  } finally { clearTimeout(timer) }
}

export function readInk(strokes: Ink) {
  const existing = jobs.get(strokes)
  if (existing) return existing
  const job: Job = { candidates: [], result: null, done: Promise.resolve(null) }
  // Yield before rasterization even if the model has loaded and submit was tapped immediately.
  job.done = new Promise<void>(resolve => setTimeout(resolve, 0))
    .then(() => recognize(strokes, job)).catch(() => null).then(value => {
      job.result = value
      if (!value) jobs.delete(strokes)
      return value
    })
  jobs.set(strokes, job)
  return job
}

// An intact word can supply extra candidates. Never fill gaps with printed characters.
export async function wordCandidates(inks: (Ink | null)[], signal: AbortSignal) {
  if (!paddle || inks.length < 2 || inks.length > 4 ||
      !inks.every((ink): ink is Ink => !!ink?.length)) return []
  const rows = await paddle.read(inks, false, signal)
  return rows.length === inks.length ? rows.map(row => {
    const top = row[0]
    return top?.score >= 0.55 && /^[\u3400-\u9fff]$/.test(top.text) ? top.text : ''
  }) : []
}
