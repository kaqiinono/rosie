import { describe, expect, it } from 'vitest'
import { buildSpecialBank } from '../../../packages/chinese/src/special/bank'
import {
  canPracticeSpecialScope, defaultSpecialScope, readSpecialScope, specialPracticeHref, type SpecialScope,
} from '../../../packages/chinese/src/special/selection'
import { specialKindsForBook } from '../../../packages/chinese/src/special/types'
import { LESSON_CHARS as G1B_LESSONS } from '../../../packages/chinese/src/utils/g1b/lesson-chars'
import { LESSON_CHARS as G2B_LESSONS } from '../../../packages/chinese/src/utils/g2b/lesson-chars'

describe('语文专项练习范围', () => {
  it('新练习和旧链接默认跳过已练，单选会写词不会附带拓展词', () => {
    const initial = defaultSpecialScope('g2a')
    expect(initial.skipPracticed).toBe(true)
    expect(initial.kinds).not.toContain('extension')
    const scope = readSpecialScope('g2a', { units: '1', kinds: 'word', lessonKeys: 'u1-l2' })
    expect(scope).toMatchObject({ units: [1], kinds: ['word'], lessonKeys: ['u1-l2'], skipPracticed: true })
    expect(specialPracticeHref(scope)).not.toContain('skipPracticed=0')
  })

  it('二上可单练拓展词，关闭跳过已练后，直达链接完整还原选择', () => {
    const scope: SpecialScope = {
      book: 'g2a', units: [1, 2], kinds: ['extension'], lessonKeys: ['u1-l2', 'u2-l1'], order: 'kind', skipPracticed: false,
    }
    expect(canPracticeSpecialScope(scope)).toBe(true)
    const href = specialPracticeHref(scope, { start: true })
    const params = new URL(href, 'https://example.org').searchParams
    expect(params.get('start')).toBe('1')
    expect(params.get('skipPracticed')).toBe('0')
    expect(readSpecialScope('g2a', Object.fromEntries(params))).toEqual(scope)
  })

  it('一下、二下仍使用原词库，范围和题库均排除拓展题型', () => {
    for (const book of ['g1b', 'g2b'] as const) {
      expect(specialKindsForBook(book)).not.toContain('extension')
      expect(canPracticeSpecialScope({ ...defaultSpecialScope(book), kinds: ['extension'] })).toBe(false)
      expect(readSpecialScope(book, { units: '1', kinds: 'word,extension' }).kinds).toEqual(['word'])
      const catalog = { lessonGroups: book === 'g1b' ? G1B_LESSONS : G2B_LESSONS, chars: [] }
      expect(buildSpecialBank(book, [1], ['extension'], catalog)).toEqual([])
      expect(buildSpecialBank(book, [1], ['word'], catalog).length).toBeGreaterThan(0)
    }
  })
})
