import { phonicsRulesByInitial, positionFits, silentLetters, type PhonicsClass } from './phonics-rules'
export type { PhonicsClass } from './phonics-rules'

export interface PhonicsSegment {
  text: string
  cls: PhonicsClass
  isMagicE?: boolean
  magicArcStart?: boolean
  magicArcEnd?: boolean
  syllableDotBefore?: boolean
}

interface Match {
  spelling: string
  sound: string
  cls: PhonicsClass
  silent?: number[]
}

function pronunciation(ipa: string) {
  const normalized = ipa.trim().replace(/^[/\[]|[/\]]$/g, '')
    .replace(/ɡ/g, 'g').replace(/ɹ/g, 'r').replace(/ɛ/g, 'e')
    .replace(/ɚ/g, 'ər').replace(/ɝ/g, 'ɜr').replace(/l̩/g, 'əl').replace(/n̩/g, 'ən')
    .replace(/\(ə\)/g, 'ə').replace(/[.͡]/g, '')
  let sounds = ''
  let stressPending = false
  const stressed = new Set<number>()
  for (const symbol of normalized) {
    if (symbol === 'ˈ' || symbol === 'ˌ') {
      stressPending = true
      continue
    }
    if (stressPending && /[aeiouæɑɒɔəɜɪʊʌ]/.test(symbol)) {
      stressed.add(sounds.length)
      stressPending = false
    }
    sounds += symbol
  }
  return { sounds, stressed }
}

// Each choice must leave a valid alignment for BOTH remaining strings.
// Memoizing failed pairs bounds the search even with doubled letters and silent e.
function align(word: string, ipa: string, boundaries: Set<number>): Match[] | null {
  const { sounds, stressed } = pronunciation(ipa)
  const failed = new Set<number>()
  function visit(letter: number, phone: number): Match[] | null {
    if (letter === word.length) return phone === sounds.length ? [] : null
    const key = letter * (sounds.length + 1) + phone
    if (failed.has(key)) return null

    if (word[letter] === '-') {
      const separator = /^[\s-]*/.exec(sounds.slice(phone))![0]
      const tail = visit(letter + 1, phone + separator.length)
      if (tail) return [{ spelling: '-', sound: separator, cls: 'ph-plain' }, ...tail]
    }
    // A doubled consonant usually represents one sound, including before a consonant-le ending.
    if (word[letter] === word[letter + 1] && /[bcdfgklmnprstz]/.test(word[letter])) {
      const tail = visit(letter + 1, phone)
      if (tail) return [{ spelling: word[letter], sound: '', cls: 'ph-plain' }, ...tail]
    }
    for (const rule of phonicsRulesByInitial.get(word[letter]) ?? []) {
      if (!word.startsWith(rule.spelling, letter) || !positionFits(rule, word, letter)) continue
      const end = letter + rule.spelling.length
      if (Array.from(boundaries).some(boundary => boundary > letter && boundary < end)) continue
      for (const sound of rule.sounds) {
        if (!sounds.startsWith(sound, phone)) continue
        const tail = visit(end, phone + sound.length)
        if (!tail) continue
        const weakI = rule.cls === 'ph-vowel' && sound === 'ɪ' && stressed.size > 0 && !stressed.has(phone)
        const silent = silentLetters(rule, sound)
        return [{ spelling: rule.spelling, sound, cls: weakI ? 'ph-weak' : rule.cls, silent }, ...tail]
      }
    }
    failed.add(key)
    return null
  }
  return visit(0, 0)
}

// Without a pronunciation, keep only familiar spelling patterns and avoid guessing vowel quality.
const spellingOnly = /tch|dge|sh|ch|th|ph|ck|ng|ee|oo/g
function fallback(word: string, boundaries: Set<number>): Match[] {
  const letters: Match[] = Array.from(word, spelling => ({ spelling, sound: '', cls: 'ph-plain' }))
  for (const match of [...word.matchAll(spellingOnly)].reverse()) {
    const start = match.index!
    const end = start + match[0].length
    if (Array.from(boundaries).some(boundary => boundary > start && boundary < end)) continue
    const cls = /^(ee|oo)$/.test(match[0]) ? 'ph-digraph' : 'ph-cluster'
    letters.splice(start, match[0].length, { spelling: match[0], sound: '', cls })
  }
  return letters
}

const letterNames: Record<string, string[]> = {
  a: ['eɪ'], e: ['iː', 'i'], i: ['aɪ'], o: ['əʊ', 'oʊ'], u: ['juː', 'ju', 'uː', 'u'],
}

function analyzeWord(word: string, syllables?: string[], ipa?: string) {
  const lower = word.toLowerCase()
  const boundaries = new Set<number>()
  if (syllables?.join('').toLowerCase() === lower) {
    let end = 0
    for (const syllable of syllables.slice(0, -1)) {
      end += syllable.length
      boundaries.add(end)
    }
  }
  const aligned = ipa?.trim() ? align(lower, ipa, boundaries) : null
  const matches = aligned ?? fallback(lower, boundaries)
  let magicStart: number | undefined
  const [vowel, consonant, finalE] = matches.slice(-3)
  if (finalE?.cls === 'ph-silent' && /^[bcdfghjklmnpqrstvwxyz]$/.test(consonant.spelling)
    && letterNames[vowel.spelling]?.includes(vowel.sound)) {
    const start = lower.length - 3
    if (!boundaries.has(start + 1) && !boundaries.has(start + 2)) magicStart = start
  }
  return { matches, boundaries, magicStart }
}

export function colorizeWord(word: string, syllables?: string[], ipa?: string): PhonicsSegment[] {
  const { matches, boundaries, magicStart } = analyzeWord(word, syllables, ipa)
  const segments: PhonicsSegment[] = []
  for (const match of matches) {
    for (let i = 0; i < match.spelling.length; i++) {
      const index = segments.length
      const cls = match.cls === 'ph-silent' && !match.silent?.includes(i) ? 'ph-plain' : match.cls
      segments.push({ text: word[index], cls, syllableDotBefore: boundaries.has(index) })
    }
  }

  // Draw the split-vowel arc only when the vowel has its letter-name sound and e is silent.
  if (magicStart !== undefined) {
    segments[magicStart].cls = segments[magicStart + 2].cls = 'ph-magic'
    segments[magicStart].magicArcStart = segments[magicStart + 2].magicArcEnd = true
  }
  return segments
}

function splitAlphaCore(token: string): { prefix: string; core: string; suffix: string } | null {
  const first = token.search(/[a-zA-Z]/)
  if (first === -1) return null
  let last = first
  for (let i = token.length - 1; i >= 0; i--) {
    if (/[a-zA-Z]/.test(token[i])) {
      last = i
      break
    }
  }
  return {
    prefix: token.slice(0, first),
    core: token.slice(first, last + 1),
    suffix: token.slice(last + 1),
  }
}

/** Colorize the alphabetic core of a token, preserving leading/trailing punctuation. */
function buildWordGroup(token: string, syllables?: string[], ipa?: string): PhonicsSegment[] {
  const parts = splitAlphaCore(token)
  if (!parts) return [{ text: token, cls: 'ph-plain' }]

  const { prefix, core, suffix } = parts
  const segments: PhonicsSegment[] = []
  if (prefix) segments.push({ text: prefix, cls: 'ph-plain' })
  if (core.length >= 2) {
    segments.push(...colorizeWord(core, syllables, ipa))
  } else if (core.length === 1) {
    segments.push({ text: core, cls: 'ph-plain' })
  }
  if (suffix) segments.push({ text: suffix, cls: 'ph-plain' })
  return segments
}

export function buildPhonicsSegments(text: string, syllables?: string[], ipa?: string): PhonicsSegment[][] {
  const words = text.trim().split(/\s+/)
  if (words.length === 1) {
    return [buildWordGroup(text, syllables, ipa)]
  }
  const phones = ipa?.trim().replace(/^[/\[]|[/\]]$/g, '').split(/\s+/)
  return words.map((word, i) => buildWordGroup(word, undefined, phones?.length === words.length ? phones[i] : undefined))
}

export interface PhonicsChunk {
  positions: number[]
  cls: PhonicsClass
  sound: string
  silentPositions: number[]
}

export function getPhonicsChunks(text: string, syllables?: string[], ipa?: string): PhonicsChunk[] {
  const tokens = [...text.matchAll(/\S+/g)]
  const phones = ipa?.trim().replace(/^[/\[]|[/\]]$/g, '').split(/\s+/)
  const chunks: PhonicsChunk[] = []
  for (const [index, token] of tokens.entries()) {
    const word = token[0]
    if (!/^[a-z]+(?:-[a-z]+)*$/i.test(word)) continue
    const wordIpa = tokens.length === 1 ? ipa : phones?.length === tokens.length ? phones[index] : undefined
    const { matches, magicStart } = analyzeWord(word, tokens.length === 1 ? syllables : undefined, wordIpa)
    let offset = token.index
    if (magicStart !== undefined) {
      const finalE = offset + magicStart + 2
      chunks.push({ positions: [offset + magicStart, finalE], cls: 'ph-magic', sound: '', silentPositions: [finalE] })
    }
    const magicEnd = magicStart === undefined ? undefined : offset + magicStart + 2
    for (const { spelling, cls, sound, silent } of matches) {
      if (offset !== magicEnd && (spelling.length > 1 || silent?.length)) {
        chunks.push({
          positions: Array.from(spelling, (_, i) => offset + i),
          cls,
          sound,
          silentPositions: silent?.map((i) => offset + i) ?? [],
        })
      }
      offset += spelling.length
    }
  }
  return chunks
}

export function getWordSizeClass(word: string): 'xs' | 'sm' | 'md' | 'lg' | 'xl' {
  // Use non-space character count for consistent visual weight across cards
  const chars = word.replace(/\s+/g, '').length
  if (chars <= 4)  return 'xl'   // lazy, only, home
  if (chars <= 6)  return 'lg'   // enjoy, happy
  if (chars <= 9)  return 'md'   // helpful, picture
  if (chars <= 13) return 'sm'   // grandchild, only child
  return 'xs'                    // uncomfortable, grandmother
}

export const PHONICS_LEGEND = [
  { cls: 'ph-vowel', color: '#ff6b6b', label: '短元音' },
  { cls: 'ph-long', color: '#f1948a', label: '长元音' },
  { cls: 'ph-digraph', color: '#45b7d1', label: '元音组合' },
  { cls: 'ph-cluster', color: '#ff9f43', label: '辅音组合' },
  { cls: 'ph-blend', color: '#f0b27a', label: '辅音丛' },
  { cls: 'ph-r', color: '#bb8fce', label: 'R控元音' },
  { cls: 'ph-magic', color: '#f7dc6f', label: '魔力E' },
  { cls: 'ph-suffix', color: '#82e0aa', label: '常见词尾' },
  { cls: 'ph-rime', color: '#80bfff', label: '韵脚' },
  { cls: 'ph-weak', color: '#c4b5fd', label: '弱读' },
  { cls: 'ph-silent', color: '#888', label: '静音字母' },
] as const
