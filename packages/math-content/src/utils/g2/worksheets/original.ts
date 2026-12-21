'use client'

import { isValidElement, type ReactNode } from 'react'
import { sanitizeProblemText } from '@rosie/ui/rich-text'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import type { Problem } from '@rosie/core'
import { longArithmeticFigure } from './long-arithmetic-figure'
import type { QuestionContent, WorksheetFigure } from './model'

function plainText(markup: string) {
  const text = markup.replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<sup>(.*?)<\/sup>/gi, '^($1)').replace(/<sub>(.*?)<\/sub>/gi, '_($1)')
  return new DOMParser().parseFromString(sanitizeProblemText(text), 'text/html').body.textContent?.trim() ?? ''
}

function puzzleFigure(spec: NonNullable<Problem['verticalPuzzle']>): WorksheetFigure {
  if (spec.op === '×' || spec.op === '÷') return longArithmeticFigure(spec)
  type Row = typeof spec.result
  const labels: { x: number; y: number; text: string }[] = []
  const paths: { d: string }[] = []
  let y = 14
  let maxWidth = 0
  for (const block of [spec, ...(spec.blocks ?? [])]) {
    const chained = block === spec && spec.chainSubtract && spec.chainResult
    const rows = [...block.operands, block.result, ...(chained ? [spec.chainSubtract!, spec.chainResult!] : [])]
    const width = Math.max(...rows.map(row => row.length))
    maxWidth = Math.max(maxWidth, width)
    function addRow(row: Row, sign = '', topRule = false) {
      if (topRule) paths.push({ d: 'M2 ' + (y - 13) + 'h' + (18 * (width + 1)) })
      if (sign) labels.push({ x: 10, y, text: sign })
      row.forEach((cell, i) => {
        if (cell === 'spacer') return
        const text = cell === null ? '□' : typeof cell === 'number' ? String(cell) :
          String(cell.fixed ?? spec.knownSymbols?.[cell.sym] ?? cell.label ?? cell.sym)
        labels.push({ x: 28 + 18 * (width - row.length + i), y, text })
      })
      y += 20
    }
    block.operands.forEach((row, i) => addRow(row, i === block.operands.length - 1 ? block.op : ''))
    addRow(block.result, '', true)
    if (chained) {
      addRow(spec.chainSubtract!, '−')
      addRow(spec.chainResult!, '', true)
    }
    y += 5
  }
  return { kind: 'svg', viewBox: '0 0 ' + (18 * (maxWidth + 2)) + ' ' + y, paths, labels }
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('无法读取题图'))
    reader.readAsDataURL(blob)
  })
}

async function imageBytes(src: string) {
  const url = new URL(src, location.href)
  if (url.origin !== location.origin) throw new Error('题图地址无效')
  const response = await fetch(url)
  if (!response.ok) throw new Error('题图加载失败')
  const blob = await response.blob()
  if (!blob.type.startsWith('image/')) throw new Error('题图格式无效')
  return dataUrl(blob)
}

// Freeze the actual image bytes or SVG, so saved papers never depend on a later lesson asset.
async function freezeFigure(node: ReactNode): Promise<WorksheetFigure | undefined> {
  if (!node) return undefined
  if (isValidElement<{ src?: string; alt?: string }>(node) && typeof node.props.src === 'string') {
    return { kind: 'images', images: [{ src: await imageBytes(node.props.src), alt: node.props.alt ?? '题图' }] }
  }
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    flushSync(() => root.render(node))
    const images = await Promise.all(Array.from(container.querySelectorAll('svg, img')).filter(el =>
      !el.parentElement?.closest('svg')).map(async el => {
      if (el instanceof SVGSVGElement) {
        const svg = new XMLSerializer().serializeToString(el)
        return { src: await dataUrl(new Blob([svg], { type: 'image/svg+xml' })), alt: el.getAttribute('aria-label') ?? '题图' }
      }
      return { src: await imageBytes(el.getAttribute('src') ?? ''), alt: el.getAttribute('alt') ?? '题图' }
    }))
    if (!images.length) throw new Error('无法保存这道原题的图示')
    return { kind: 'images', images }
  } finally {
    root.unmount()
  }
}

export async function originalContent(problem: Problem, answerOverride?: string, uploaded?: {
  figure?: string | null
  analysis?: string | null
}): Promise<QuestionContent | null> {
  if (problem.checkAnswer && !problem.verticalPuzzle?.readonly && !answerOverride) return null
  let figure: WorksheetFigure | undefined
  try {
    figure = problem.verticalPuzzle && !problem.figureNode
      ? puzzleFigure(problem.verticalPuzzle)
      : await readImageFigure(uploaded?.figure, '题图') ?? await freezeFigure(problem.figureNode)
    if (problem.requiresFigure && !figure) return null
  } catch {
    // A required diagram must be available before selecting the original.
    return null
  }
  const answerFigure = await readImageFigure(uploaded?.analysis, '参考答案图')
    ?? await readImageFigure(problem.analysisImg, '参考答案图')
    ?? (problem.verticalPuzzle?.solutionFills && (problem.verticalPuzzle.op === '×' || problem.verticalPuzzle.op === '÷')
      ? longArithmeticFigure(problem.verticalPuzzle, true) : undefined)
  const parts = [problem, ...(problem.additionalQuestions ?? [])]
  let text = plainText(problem.text)
  const extra = parts.filter(q => q.finalQ && !text.includes(plainText(q.finalQ)) &&
    (parts.length > 1 || !/[？?]/.test(text)))
  if (extra.length) text += '\n' + extra.map(q => plainText(q.finalQ)).join('　')
  const answer = answerOverride ?? (problem.selfAssessment ? plainText(problem.analysis.join('<br/>')) : parts.map(q =>
    (parts.length > 1 ? plainText(q.finalQ) + ' ' : '') + q.finalAns + q.finalUnit).join('；'))
  return { text, answer, ...(figure ? { figure } : {}), ...(answerFigure ? { answerFigure } : {}) }
}

async function readImageFigure(src: string | null | undefined, alt: string): Promise<WorksheetFigure | undefined> {
  if (!src) return undefined
  try {
    return { kind: 'images', images: [{ src: await imageBytes(src), alt }] }
  } catch {
    return undefined
  }
}
