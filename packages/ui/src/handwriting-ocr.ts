import type { HandwritingStroke } from './HandwritingField'

type Ink = readonly HandwritingStroke[]
export type OcrStatus = 'idle' | 'loading' | 'ready' | 'failed'
export type Prediction = { text: string; score: number }
export type Rows = Prediction[][]

// Crop to ink bounds, preserving aspect ratio. Adjacent cells share a baseline in the word pass.
function raster(group: Ink[], sentence: boolean) {
  const regions = group.map(ink => {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const stroke of ink) for (const {x,y} of stroke) {
      left = Math.min(left,x)
      top = Math.min(top,y)
      right = Math.max(right,x)
      bottom = Math.max(bottom,y)
    }
    const w = right-left, h = bottom-top
    const scale = 40/Math.max(120,h,w/(sentence ? 15 : 1))
    return { ink, left, top, w, h, scale, width: sentence ? Math.ceil(w*scale)+10 : 48 }
  })
  const canvas = document.createElement('canvas')
  canvas.width = regions.reduce((total,r) => total+r.width,0)
  canvas.height = 48
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('canvas')
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,48)
  ctx.strokeStyle = ctx.fillStyle = 'black'
  ctx.lineWidth = sentence ? 1.65 : 2.15
  ctx.lineCap = ctx.lineJoin = 'round'
  let offset = 0
  for (const { ink,left,top,w,h,scale,width } of regions) {
    const dx = offset+(width-w*scale)/2-left*scale
    const dy = (48-h*scale)/2-top*scale
    for (const line of ink) {
      if (!line.length) continue
      ctx.beginPath()
      ctx.arc(dx+line[0].x*scale,dy+line[0].y*scale,ctx.lineWidth/2,0,Math.PI*2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(dx+line[0].x*scale,dy+line[0].y*scale)
      for (const point of line) ctx.lineTo(dx+point.x*scale,dy+point.y*scale)
      ctx.stroke()
    }
    offset += width
  }
  const pixels = ctx.getImageData(0,0,canvas.width,48).data
  const gray = new Uint8Array(canvas.width*48)
  for (let i = 0; i < gray.length; i++) gray[i] = pixels[4*i]
  return { gray, width: Math.max(320,Math.ceil(canvas.width/32)*32) }
}

// Own one session per workbook, with bounded waits and no ink persisted in browser storage.
export class Paddle {
  private worker?: Worker
  private loading?: Promise<boolean>
  private finish?: (result: boolean) => void
  private sequence = 0
  private requests = new Map<number,(rows: Rows) => void>()
  private queue = Promise.resolve()
  private failed = false

  constructor(private status: (value: OcrStatus) => void) {}

  close(failed = false) {
    this.worker?.terminate()
    this.worker = undefined
    this.finish?.(false)
    this.loading = undefined
    this.requests.forEach(resolve => resolve([]))
    this.requests.clear()
    this.failed = failed
    if (failed) this.status('failed')
  }

  load() {
    if (this.loading) return this.loading
    this.failed = false
    this.status('loading')
    let worker: Worker
    try {
      worker = new Worker('/workbook-ocr/v1/recognizer.mjs',{ type: 'module' })
    } catch {
      this.close(true)
      return Promise.resolve(false)
    }
    this.worker = worker
    this.loading = new Promise<boolean>(resolve => {
      const timer = setTimeout(() => this.close(true),60_000)
      this.finish = ok => {
        clearTimeout(timer)
        this.finish = undefined
        resolve(ok)
      }
    })
    worker.onerror = () => { if (worker === this.worker) this.close(true) }
    worker.onmessage = ({ data }) => {
      if (worker !== this.worker) return
      if (data.error) this.close(true)
      else if (data.ready) {
        this.status('ready')
        this.finish?.(true)
      } else this.requests.get(data.id)?.(data.rows)
    }
    return this.loading
  }

  read(group: Ink[], sentence: boolean, signal: AbortSignal): Promise<Rows> {
    const run = async (): Promise<Rows> => {
      if (signal.aborted || this.failed || !await this.load() || signal.aborted || !this.worker) return []
      const {gray,width} = raster(group,sentence)
      const id = ++this.sequence
      const worker = this.worker
      return new Promise<Rows>(resolve => {
        const timer = setTimeout(() => this.close(true),10_000)
        this.requests.set(id,rows => {
          clearTimeout(timer)
          this.requests.delete(id)
          resolve(rows)
        })
        try { worker.postMessage({id,gray,width},[gray.buffer]) }
        catch { this.close(true) }
      })
    }
    const result = this.queue.then(run).catch(() => [] as Rows)
    this.queue = result.then(() => undefined)
    return result
  }
}

// Render only the selected strokes onto fresh paper. Never screenshot the workbook or the DOM.
export function inkImage(selected: { strokes: Ink; aspect?: number }[]) {
  const canvas = document.createElement('canvas')
  const sentence = selected[0].aspect !== undefined
  const columns = Math.min(4,selected.length)
  const width = sentence ? 1600 : 256
  const height = 276
  canvas.width = width*columns
  canvas.height = height*Math.ceil(selected.length/columns)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  selected.forEach((cell,i) => {
    ctx.save()
    ctx.translate((i%columns)*width,Math.floor(i/columns)*height)
    ctx.strokeStyle = '#aaa'
    ctx.strokeRect(1,1,width-2,height-2)
    ctx.fillStyle = '#444'
    ctx.font = 'bold 22px sans-serif'
    ctx.fillText(String(i+1),10,25)
    const aspect = cell.aspect ?? 1
    const scale = Math.min(222,(width-24)/aspect)
    ctx.translate((width-scale*aspect)/2,32+(222-scale)/2)
    ctx.scale(scale/1000,scale/1000)
    ctx.strokeStyle = 'black'
    ctx.fillStyle = 'black'
    ctx.lineWidth = sentence ? 30 : 40
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const stroke of cell.strokes) {
      if (!stroke.length) continue
      ctx.beginPath()
      ctx.arc(stroke[0].x,stroke[0].y,ctx.lineWidth/2,0,Math.PI*2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(stroke[0].x,stroke[0].y)
      for (const p of stroke) ctx.lineTo(p.x,p.y)
      ctx.stroke()
    }
    ctx.restore()
  })
  return canvas.toDataURL('image/png')
}
