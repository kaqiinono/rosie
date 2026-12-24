import { describe, expect, it } from 'vitest'
import { dailyReadings } from '../../../packages/chinese/src/final-review/dailyReadings'
import { writingScope } from '../../../packages/chinese/src/final-review/dailyScope'
import {
  checkSyllable, letterPool, markSyllable, parseSyllable,
} from '../../../packages/chinese/src/final-review/pinyinSpelling'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'

describe('二上分项自测拼音拼写', () => {
  it('按实际拼出的音节标调，保留空位、ü 和轻声', () => {
    expect(markSyllable('dou', 3)).toBe('dǒu')
    expect(markSyllable('duo', 3)).toBe('duǒ')
    expect(markSyllable('d u', 3)).toBe('d ǔ')
    expect(markSyllable('liu', 2)).toBe('liú')
    expect(markSyllable('gui', 1)).toBe('guī')
    expect(markSyllable('chuang', 2)).toBe('chuáng')
    expect(parseSyllable('lǜ'.normalize('NFD'))).toEqual({ letters: 'lü', tone: 4 })
    expect(parseSyllable('xie')).toEqual({ letters: 'xie', tone: 5 })
    for (const bad of ['', 'xiè xie', 'dǒú', 'doǔ']) expect(parseSyllable(bad)).toBeNull()
  })

  it('区分字母和声调错误，没选声调不能当成轻声', () => {
    const dou = { letters: 'dou', tone: 3 }
    expect(checkSyllable(dou, 'dou', 3)).toEqual({ lettersOK: true, toneOK: true })
    expect(checkSyllable(dou, 'dou', 4)).toEqual({ lettersOK: true, toneOK: false })
    expect(checkSyllable(dou, 'duo', 3)).toEqual({ lettersOK: false, toneOK: true })
    expect(checkSyllable(dou, 'tao', 2)).toEqual({ lettersOK: false, toneOK: false })
    expect(checkSyllable({ letters: 'dan', tone: 5 }, 'dan', 0).toneOK).toBe(false)
  })

  it('482 个课内字音和 12 个只认读词的每个音节都能用盘中字母拼出', () => {
    const chars = LESSON_CHARS.flatMap(group => group.recognizePinyin)
    const words = Object.entries(dailyReadings).filter(([word]) =>
      writingScope(word).letters.every(letter => !letter.required))
    expect(chars).toHaveLength(482)
    expect(words).toHaveLength(12)
    const sounds = words.flatMap(([, reading]) => reading.split(' '))
    for (const [seed, raw] of [...chars, ...sounds].entries()) {
      const syllable = parseSyllable(raw)
      expect(syllable, raw).not.toBeNull()
      const { letters, tone } = syllable!
      expect(markSyllable(letters, tone), raw).toBe(raw)
      const keys = [...letterPool(letters, seed)]
      expect(keys, raw).toHaveLength(letters.length <= 3 ? 6 : letters.length + 4)
      for (const letter of letters) {
        const at = keys.indexOf(letter)
        expect(at, raw).toBeGreaterThanOrEqual(0)
        keys.splice(at, 1)
      }
    }
  })

  it('同一轮续练保留盘面，重复字母可分别取用，避免直接排出答案', () => {
    for (const letters of ['nin', 'nong']) {
      const keys = letterPool(letters, 17)
      expect(keys).toEqual(letterPool(letters, 17))
      expect(keys.join('')).not.toContain(letters)
      expect(keys.filter(key => key === 'n')).toHaveLength(2)
    }
  })
})
