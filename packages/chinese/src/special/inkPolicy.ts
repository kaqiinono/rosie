import type { HandwritingStroke } from '@rosie/ui'
import type { SpecialCell } from './types'

// Readings contain no prompt or expected answer. Only the grading step knows the key.
export type LocalReading = {
  trace: string | null
  ocr: string | null
  score: number
  ambiguous: boolean
  /** Explicit choice from the candidates shown for this ink. */
  confirmed?: string
  candidates?: string[]
}

export type InkEvidence = {
  batch: string
  local: LocalReading | null
  vision?: string | null
  complete?: boolean
}

function hanzi(value: unknown): value is string {
  return typeof value === 'string' && /^[\u3400-\u9fff]$/.test(value)
}

export function parseReading(value: unknown): LocalReading | null {
  if (!value || typeof value !== 'object') return null
  const { trace, ocr, score, ambiguous, confirmed } = value as Record<string, unknown>
  if ((trace !== null && !hanzi(trace)) || (ocr !== null && !hanzi(ocr)) ||
      typeof ambiguous !== 'boolean' || typeof score !== 'number' ||
      !Number.isFinite(score) || score < 0 || score > 1 || (!ocr && score !== 0)) return null
  const alternatives = (value as Record<string, unknown>).candidates
  const candidates = Array.isArray(alternatives) ? alternatives.slice(0, 4).filter(hanzi) : []
  return { trace, ocr, score, ambiguous, ...(hanzi(confirmed) && { confirmed, candidates }) }
}

// Provisional cutoffs, intentionally stricter for a negative decision.
const confident = 0.95
const negative = 0.99
const similar = ['未末', '土士', '晴睛情清请精蜻', '日目曰白自', '己已巳', '人入八', '王玉主',
  '干千于', '大太犬', '木本术', '刀力', '鸟乌', '午牛', '甲由申田', '侯候', '休体', '拔拨', '辨辩瓣辫']

// Check the left 日/目 component independently of the shared 青. Count the vertical,
// the folded top/right, and the separate horizontal bars. Don't assume stroke order.
function eyeOrSun(char: string, ink: readonly HandwritingStroke[]) {
  const count = char === '晴' ? 4 : 5
  if (ink.length !== count + 8) return false
  const bounds = ink.map(line => {
    const xs = line.map(p => p.x), ys = line.map(p => p.y)
    return { x: Math.min(...xs), right: Math.max(...xs), y: Math.min(...ys), bottom: Math.max(...ys) }
  }).sort((a,b) => a.x - b.x)
  const left = bounds.slice(0, count)
  const edge = Math.max(...left.map(b => b.right))
  const width = edge - left[0].x
  const height = Math.max(...left.map(b => b.bottom)) - Math.min(...left.map(b => b.y))
  if (width < 90 || height < 200 || edge >= bounds[count].x || width >= height) return false
  const bars = left.filter(b => b.right - b.x >= 0.55 * width && b.bottom - b.y <= height * 0.16)
    .sort((a,b) => a.y - b.y)
  return bars.length === count - 2 && bars.every((bar,i) => !i || bar.y - bars[i-1].y > height * 0.14) &&
    left.some(b => b.bottom - b.y > 0.65 * height && b.right - b.x < 0.35 * width) &&
    left.some(b => b.bottom - b.y > 0.65 * height && b.right - b.x > 0.65 * width)
}

// For 未/末 and 土/士 the relative lengths of the horizontal strokes are decisive.
// Abstain on joined, extra, missing, slanted or nearly equal bars.
export function distinct(char: string, ink: readonly HandwritingStroke[]) {
  if (!similar.some(group => group.includes(char))) return true
  if (char === '晴' || char === '睛') return eyeOrSun(char, ink)
  if (!'未末土士'.includes(char) || ink.length !== ('未末'.includes(char) ? 5 : 3)) return false
  const bars = ink.map(line => {
    const a = line[0], b = line[line.length - 1]
    const width = Math.abs(b.x - a.x)
    return { width, y: (a.y + b.y) / 2, rise: Math.abs(a.y - b.y) }
  }).filter(b => b.width >= 120 && b.rise < b.width * 0.2).sort((a, b) => a.y - b.y)
  if (bars.length !== 2 || bars[1].y - bars[0].y < 60) return false
  const ratio = bars[0].width / bars[1].width
  return '未土'.includes(char) ? ratio < 0.8 : ratio > 1.25
}

type Decision = {
  outcome: 'correct' | 'incorrect' | 'pending'
  recognized: string | null
  needsVision: boolean
}

export function decideInk(expected: string, ink: SpecialCell['strokes'], evidence: InkEvidence): Decision {
  const hold: Decision = { outcome: 'pending', recognized: null, needsVision: false }
  const { local, vision } = evidence
  if (!local || !ink.length || ink.some(line => !line.length)) return hold
  const { trace, ocr, score, confirmed } = local
  if (confirmed) {
    if (!hanzi(confirmed) || !local.candidates?.includes(confirmed)) return hold
    return { outcome: confirmed === expected ? 'correct' : 'incorrect', recognized: confirmed, needsVision: false }
  }
  // A conflicting candidate cannot be overruled by majority voting.
  if (trace && ocr && trace !== ocr) return hold
  if (local.ambiguous) return hold
  const candidate = trace ?? (score >= confident ? ocr : null)
  if (!candidate || (vision != null && vision !== candidate)) return hold
  if (!distinct(candidate, ink)) return hold
  const match = candidate === expected
  if (!match && (!trace || !ocr || score < negative ||
      similar.some(group => group.includes(expected)))) return hold
  const both = !!trace && !!ocr && score >= confident && !local.ambiguous
  if (!(both && match) && !vision) return { ...hold, needsVision: vision === undefined }
  return { recognized: candidate, outcome: match ? 'correct' : 'incorrect', needsVision: false }
}
