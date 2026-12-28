import type { EnglishPlanAttempt, SpellingLevel, SpellingMode, WordEntry } from '@rosie/core'
import { getPhonicsChunks, type PhonicsChunk } from './phonics'
import { phonicsRulesByInitial, positionFits, type PhonicsClass } from './phonics-rules'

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
  4: { label: '组合拼写', chunks: 'all', distractors: 0 },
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

// Full-word tiles must cover consecutive letters. Keep a split vowel and its
// intervening consonant together (make → m + ake).
export function writingChunks(word: string, entry: WordEntry | undefined, level: 4 | 5) {
  const chunks = getPhonicsChunks(word, entry?.syllables, entry?.ipa)
  const result: PhonicsChunk[] = []
  const syllables = entry?.syllables
  const boundaries = new Set<number>()
  if (syllables?.join('').toLowerCase() === word.toLowerCase()) {
    let end = 0
    for (const part of syllables.slice(0, -1)) {
      end += part.length
      boundaries.add(end)
    }
  }
  function add(start: number, length: number, cls: PhonicsClass, sound = '') {
    if (length < 2 || length >= word.length) return
    result.push({ positions: Array.from({ length }, (_, i) => start + i), cls, sound, silentPositions: [] })
  }
  for (const match of word.toLowerCase().matchAll(/[a-z]+/g)) {
    const text = match[0]
    const offset = match.index
    const end = offset + text.length
    const local = chunks.filter(({ positions }) => positions[0] >= offset && positions[0] < end)
    const before = result.length
    if (local.some(chunk => chunk.sound || chunk.cls === 'ph-magic')) {
      for (const { positions, cls, sound } of local) {
        add(positions[0], positions.at(-1)! - positions[0] + 1, cls, sound)
      }
    } else {
      // Without an IPA alignment, use the same longest-first spelling rules
      // as the phonics reader, respecting syllable boundaries.
      for (let i = 0; i < text.length;) {
        const rule = phonicsRulesByInitial.get(text[i])?.find(r =>
          r.spelling.length > 1 && r.spelling.length < text.length &&
          text.startsWith(r.spelling, i) && positionFits(r, text, i) &&
          ![...boundaries].some(b => b > offset + i && b < offset + i + r.spelling.length))
        if (rule) add(offset + i, rule.spelling.length, rule.cls)
        i += rule?.spelling.length ?? 1
      }
    }
    if (result.length !== before) continue
    // A word with no letter team can still be built from its syllables or
    // onset and rime (cat → c + at). Never offer the entire answer as a tile.
    if (boundaries.size) {
      let start = offset
      for (const stop of [...boundaries, end]) {
        if (stop <= start || stop > end) continue
        add(start, stop - start, 'ph-plain')
        start = stop
      }
    } else {
      const rime = /^[^aeiou]+([aeiou][^aeiou]+e?)$/.exec(text)?.[1]
      if (rime) add(end - rime.length, rime.length, 'ph-rime')
    }
  }
  result.sort((a, b) => a.positions[0] - b.positions[0])
  return level === 5 ? result.slice(0, 1) : result
}

// Count whole tiles, including spaces. Alternative spellings share a tray, so
// take the largest count per spelling instead of adding both answers together.
export function combinationTileCounts(answers: string[], entry?: WordEntry, lockedCount = 0) {
  const limits = new Map<string, number>()
  for (const word of answers) {
    const groups = new Map(writingChunks(word, entry, 4).map(({ positions }) => [positions[0], positions.length]))
    const counts = new Map<string, number>()
    for (let i = lockedCount; i < word.length;) {
      const tile = word.slice(i, i + (groups.get(i) ?? 1))
      const count = (counts.get(tile) ?? 0) + 1
      counts.set(tile, count)
      limits.set(tile, Math.max(limits.get(tile) ?? 0, count))
      i += tile.length
    }
  }
  return limits
}

// C4 has one button per distinct tile. Check the order of first use, even
// when repeats share a button or another spelling adds tiles to the tray.
export function avoidCombinationAnswerOrder(
  shuffled: string[], answers: string[], entry?: WordEntry, lockedCount = 0,
) {
  if (shuffled.length < 2) return shuffled
  const orders = answers.flatMap(answer =>
    (lockedCount ? [0, lockedCount] : [0]).map(start =>
      [...combinationTileCounts([answer], entry, start).keys()].filter(tile => tile !== ' '),
    ),
  ).filter(order => order.length > 1)

  function exposedOrders(tiles: string[]) {
    return orders.filter(order => {
      let next = 0
      for (const tile of tiles) {
        if (tile === order[next]) next++
      }
      return next === order.length
    }).length
  }

  let best = shuffled
  let exposed = exposedOrders(best)
  if (!exposed) return best
  // Reusing the same seed would reproduce the same layout. Try the reverse
  // and bounded rotations, keeping the best layout if variants conflict.
  const reversed = [...shuffled].reverse()
  for (let offset = 0; offset < shuffled.length; offset++) {
    for (const base of [reversed, shuffled]) {
      const candidate = [...base.slice(offset), ...base.slice(0, offset)]
      const count = exposedOrders(candidate)
      if (!count) return candidate
      if (count < exposed) {
        best = candidate
        exposed = count
      }
    }
  }
  return best
}

export function spellingPool(answers: string[], entry: WordEntry | undefined, level: SpellingLevel,
  mask?: string, alternatives: string[] = [], variant = 0) {
  if (level === 4 && !mask) {
    return [...combinationTileCounts(answers, entry).keys()].filter(tile => tile !== ' ')
  }
  const profile = levels[level]
  const required = new Set<string>()
  const distractors = new Set<string>()
  for (const word of answers) {
    const open = (i: number) => !mask || mask[i] === '_'
    const pieces = new Map<number, string>()
    if (profile.chunks !== 'none') {
      const chunks = !mask && level === 5
        ? writingChunks(word, entry, level)
        : getPhonicsChunks(word, entry?.syllables, entry?.ipa)
          .filter(({ positions: p }) => p.length >= 2 && p.length <= 3 && p.length < word.length &&
            p.every((pos, i) => pos === p[0] + i && open(pos)))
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
        if (!profile.distractors) continue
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

  if (!profile.distractors) return [...required]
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
