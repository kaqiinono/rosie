export type PhonicsClass =
  | 'ph-vowel' | 'ph-long' | 'ph-digraph' | 'ph-cluster' | 'ph-blend' | 'ph-r'
  | 'ph-magic' | 'ph-suffix' | 'ph-silent' | 'ph-plain' | 'ph-rime' | 'ph-weak'

type Position = 'any' | 'onset' | 'coda' | 'ending' | 'suffix' | 'afterS' | 'afterVowelTeam'
  | 'beforeFrontVowel' | 'silentOnset' | 'silentAfterM' | 'silentContext'
export interface PhonicsRule {
  spelling: string
  sounds: string[]
  cls: PhonicsClass
  position: Position
  silent?: number[]
}

function silentRules(pairs: Record<string, [sounds: string, ...letters: number[]]>, position: Position): PhonicsRule[] {
  return Object.entries(pairs).map(([spelling, [sounds, ...silent]]) => ({
    spelling, sounds: sounds.split(' '), cls: 'ph-silent', position, silent,
  }))
}

function rules(cls: PhonicsClass, pairs: Record<string, string>, position: Position = 'any'): PhonicsRule[] {
  return Object.entries(pairs).map(([spelling, sounds]) => ({
    spelling, sounds: sounds.split(' '), cls, position,
  }))
}

const consonants: Record<string, string> = {
  b: 'b', c: 'k s', d: 'd', f: 'f', g: 'g dʒ', h: 'h', j: 'dʒ', k: 'k', l: 'l',
  m: 'm', n: 'n ŋ', p: 'p', q: 'k', r: 'r', s: 's z', t: 't', v: 'v', w: 'w',
  x: 'ks gz z', y: 'j', z: 'z',
}
const blends = 'str spl spr scr shr thr br cr dr fr gr pr tr bl cl fl gl pl sl sc sk sm sn sp st sw tw'
const blendSounds: Record<string, string> = { scr: 'skr', shr: 'ʃr', thr: 'θr', cr: 'kr', cl: 'kl', sc: 'sk' }
for (const blend of blends.split(' ')) blendSounds[blend] ??= blend

const patterns = [
  ...silentRules({ kn: ['n', 0], wr: ['r', 0], gn: ['n', 0], ps: ['s', 0], pn: ['n', 0],
    pt: ['t', 0], rh: ['r', 1], gh: ['g', 1] }, 'onset'),
  ...silentRules({ mb: ['m', 1], mn: ['m', 1], gn: ['n', 0], bt: ['t', 0], pt: ['t', 0] }, 'coda'),
  ...silentRules({ sc: ['s', 1], gu: ['g', 1] }, 'beforeFrontVowel'),
  ...silentRules({ tle: ['əl', 0], cle: ['əl', 0] }, 'afterS'),
  ...silentRules({ et: ['eɪ', 1], ngue: ['ŋ', 2, 3] }, 'ending'),
  ...silentRules({ ps: ['', 0, 1], nes: ['nz', 1],
    b: ['', 0], h: ['', 0], l: ['', 0], t: ['', 0], d: ['', 0], s: ['', 0], w: ['', 0] }, 'silentContext'),
  ...silentRules({ oul: ['ʊ', 2] }, 'any'),
  ...rules('ph-weak', { ei: 'ə' }, 'silentContext'),
  ...rules('ph-cluster', { thm: 'ðəm' }, 'silentContext'),
  ...rules('ph-suffix', {
    ous: 'əs', tion: 'ʃən tʃən', sion: 'ʒən ʃən', ture: 'tʃə tʃər',
    ful: 'fəl fʊl', less: 'ləs', ness: 'nəs', ment: 'mənt', ling: 'lɪŋ', ing: 'ɪŋ',
    ible: 'əbəl ɪbəl', able: 'əbəl', ical: 'ɪkəl', ity: 'ɪti əti', ify: 'ɪfaɪ əfaɪ',
    ise: 'aɪz', ize: 'aɪz', ance: 'əns', ence: 'əns',
  }, 'suffix'),
  ...rules('ph-suffix', {
    ble: 'bəl', cle: 'kəl', dle: 'dəl', fle: 'fəl', gle: 'gəl', kle: 'kəl',
    ple: 'pəl', tle: 'təl', zle: 'zəl',
  }, 'suffix'),
  ...rules('ph-weak', { al: 'əl', en: 'ən' }, 'ending'),
  ...rules('ph-weak', { an: 'ən' }, 'coda'),
  ...rules('ph-rime', { an: 'æn', ong: 'ɒŋ ɔŋ ɑŋ', all: 'ɔːl ɔl ɑl' }, 'coda'),
  ...rules('ph-cluster', { se: 's z' }, 'afterVowelTeam'),
  ...rules('ph-r', {
    are: 'eə ər ɛr er', ore: 'ɔː ɔr', air: 'eə ɛr er', ear: 'ɪə ɪr ɜː ɜr eə ɛr',
    eer: 'ɪə ɪr', eir: 'eə ɛr er', our: 'ɔː ɔr aʊə aʊr', ere: 'ɪə ɪr eə ɛr', ier: 'ɪə ɪr',
    ure: 'jʊə jʊr ʊə ʊr', ar: 'ɑːr ɑr ɑː', er: 'ɜː ɜr ər ə',
    ir: 'ɜː ɜr', or: 'ɔːr ɔr ɔː ər ə', ur: 'ɜː ɜr ər ə',
  }),
  ...rules('ph-digraph', {
    oo: 'uː u ʊ ʌ', ee: 'iː i', ea: 'iː i e eɪ', ai: 'eɪ e aɪ', ay: 'eɪ',
    oa: 'əʊ oʊ', oe: 'əʊ oʊ uː u', ou: 'aʊ ʌ uː u ʊ əʊ oʊ', ow: 'aʊ əʊ oʊ',
    oi: 'ɔɪ', oy: 'ɔɪ', au: 'ɔː ɔ ɑ', aw: 'ɔː ɔ ɑ', ie: 'aɪ iː i',
    ue: 'juː ju uː u', eu: 'juː ju uː u', ei: 'iː i eɪ aɪ e', ui: 'uː u ɪ', ough: 'ʌf ɒf ɔf ɔː əʊ oʊ uː aʊ',
    aigh: 'eɪ', eigh: 'eɪ', igh: 'aɪ', augh: 'ɔː ɔ ɑː ɑ æf ɑːf ɒf', ey: 'iː i eɪ', ew: 'juː ju uː u',
  }),
  ...rules('ph-cluster', {
    tch: 'tʃ', dge: 'dʒ', ch: 'tʃ k ʃ dʒ', sh: 'ʃ', th: 'θ ð', wh: 'w h ʍ',
    ph: 'f', ck: 'k', ng: 'ŋ', nk: 'ŋk', qu: 'kw k', gh: 'g f',
  }),
  ...rules('ph-blend', blendSounds),
  ...rules('ph-rime', { al: 'ɔː ɔ' }, 'coda'),
  ...rules('ph-long', { a: 'eɪ ɑː', e: 'iː i eɪ', i: 'aɪ iː i', o: 'əʊ oʊ uː', u: 'juː ju uː u', y: 'aɪ i' }),
  ...rules('ph-vowel', { a: 'æ ɒ ɑ ɔ e', e: 'e ɪ', i: 'ɪ', o: 'ɒ ɑ ɑː ɔ ʌ ʊ', u: 'ʌ ʊ ɪ', y: 'ɪ' }),
  ...rules('ph-weak', { a: 'ə', e: 'ə', i: 'ə', o: 'ə', u: 'ə' }),
  ...rules('ph-plain', consonants),
  ...rules('ph-silent', { w: '', k: '' }, 'silentOnset'),
  ...rules('ph-silent', { b: '' }, 'silentAfterM'),
  ...rules('ph-silent', { e: '' }, 'ending'),
].sort((a, b) => b.spelling.length - a.spelling.length)

export function silentLetters(rule: PhonicsRule, sound: string): number[] {
  if (rule.silent) return rule.silent
  if (rule.cls === 'ph-silent') return [0]
  if (rule.spelling === 'wh') return sound === 'w' ? [1] : sound === 'h' ? [0] : []
  if (/^(?:aigh|eigh|igh|ough|augh)$/.test(rule.spelling) && !sound.endsWith('f')) {
    return [rule.spelling.length - 2, rule.spelling.length - 1]
  }
  if (rule.spelling === 'al' && rule.cls === 'ph-rime') return [1]
  return []
}

export const phonicsRulesByInitial = new Map<string, PhonicsRule[]>()
for (const rule of patterns) {
  const initial = rule.spelling[0]
  if (!phonicsRulesByInitial.has(initial)) phonicsRulesByInitial.set(initial, [])
  phonicsRulesByInitial.get(initial)!.push(rule)
}

const silentContexts: Record<string, RegExp> = {
  b: /^su\|tle/,
  ps: /^cor\|s?$/,
  nes: /^wed\|day/,
  ei: /^for\|gn/,
  thm: /^rhy\|s?$/,
  h: /^(?:\|(?:our|onest|onou?r|eir)|ex\||ve\|ic)/,
  l: /a\|[fkm]/,
  t: /[sf]\|en/,
  d: /^(?:we\|nesday|han\|some|san\|wich)/,
  s: /^(?:a?i\|l[ae]|debri\|$)/,
  w: /^(?:s\|ord|ans\|er)/,
}

// These word endings can precede a regular inflection, e.g. noodle + s.
export function positionFits(rule: PhonicsRule, word: string, start: number): boolean {
  const end = start + rule.spelling.length
  switch (rule.position) {
    case 'any': return true
    case 'onset': return start === 0
    case 'silentOnset': return start === 0 && (word.startsWith('wr') || word.startsWith('kn'))
    case 'silentAfterM': return start > 0 && word[start - 1] === 'm' && /^s?$/.test(word.slice(end))
    case 'coda': return !/[aeiouy]/.test(word[end] ?? '')
    case 'ending': return /^(s|d)?$/.test(word.slice(end))
    case 'suffix': return /[aeiouy]/.test(word.slice(0, start)) && /^(s|d)?$/.test(word.slice(end))
    case 'afterS': return word[start - 1] === 's' && /^(s|d)?$/.test(word.slice(end))
    case 'afterVowelTeam': return /[aeiou]{2}$/.test(word.slice(0, start)) && end === word.length
    case 'beforeFrontVowel': return /^[eiy]/.test(word.slice(end))
    case 'silentContext': return silentContexts[rule.spelling]?.test(`${word.slice(0, start)}|${word.slice(end)}`) ?? false
  }
}
