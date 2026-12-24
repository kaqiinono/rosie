import type { SpecialCell } from '../special/types'

export type PenInk = SpecialCell['strokes']
export type PaperMark = { char: string; ink?: PenInk; choices?: string[] }
export const punctuation = ['，', '。', '！', '？', '、', '：', '“', '”', '……', '——']
export const columns = 18
const indent = '　　'
const closing = /^[，。！？、：；”’）》】,.!?:;]$/u

export function paperText(marks: PaperMark[]) {
  if (!marks.length) return ''
  return indent + marks.map(mark => mark.char === '\n' ? '\n' + indent : mark.char || '□').join('')
}

// Keyboard edits preserve strokes on unchanged characters before and after the edit.
export function paperFromText(text: string, previous: PaperMark[] = []) {
  const chars = text.replace(/\r\n?/g, '\n').replace(/^　　/gm, '').match(/……|——|[\s\S]/gu) ?? []
  const next: PaperMark[] = chars.map(char => ({ char }))
  let start = 0
  while (start < next.length && chars[start] === previous[start]?.char) {
    next[start] = previous[start]
    start++
  }
  for (let i = chars.length - 1, j = previous.length - 1; i >= start && j >= start && chars[i] === previous[j]?.char; i--, j--) {
    next[i] = previous[j]
  }
  // Correcting an unreadable character by keyboard should not erase the original handwriting.
  if (chars.length === previous.length && previous[start]?.ink && previous[start].char === '□' &&
    next[start] && /^[\u3400-\u9fff]$/.test(next[start].char)) {
    next[start] = { ...previous[start], char: next[start].char }
  }
  return next
}

export function validPaper(value: unknown): value is PaperMark[] {
  return Array.isArray(value) && value.length <= 1600 && value.every(mark => {
    if (!mark || typeof mark.char !== 'string' || (Array.from(mark.char).length !== 1 &&
      mark.char !== '……' && mark.char !== '——' && !(mark.char === '' && mark.ink?.length))) return false
    if (mark.choices != null && (!Array.isArray(mark.choices) || mark.choices.length > 5 ||
      !mark.choices.every((ch: unknown) => typeof ch === 'string' && /^[\u3400-\u9fff]$/.test(ch)))) return false
    const ink: PenInk | undefined = mark.ink
    return !ink || (Array.isArray(ink) && ink.length <= 64 && ink.every(line => Array.isArray(line) &&
      line.length > 0 && line.length <= 256 && line.every(p => p && Number.isInteger(p.x) &&
        Number.isInteger(p.y) && p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 1000)))
  })
}

export type PaperBox = {
  index: number
  label?: string
  indent?: boolean
  tail?: string
  tailIndex?: number
}

// Keep punctuation and paragraph padding out of the stored stroke indices.
export function layoutPaper(marks: PaperMark[]) {
  const boxes: PaperBox[] = []
  function startLine() {
    boxes.push({ index: -1, indent: true }, { index: -1, indent: true })
  }
  startLine()
  marks.forEach(({ char }, index) => {
    const col = boxes.length % columns
    if (char === '\n') {
      if (col) for (let j = col; j < columns; j++) boxes.push({ index: -1 })
      startLine()
    } else if (col === 0 && closing.test(char)) {
      // A closing mark immediately following a full line shares the last square.
      const last = boxes[boxes.length - 1]
      last.tail = (last.tail ?? '') + char
      last.tailIndex = index
    } else if (char === '……' || char === '——') {
      if (col === columns - 1) boxes.push({ index: -1 })
      boxes.push({ index, label: char[0] }, { index, label: char[1] })
    } else {
      boxes.push({ index, label: char })
    }
  })
  const size = Math.max(8 * columns, Math.ceil((boxes.length + 1) / columns) * columns)
  for (let i = marks.length; boxes.length < size; i++) boxes.push({ index: i })
  return boxes
}

// Generate a private copy of the handwritten page using the existing work photo attachment.
export function paperImage(marks: PaperMark[]) {
  const boxes = layoutPaper(marks)
  const rows = boxes.length / columns
  const size = Math.min(96, Math.floor(2048 / Math.max(columns, rows)))
  const canvas = document.createElement('canvas')
  canvas.width = columns * size
  canvas.height = rows * size
  const ctx = canvas.getContext('2d')
  if (!ctx || size < 1) throw new Error('无法生成手写稿，请缩短内容后再试。')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineCap = ctx.lineJoin = 'round'
  boxes.forEach((box, i) => {
    const x = i % columns * size, y = Math.floor(i / columns) * size
    ctx.strokeStyle = '#8abbb0'
    ctx.lineWidth = 1
    ctx.strokeRect(x + .5, y + .5, size, size)
    ctx.fillStyle = ctx.strokeStyle = '#233b39'
    const ink = marks[box.index]?.ink
    if (ink) {
      ctx.lineWidth = Math.max(1, size * .026)
      for (const line of ink) {
        ctx.beginPath()
        for (const p of line) ctx.lineTo(x + p.x * size / 1000, y + p.y * size / 1000)
        ctx.stroke()
      }
    } else if (box.label) {
      ctx.font = size * .72 + 'px sans-serif'
      ctx.fillText(box.label, x + size * .5, y + size * .55)
    }
    if (box.tail) {
      ctx.font = size * .4 + 'px sans-serif'
      ctx.fillText(box.tail, x + size * .83, y + size * .8, size * .4)
    }
  })
  return canvas.toDataURL('image/jpeg', .86)
}
