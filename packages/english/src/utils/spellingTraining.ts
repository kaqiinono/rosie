import type { EnglishPlanAttempt, SpellingLevel, SpellingMode, WordEntry } from '@rosie/core'
import { getPhonicsChunks } from './phonics'
import { phonicsRulesByInitial } from './phonics-rules'

export const spellingModes = {
  smart: '智能进阶', phonics: '基础拼读', mixed: '混合拼写', letters: '独立拼写',
} satisfies Record<SpellingMode, string>

export function parseSpellingMode(value: unknown): SpellingMode {
  return typeof value === 'string' && Object.hasOwn(spellingModes, value) ? value as SpellingMode : 'smart'
}

export const levels = {
  1: { label: '组合辨析', chunks: 'all', distractors: 1 },
  2: { label: '混合挖空', chunks: 'one', distractors: 2 },
  3: { label: '字母挖空', chunks: 'none', distractors: 3 },
  4: { label: '组合拼写', chunks: 'all', distractors: 2 },
  5: { label: '混合拼写', chunks: 'one', distractors: 3 },
  6: { label: '单字母拼写', chunks: 'none', distractors: 4 },
} as const
const presets = { phonics: [1, 4], mixed: [2, 5], letters: [3, 6] } as const
// Stage 2 starts letter completion, stage 3 starts full-word spelling.
// A weak word gets more support within its current stage; the formal check stays independent.
const gapLevels = [1, 1, 2, 3, 3] as const
const writingLevels = [4, 4, 4, 5, 6] as const
const alphabet = 'abcdefghijklmnopqrstuvwxyz'

function supportedStageIndex(box: number, misses: number) {
  return Math.max(0, Math.min(4, box - 1) - Math.min(2, Math.max(0, misses)))
}

export function gapLevel(mode: SpellingMode = 'smart', box = 1, misses = 0): SpellingLevel {
  if (mode !== 'smart') return presets[mode][0]
  return gapLevels[supportedStageIndex(box, misses)] ?? 1
}

export function writingLevel(mode: SpellingMode = 'smart', box = 1, misses = 0): SpellingLevel {
  if (box >= 5) return 6
  if (mode !== 'smart') return presets[mode][1]
  return writingLevels[supportedStageIndex(box, misses)] ?? 4
}

export function planLevel(mode: SpellingMode = 'smart', type: 'C' | 'D', history: EnglishPlanAttempt[],
  known = false): SpellingLevel {
  if (mode !== 'smart') return presets[mode][type === 'D' ? 0 : 1]
  const writing = type === 'C'
  const min = writing ? 4 : 1
  const max = writing ? 6 : 3
  const last = history.filter(a => a.task === type).sort((a, b) => b.at.localeCompare(a.at))[0]
  const previous = last?.spellingLevel ?? (writing && last?.independent ? 6 : min)
  let level = last ? (last.correct ? max : previous - 1) : known ? max : min
  if (!writing) {
    const latest = history.filter(a => a.task === 'C').sort((a, b) => b.at.localeCompare(a.at))[0]
    if (latest?.correct && (!last || latest.at > last.at)) level = Math.max(level, (latest.spellingLevel ?? 6) - 2)
  }
  return Math.min(max, Math.max(min, level)) as SpellingLevel
}

// Keep at least one visible letter and never turn spaces or punctuation into gaps.
export function expandMask(answer: string, mask: string, level: SpellingLevel, seed: number) {
  if (level !== 2 && level !== 3) return mask
  const visible = [...answer.matchAll(/[a-z]/gi)].map(m => m.index!).filter(i => mask[i] !== '_')
  const result = mask.split('')
  const count = level === 2 ? 1 : Math.ceil(visible.length / 2)
  for (let i = 0; i < count && visible.length > 1; i++) {
    const [position] = visible.splice((seed + i) % visible.length, 1)
    result[position] = '_'
  }
  return result.join('')
}

const rules = [...phonicsRulesByInitial.values()].flat()
export function spellingPool(answers: string[], entry: WordEntry | undefined, level: SpellingLevel,
  mask?: string, alternatives: string[] = [], variant = 0) {
  const profile = levels[level]
  const required = new Set<string>()
  const distractors = new Set<string>()
  for (const word of answers) {
    const open = (i: number) => !mask || mask[i] === '_'
    const pieces = new Map<number, string>()
    const chunks = getPhonicsChunks(word, entry?.syllables, entry?.ipa)
      .filter(({ positions: p }) => p.length >= 2 && p.length <= 3 && p.length < word.length &&
        p.every((pos, i) => pos === p[0] + i && open(pos)))
    if (profile.chunks !== 'none') {
      // A contiguous vowel team can be offered even when IPA is unavailable.
      // Never concatenate isolated blanks across the word or phrase.
      if (!chunks.length && mask) {
        for (const match of mask.matchAll(/_{2,3}/g)) {
          const start = match.index!
          const part = word.slice(start, start + match[0].length)
          const rule = rules.find(r => r.cls === 'ph-digraph' && r.spelling === part.toLowerCase())
          if (rule && part.length < word.length) {
            chunks.push({ positions: [...part].map((_, i) => start + i), cls: rule.cls, sound: '', silentPositions: [] })
          }
        }
      }
      for (const chunk of chunks) {
        const start = chunk.positions[0]
        const part = word.slice(start, start + chunk.positions.length)
        pieces.set(start, part)
        if (mask) for (const alt of alternatives) {
          if (alt.length !== mask.split('_').length - 1) continue
          const offset = mask.slice(0, start).split('_').length - 1
          const option = alt.slice(offset, offset + part.length)
          if (option.length === part.length && option !== part) distractors.add(option)
        }
        const similar = rules.filter(r => r.cls === chunk.cls && r.spelling.length === part.length &&
          r.spelling !== part.toLowerCase()).sort((a, b) =>
          Number(b.sounds.includes(chunk.sound)) - Number(a.sounds.includes(chunk.sound)))
        if (similar[0]) distractors.add(similar[0].spelling)
        if (profile.chunks === 'one') break
      }
    }
    for (let i = 0; i < word.length;) {
      const token = pieces.get(i) ?? word[i]
      if (open(i) && token !== ' ') required.add(token)
      i += token.length
    }
  }

  const options = new Set(required)
  const letters = [...required].filter(s => s.length === 1)
  const candidates = [...distractors]
  for (const letter of letters) {
    const peers = /[aeiou]/i.test(letter) ? 'aeiou' : 'bcdfghjklmnpqrstvwxyz'
    const start = peers.indexOf(letter.toLowerCase()) + 1 + variant % (peers.length - 1)
    candidates.push(peers[start % peers.length])
  }
  // Avoid giving away a single gap by mixing different-length choices.
  if (!letters.length && mask && required.size === 1) {
    const [target] = required
    for (const rule of rules) if (rule.spelling.length === target.length) candidates.push(rule.spelling)
  } else {
    const offset = variant % alphabet.length
    candidates.push(...alphabet.slice(offset), ...alphabet.slice(0, offset))
  }
  for (const candidate of candidates) {
    if (options.size >= required.size + profile.distractors) break
    if (candidate && !answers.includes(candidate) &&
        ![...options].some(token => token.toLowerCase() === candidate.toLowerCase())) options.add(candidate)
  }
  return [...options]
}
