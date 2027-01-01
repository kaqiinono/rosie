import { lessonChipTag } from './english-helpers'
import type { WordEntry } from '@rosie/core'
import type { PrintPaper } from './english-practice-print-helpers'
import { definitionId, inks, sizes, type Mark, type PrintPicture, type PrintSettings } from './print-highlights'

// Draw with the device's fonts so Chinese definitions and IPA survive PDF export.
const width = 595.28
const height = 841.89
const margin = 36
const scale = 2.5

// Each A4 page contains one JPEG. Blob sizes give byte-accurate PDF stream
// lengths and cross-reference offsets without decoding all images into memory.
function assemblePdf(images: Blob[], pixelWidth: number, pixelHeight: number): Blob {
  const parts: BlobPart[] = []
  const offsets = [0]
  let size = 0
  function append(part: string | Blob) {
    parts.push(part)
    size += typeof part === 'string' ? part.length : part.size // PDF syntax is ASCII.
  }
  function object(body: string, stream?: Blob) {
    offsets.push(size)
    append(`${offsets.length - 1} 0 obj\n${body}\n`)
    if (stream) {
      append('stream\n')
      append(stream)
      append('\nendstream\n')
    }
    append('endobj\n')
  }

  append('%PDF-1.4\n')
  object('<< /Type /Catalog /Pages 2 0 R >>')
  const kids = images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')
  object(`<< /Type /Pages /Count ${images.length} /Kids [${kids}] >>`)
  for (const image of images) {
    const id = offsets.length
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`)
    object(`<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>`, image)
    const drawing = new Blob([`q ${width} 0 0 ${height} 0 0 cm /Im Do Q`])
    object(`<< /Length ${drawing.size} >>`, drawing)
  }
  const xref = size
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`)
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`)
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts, { type: 'application/pdf' })
}

export async function createPracticePdf(papers: PrintPaper[], settings: PrintSettings) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('Canvas unavailable')
  const ctx = context
  ctx.scale(scale, scale)
  ctx.textBaseline = 'top'
  const pages: Blob[] = []
  let y = margin
  let pageNumber = 0
  function clearPage() {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width / scale, canvas.height / scale)
    ctx.fillStyle = '#171717'
    y = margin
  }
  async function finishPage() {
    ctx.font = '9px sans-serif'
    ctx.fillText(String(++pageNumber), width / 2, height - 24)
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(blob => blob?.type === 'image/jpeg' ? resolve(blob) : reject(new Error('JPEG unavailable')), 'image/jpeg', 0.93),
    )
    pages.push(jpeg)
    clearPage()
  }
  type Run = { text: string; mark?: Mark }
  const body = '11px sans-serif'
  const heading = 'bold 14px sans-serif'
  const size = sizes[settings.size]
  const definition = `${size}px sans-serif`
  const leading = Math.ceil(size * 1.6)
  const padding = (mark?: Mark) => mark && mark.fill !== 'none' ? size * 0.2 : 0

  // Keep source offsets through line breaks so even a wrapped phrase retains its markings.
  function wrap(text: string, font: string, marks: Mark[] = []) {
    const lines: Run[][] = [[]]
    let x = 0
    function append(token: string, mark?: Mark) {
      ctx.font = mark ? `bold ${font}` : font
      const length = ctx.measureText(token).width
      const pad = padding(mark)
      if (length + 2 * pad > width - margin * 2 && Array.from(token).length > 1) {
        for (const char of token) append(char, mark)
        return
      }
      const line = lines[lines.length - 1]
      const previous = line[line.length - 1]
      // Draw a whole phrase as one rounded highlight, including its spaces.
      if (mark && previous?.mark === mark && token !== '\n') {
        const delta = ctx.measureText(previous.text + token).width - ctx.measureText(previous.text).width
        if (x + delta <= width - margin * 2) {
          previous.text += token
          x += delta
          return
        }
      }
      if (token === '\n' || x + length + 2 * pad > width - margin * 2) {
        lines.push([])
        x = 0
      }
      if (!x && !token.trim()) return
      lines[lines.length - 1].push({ text: token, mark })
      x += length + 2 * pad
    }
    for (const match of text.matchAll(/[A-Za-z0-9'’-]+|\r?\n|./gu)) {
      const start = match.index!
      const token = match[0]
      const mark = marks.find(m => start < m.end && start + token.length > m.start)
      append(token === '\r\n' ? '\n' : token, mark)
    }
    return lines
  }

  function markedLine(prefix: string, word: WordEntry, suffix = '') {
    const marks = (settings.marks.get(definitionId(word)) ?? []).map(m => ({
      ...m, start: m.start + prefix.length, end: m.end + prefix.length,
    }))
    return wrap(prefix + word.explanation + suffix, definition, marks)
  }

  function decorate(mark: Mark, x: number, length: number) {
    if (mark.fill !== 'none') {
      ctx.fillStyle = inks[mark.fill].paper
      const pad = padding(mark)
      ctx.beginPath()
      ctx.roundRect(x - pad, y, length + 2 * pad, size * 1.15, size * 0.28)
      ctx.fill()
    }
    if (mark.style === 'none') return
    const bottom = y + size * 1.27
    ctx.strokeStyle = inks[mark.lineColor].line
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(x, bottom)
    if (mark.style === 'wavy') {
      for (let dx = 0; dx <= length; dx += 0.5) {
        ctx.lineTo(x + dx, bottom + 1.15 * Math.sin((x + dx) * Math.PI / 3))
      }
    } else {
      ctx.lineTo(x + length, bottom)
      if (mark.style === 'double') {
        ctx.moveTo(x, bottom + 2.3)
        ctx.lineTo(x + length, bottom + 2.3)
      }
    }
    ctx.stroke()
  }

  async function write(lines: Run[][], font: string, step = 16) {
    for (const line of lines) {
      if (y + step > height - margin) await finishPage()
      let x = margin
      const runs = line.map(({ text, mark }) => {
        ctx.font = mark ? `bold ${font}` : font
        const length = ctx.measureText(text).width
        const pad = padding(mark)
        if (mark) decorate(mark, x + pad, length)
        const run = { text, x: x + pad, font: ctx.font }
        x += length + 2 * pad
        return run
      })
      // Paint all ink last so backgrounds cannot cover adjacent glyphs.
      ctx.fillStyle = '#171717'
      for (const run of runs) {
        ctx.font = run.font
        ctx.fillText(run.text, run.x, y)
      }
      y += step
    }
  }

  const pictureFor = (word: WordEntry) => settings.pictures.get(definitionId(word))
  const pictureHeight = (picture?: PrintPicture) => picture ? picture.height + 8 : 0

  async function writePicture(picture?: PrintPicture) {
    if (!picture) return
    if (y + pictureHeight(picture) > height - margin) await finishPage()
    ctx.drawImage(picture.image, margin + 16, y + 2, picture.width, picture.height)
    y += pictureHeight(picture)
  }

  async function writePaper({ title, sections }: PrintPaper) {
    pageNumber = 0
    await write(wrap(title, heading), heading, 20)
    await write(wrap('姓名：____________　　 日期：____________', body), body)
    for (const section of sections) {
      y += 10
      for (const [index, question] of section.questions.entries()) {
        const { word, type } = question
        const tag = [word.vocabType, lessonChipTag(word.unit, word.lesson)].filter(Boolean).join(' · ')
        const isDefinition = type === 'A' || type === 'C'
        const prompt = isDefinition
          ? markedLine(`${question.num}. `, word, `  [${tag}]`)
          : wrap(`${question.num}. ${question.prompt}  [${tag}]`, body)
        const ipa = question.ipa ? wrap(question.ipa, body) : []
        const picture = isDefinition ? pictureFor(word) : undefined
        const options = type === 'B'
          ? question.options.map(o => ({
            lines: o.definition ? markedLine(`${o.label}. `, o.definition) : wrap(o.text, definition),
            picture: o.definition ? pictureFor(o.definition) : undefined,
          }))
          : question.options.length ? [{
            lines: wrap(question.options.map(o => `${o.label}. ${o.text}`).join('     '), body),
            picture: undefined,
          }] : []
        const gridHeight = type === 'C' ? 36 : 0
        const promptStep = isDefinition ? leading : 16
        const optionStep = type === 'B' ? leading : 16
        const optionHeight = (option: typeof options[number]) =>
          option.lines.length * optionStep + pictureHeight(option.picture)
        const needed = (index === 0 ? 22 : 0) + prompt.length * promptStep + pictureHeight(picture)
          + ipa.length * 16 + options.reduce((sum, option) => sum + optionHeight(option), 0) + gridHeight
        if (y > margin && y + needed > height - margin) await finishPage()
        if (index === 0) await write(wrap(section.title, heading), heading, 22)
        await write(prompt, isDefinition ? definition : body, promptStep)
        await writePicture(picture)
        await write(ipa, body)
        for (const option of options) {
          if (y > margin && y + optionHeight(option) > height - margin) await finishPage()
          await write(option.lines, type === 'B' ? definition : body, optionStep)
          await writePicture(option.picture)
        }
        if (gridHeight) {
          if (y + gridHeight > height - margin) await finishPage()
          for (let i = 0; i < 4; i++) {
            ctx.fillStyle = i === 0 || i === 3 ? '#854d0e' : '#78716c'
            ctx.fillRect(margin, y + 4 + i * 9, width - margin * 2, 0.65)
          }
          ctx.fillStyle = '#171717'
          y += gridHeight
        }
        y += 8
      }
    }
    await finishPage()
  }

  try {
    clearPage()
    for (const paper of papers) await writePaper(paper)
    return assemblePdf(pages, canvas.width, canvas.height)
  } finally {
    canvas.width = canvas.height = 0
  }
}

export async function createPracticeZip(papers: PrintPaper[], settings: PrintSettings) {
  // Reuse the ZIP writer shipped with the vocabulary importer. Member names are ASCII.
  const { CFB } = await import('xlsx')
  const archive = CFB.utils.cfb_new()
  for (const [index, paper] of papers.entries()) {
    const pdf = await createPracticePdf([paper], settings)
    CFB.utils.cfb_add(archive, `${String.fromCharCode(65 + index)}.pdf`, new Uint8Array(await pdf.arrayBuffer()))
  }
  const bytes = CFB.write(archive, { type: 'array', fileType: 'zip' })
  return new Blob([new Uint8Array(bytes)], { type: 'application/zip' })
}
