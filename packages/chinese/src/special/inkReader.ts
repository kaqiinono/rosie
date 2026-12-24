import { Paddle } from '@rosie/ui/handwriting-ocr'
import type { SpecialCell } from './types'
import type { LocalReading } from './inkPolicy'

type Ink = SpecialCell['strokes']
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

async function recognize(strokes: Ink, job: Job): Promise<LocalReading | null> {
  clearTimeout(idle)
  idle = setTimeout(() => {
    closeTrace()
    paddle?.close()
    paddle = undefined
  }, 90_000)
  const engine: Paddle = paddle ??= new Paddle(status => {
    if (status === 'failed' && paddle === engine) paddle = undefined
  })
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 12_000)
  try {
    const [trace, rows] = await Promise.all([
      readTrace(strokes), engine.read([strokes], false, controller.signal),
    ])
    if (controller.signal.aborted) return null
    // 自由写话可选候选字。判题仍然只读原来的 LocalReading。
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
      return value
    })
  jobs.set(strokes, job)
  return job
}
