'use client'

import type { WordEntry } from '@rosie/core'
import { acceptedSpellings, normalizeSpelling } from '../../utils/english-helpers'

type Cell = { entered: string; expected: string; changed: boolean }

// Align insertions and omissions so a single missing letter doesn't mark the whole suffix wrong.
function align(entered: string, expected: string, exact: boolean) {
  const left = Array.from(entered)
  const right = Array.from(expected)
  const same = (a: string, b: string) => exact ? a === b : a.toLowerCase() === b.toLowerCase()
  const costs = Array.from({ length: left.length + 1 }, (_, i) =>
    Array.from({ length: right.length + 1 }, (_, j) => i + j))
  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      const replace = same(left[i - 1], right[j - 1]) ? 0 : 1
      costs[i][j] = Math.min(costs[i - 1][j - 1] + replace, costs[i - 1][j] + 1, costs[i][j - 1] + 1)
    }
  }
  const cells: Cell[] = []
  let i = left.length
  let j = right.length
  while (i || j) {
    const match = i > 0 && j > 0 && same(left[i - 1], right[j - 1])
    if (i && j && costs[i][j] === costs[i - 1][j - 1] + (match ? 0 : 1)) {
      cells.push({ entered: left[--i], expected: right[--j], changed: !match })
    } else if (i && costs[i][j] === costs[i - 1][j] + 1) {
      cells.push({ entered: left[--i], expected: '', changed: true })
    } else {
      cells.push({ entered: '', expected: right[--j], changed: true })
    }
  }
  return { cells: cells.reverse(), distance: costs[left.length][right.length] }
}

export default function SpellingComparison({ word, submitted, gapAnswer }: {
  word: WordEntry | string
  submitted: string
  /** D uses the exact spelling issued with the mask. */
  gapAnswer?: string
}) {
  const typed = gapAnswer === undefined ? normalizeSpelling(submitted, true) : submitted
  const targets = gapAnswer === undefined
    ? acceptedSpellings(word).filter(value => !/[()]/.test(value)).map(value => normalizeSpelling(value, true))
    : [gapAnswer]
  const exact = gapAnswer !== undefined || (typeof word !== 'string' && word.caseSensitiveSpelling === true)
  const { cells } = (targets.length ? targets : [typeof word === 'string' ? word : word.word])
    .map(target => align(typed, target, exact))
    .reduce((best, next) => next.distance < best.distance ? next : best)

  return <dl className="grid min-w-0 gap-3">
    {(['entered', 'expected'] as const).map(row => {
      const correct = row === 'expected'
      const label = correct ? '正确答案' : '你的答案'
      return <div key={row} className="min-w-0">
        <dt className={correct ? 'text-sm font-bold text-emerald-300' : 'text-sm font-bold text-rose-300'}>{label}</dt>
        <dd className="mt-1 font-mono text-[clamp(1.35rem,6vw,2rem)] font-bold leading-relaxed whitespace-pre-wrap text-white [overflow-wrap:anywhere]">
          {cells.map((cell, index) => {
            const letter = cell[row]
            if (!cell.changed) return letter
            if (!letter) return <span key={index} aria-hidden className="inline-block w-[1ch] border-b-2 border-dashed border-white/60" />
            return <strong key={index} className={correct
              ? 'rounded bg-emerald-400/20 text-emerald-200 underline underline-offset-4'
              : 'rounded bg-rose-400/20 text-rose-200 underline underline-offset-4'}>
              {letter === ' ' ? '␣' : letter}
            </strong>
          })}
        </dd>
      </div>
    })}
  </dl>
}
