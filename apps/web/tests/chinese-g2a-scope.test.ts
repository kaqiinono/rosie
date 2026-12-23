import { afterEach, describe, expect, it, vi } from 'vitest'
import { dailyWordScope } from '../../../packages/chinese/src/final-review/dailyScope'
import { buildSpecialBank, type SpecialQuestion } from '../../../packages/chinese/src/special/bank'
import { currentWritingScope, isOptionalWriting, practiceOutcome } from '../../../packages/chinese/src/special/types'
import { emptyWriting, parseWritingDraft } from '../../../packages/chinese/src/special/writingDraft'
import { writingSession } from '../../../packages/chinese/src/special/writingSession'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'

vi.mock('../../../packages/chinese/src/special/client', () => ({ syncWritingDraft: vi.fn() }))

const bank = buildSpecialBank('g2a', [1, 2, 3, 4, 5, 6, 7, 8], ['poem', 'accumulation', 'word', 'extension'], {
  lessonGroups: LESSON_CHARS, chars: [],
})
const target = { id: 'scope', owner: 'child' }
const ink = [[{ x: 100, y: 25 }, { x: 250, y: 300 }]]
const old: SpecialQuestion = {
  key: 'g2a:blank:mei-hua:0:5', kind: 'poem', unit: 1, title: '梅花', before: '', after: '，凌寒独自开。',
  answer: '墙角数枝梅', unlearned: [0, 2, 3, 4],
}

afterEach(() => localStorage.clear())

describe('二上专项按期末累计写字表逐格判断', () => {
  it.each<[string, number[]]>([
    ['墙角数枝梅', [0, 4]], ['凌寒独自开', [0, 1]], ['为有暗香来', [2]], ['更上一层楼', [0]],
    ['三九四九冰上走', []], ['人无志不立', []], ['风吹草低见牛羊', []],
    ['天苍苍野茫茫', [1, 2, 4, 5]], ['雾锁山头山锁雾', [0, 1, 5, 6]],
  ])('%s 中后续单元要求写的字仍是必写，标点不占格', (answer, indices) => {
    const question = bank.find(q => q.answer === answer)!
    expect(question).toBeDefined()
    expect(question.unlearned ?? []).toEqual(indices)
    expect(emptyWriting(question).cells.flatMap((c, i) => c.skipped ? [i] : [])).toEqual(indices)
  })

  it('本册四种多格题与累计写字表逐格一致，独立评分只涉及必写字', () => {
    expect(new Set(bank.map(q => q.kind))).toEqual(new Set(['word', 'extension', 'poem', 'accumulation']))
    for (const q of bank) {
      const cells = emptyWriting(q).cells
      const expected = Array.from(q.answer).flatMap((c, i) => dailyWordScope(c, 0).outside ? [i] : [])
      expect(q.unlearned ?? [], q.key).toEqual(expected)
      expect(cells.flatMap((c, i) => c.skipped ? [i] : []), q.key).toEqual(expected)
      expect(cells.map((c, i) => practiceOutcome(q, i, c.writingAids)), q.key)
        .toEqual(cells.map((_, i) => expected.includes(i) ? 'assisted' : undefined))
    }
  })

  it.each<[string, number[]]>([['海湾', [1]], ['肚皮', []], ['无边无际', [3]], ['谢谢', [0, 1]]])(
    '旧词语题 %s 漏标、误标或含重复字都按原位置修复', (answer, expected) => {
      const q: SpecialQuestion = { ...old, key: 'g2a:word:' + answer, kind: 'extension', answer, unlearned: [0] }
      expect(currentWritingScope(q).unlearned ?? []).toEqual(expected)
      expect(Array.from(answer).flatMap((_, i) => isOptionalWriting(q, i) ? [i] : [])).toEqual(expected)
      expect(q.unlearned).toEqual([0])
      for (const i of expected) expect(practiceOutcome(q, i)).toBe('practice')
    },
  )

  it.each(['本机', '云端'])('恢复%s旧稿时取消已学字的误跳，保留跟写和辅助记录', source => {
    const draft = { ...emptyWriting(old), version: crypto.randomUUID() }
    draft.cells[1].strokes = ink
    draft.cells[2] = { skipped: true, strokes: [], recognized: null, writingAids: ['outline'] }
    draft.cells[3] = { strokes: ink, recognized: null, writingAids: ['outline', 'trace'] }
    draft.lessons[3] = { strokes: ink, mistakes: 1, complete: true }
    draft.cells[4].skipped = false
    const corrected = currentWritingScope(old)
    if (source === '本机') writingSession(old, target).update(draft)
    const next = writingSession(corrected, source === '本机' ? target : { ...target, draft }).current
    expect(next.cells.flatMap((c, i) => c.skipped ? [i] : [])).toEqual([0])
    expect(next.cells[1].strokes).toEqual(ink)
    expect(next.cells[2].writingAids).toEqual(['outline'])
    expect(isOptionalWriting(old, 2)).toBe(false)
    expect(practiceOutcome(old, 2, next.cells[2].writingAids)).toBe('assisted')
    expect(practiceOutcome(corrected, 2, next.cells[2].writingAids)).toBe('assisted')
    expect(next.cells[3]).toEqual(draft.cells[3])
    expect(next.lessons[3]).toEqual(draft.lessons[3])
    expect(parseWritingDraft(old, { ...next, version: draft.version })?.cells).toEqual(next.cells)
    expect(parseWritingDraft(old, draft)).toBeNull()
    expect(old.unlearned).toEqual([0, 2, 3, 4])
  })

  it('漏标选写的旧稿补给范字，已有笔迹完整保留，已填字不会变成空格', () => {
    const q: SpecialQuestion = { ...old, key: 'g2a:word:谢谢', kind: 'word', answer: '谢谢', unlearned: undefined }
    const draft = { ...emptyWriting(q), version: crypto.randomUUID(),
      cells: [{ strokes: ink, recognized: null }, { strokes: [], recognized: null }] }
    const { cells } = writingSession(q, { ...target, draft }).current
    expect(cells[0]).toMatchObject({ strokes: ink, writingAids: [] })
    expect(cells[0].skipped).toBeFalsy()
    expect(cells[1]).toMatchObject({ skipped: true, writingAids: ['outline'] })
    expect(writingSession(q, { ...target, draft }, false).current.cells[1].skipped).toBeFalsy()
  })

  it.each(['g1b', 'g2b'])('%s 继续沿用单元判断和手动跳过', book => {
    const q = { ...old, key: book + ':blank:line' }
    expect(currentWritingScope(q)).toBe(q)
    expect(isOptionalWriting(q, 2)).toBe(true)
    expect(emptyWriting(q).cells.every(cell => !cell.skipped)).toBe(true)
    expect(isOptionalWriting({ ...q, kind: 'word' }, 2)).toBe(false)
  })
})
