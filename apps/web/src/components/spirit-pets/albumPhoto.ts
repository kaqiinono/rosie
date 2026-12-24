import { spiritById } from '@rosie/spirit-pets/catalog'
import type { EvolutionEvent, Outfit, PetId, Stage } from '@rosie/spirit-pets'
import type { HandwritingStroke } from '@rosie/ui'
import type { Subject } from '@/lib/spirit-pets'
import { dateLabel } from './personal'

export const kinds = { growth:'成长', badge:'成就', photo:'留影', teach:'小老师' }
export type Portrait = { id: PetId; stage: Stage; level: Stage; nick: string | null; outfit: Outfit }
type Work = { prompt: string; label?: string; answer: string; note: string; lines: HandwritingStroke[] }
export type Memory = {
  id: string; kind: keyof typeof kinds; title: string; note: string; favorite: boolean
  created_at: string; cast_list: Portrait[]; extra: { evolution?: EvolutionEvent; plan?: Partial<Record<Subject,'practice'|'checked'>>; pose?: string; subject?: Subject; work?: Work[] }
}
export const caption = (p: Portrait) => (p.nick || spiritById(p.id).nick) + ' · Lv.' + p.level
export const lift = (i: number, n: number) => n < 2 ? 0 : Math.sin(Math.PI*i/(n-1))

async function picture(src: string) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

// Compose only local, same-origin artwork and our own JSX ornament paths.
export async function savePhoto(memory: Memory, root: HTMLElement) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error()
  const cast = memory.cast_list
  const cols = Math.min(4,cast.length)
  const size = Math.min(410,Math.floor(1060/cols))
  const pitch = size + 66
  const rows = Math.ceil(cast.length/cols)
  const note = Array.from(memory.note)
  const notes = Array.from({ length:Math.ceil(note.length/38) },(_,i) => note.slice(i*38,i*38+38).join(''))
  canvas.width = 1140
  canvas.height = 250 + rows*pitch + notes.length*34
  ctx.fillStyle = '#fff9eb'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#324942'
  ctx.font = 'bold 45px sans-serif'
  ctx.fillText(memory.title,570,78,1040)
  ctx.font = '26px sans-serif'
  ctx.fillText(dateLabel(memory.created_at) + '   ·   ROSIE',570,126)
  for (const [i,p] of cast.entries()) {
    const row = Math.floor(i/cols)
    const count = Math.min(cols,cast.length-row*cols)
    const left = 570-count*size/2+(i%cols)*size
    const top = 190 + row*pitch - (memory.extra.pose === 'arc' ? 40*lift(i,cast.length) : 0)
    const sprite = root.querySelectorAll('[data-portrait]')[i]
    const source = sprite.querySelector('img')
    if (!source) throw new Error()
    const image = await picture(source.currentSrc || source.src)
    const svg = sprite.querySelector('svg')
    const inset = svg ? size*.1 : 0
    const side = size - 2*inset
    const ratio = side/Math.max(image.width,image.height)
    ctx.drawImage(image,left+(size-image.width*ratio)/2,top+size-inset-image.height*ratio,image.width*ratio,image.height*ratio)
    if (svg) {
      const copy = svg.cloneNode(true) as SVGSVGElement
      copy.setAttribute('viewBox','-37.5 -37.5 375 375')
      copy.setAttribute('width','600')
      copy.setAttribute('height','600')
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{ type:'image/svg+xml' }))
      try { ctx.drawImage(await picture(url),left,top,size,size) }
      finally { URL.revokeObjectURL(url) }
    }
    ctx.fillText(caption(p),left+size/2,top+size+36,size-14)
  }
  notes.forEach((line,i) => ctx.fillText(line,570,220+rows*pitch+i*34,1050))
  const link = document.createElement('a')
  link.download = 'Rosie-' + memory.id + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}
