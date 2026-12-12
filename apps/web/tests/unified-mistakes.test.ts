import { renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { filterMistakes, useUnifiedMistakes } from '../src/hooks/useUnifiedMistakes'

vi.mock('@rosie/core', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }))
vi.mock('@rosie/math-kit/hooks/useMathWrong', () => ({ useMathWrong: () => ({ rows: [] }) }))
vi.mock('@rosie/math/utils/math-problem-lookup', () => ({ lookupMathProblem: vi.fn() }))
vi.mock('@rosie/calc', () => ({ useCalcMistakes: () => ({ mistakes: [] }) }))
vi.mock('@rosie/english', () => ({
  useEnglishWrong: () => ({ rows: [] }), useWordData: () => ({ vocab: [] }),
}))
vi.mock('@rosie/chinese', () => ({
  CHINESE_BOOKS: [{ slug: 'g2a', label: '二上' }],
  chineseRoute: (book: string, path: string) => `/chinese/${book}/${path}`,
  parseMasteryKey: (key: string) => ({ charKey: key.slice(0, key.lastIndexOf('::')) }),
  useChineseCharData: () => ({
    lessonChars: [{ char: '桥', charKey: 'g2a::桥', track: 'write', lessonKey: 'g2a::u2-l1' }],
  }),
  useChineseWrong: () => ({
    rows: [
      { itemKey: 'g2a::桥::write', itemType: 'char', wrongKind: 'stroke', addedAt: '2026-12-12', resolved: false },
      { itemKey: 'g2a::桥::recognize', itemType: 'char', wrongKind: 'pinyin', addedAt: '2026-12-11', resolved: true },
    ],
  }),
}))

it('语文认写分开计数，按学科和状态过滤并跳至本册单字练习', () => {
  const { result } = renderHook(() => useUnifiedMistakes())
  const { items, counts } = result.current
  expect(counts).toMatchObject({ total: 2, unresolved: 1, resolved: 1, chinese: 2 })
  expect(filterMistakes(items, 'resolved', 'chinese')).toHaveLength(1)
  expect(filterMistakes(items, 'all', 'math')).toHaveLength(0)
  const [row] = filterMistakes(items, 'unresolved', 'chinese')
  expect(row.title).toBe('桥')
  const url = new URL(row.href, 'https://example.org')
  expect(url.pathname).toBe('/chinese/g2a/chars/practice')
  expect(Object.fromEntries(url.searchParams)).toEqual({ lessons: 'g2a::u2-l1', track: 'write', chars: '桥' })
})
