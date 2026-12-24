import { shuffle } from '../utils/chinese-helpers'

/** 1–4 表示四声，5 表示轻声。作答时用 0 表示还没有选声调。 */
export type Syllable = { letters: string; tone: number }

const marks = ['\u0304', '\u0301', '\u030c', '\u0300']

/** 按孩子已经拼出的字母标调。空格保留原位，不用正确答案补空或推断。 */
export function markSyllable(letters: string, tone: number): string {
  const mark = marks[tone - 1]
  if (!mark) return letters
  // 有 a 标 a，没 a 找 o、e。iu、ui 标后一个元音。
  let at = letters.indexOf('a')
  if (at < 0) at = letters.search(/[oe]/)
  if (at < 0) at = Math.max(letters.lastIndexOf('i'), letters.lastIndexOf('u'), letters.lastIndexOf('ü'))
  if (at < 0) return letters
  return (letters.slice(0, at + 1) + mark + letters.slice(at + 1)).normalize('NFC')
}

/** 只拆分已核定的单音节。保留 ü 的两点，拒绝多重声调或标错位置的数据。 */
export function parseSyllable(raw: string): Syllable | null {
  const text = raw.trim().toLowerCase().normalize('NFC')
  const chars = [...text.normalize('NFD')]
  const accent = chars.find(c => marks.includes(c))
  const tone = accent ? marks.indexOf(accent) + 1 : 5
  const letters = chars.filter(c => !marks.includes(c)).join('').normalize('NFC')
  if (letters.length > 6 || !/^(?:[bpmfdtnlgkhjqxryw]|[zcs]h?)?[aoeiuü]{1,3}(?:ng?|r)?$/.test(letters)) return null
  return markSyllable(letters, tone) === text ? { letters, tone } : null
}

const similar: Record<string, string> = {
  b: 'dp', p: 'bq', d: 'tb', t: 'd', g: 'k', k: 'g', n: 'lm', l: 'n', m: 'n',
  j: 'qx', q: 'jp', x: 'js', f: 'h', h: 'f', r: 'l', z: 'cs', c: 'zs', s: 'cz',
  a: 'oe', o: 'a', e: 'ai', i: 'eu', u: 'ao', ü: 'u',
}

export function letterPool(letters: string, seed: number): string[] {
  const size = letters.length <= 3 ? 6 : letters.length + 4
  const related = (letters.endsWith('n') ? 'g' : '') + (/^[zcs]/.test(letters) ? 'h' : '') +
    [...letters].map(c => similar[c] ?? '').join('')
  const fallback = shuffle([...'abcdefghijklmnopqrstuüwxyz'], seed)
  const candidates = new Set([...shuffle([...new Set(related)], seed + 1), ...fallback])
  const extras = [...candidates].filter(c => !letters.includes(c)).slice(0, size - letters.length)
  // 答案所需的重复字母逐个保留，干扰字母不重复。避免正确音节直接排成一串。
  const keys = shuffle([...letters, ...extras], seed + 2)
  const start = keys.join('').indexOf(letters)
  if (letters.length > 1 && start >= 0) {
    const other = keys.indexOf(extras[0])
    keys[other] = keys[start + 1]
    keys[start + 1] = extras[0]
  }
  return keys
}

export function checkSyllable(expected: Syllable, letters: string, tone: number) {
  return { lettersOK: letters === expected.letters, toneOK: tone === expected.tone }
}
