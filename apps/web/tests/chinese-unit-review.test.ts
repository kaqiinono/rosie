import { describe, expect, it } from 'vitest'
import { getBookPinyinWriteWords, isTextHeld, passageReviewHolds } from '../../../packages/chinese/src/utils/chinese-book-content'
import { PINYIN_WRITE_WORDS } from '../../../packages/chinese/src/utils/g2a/pinyin-write-words'
import {
  canArchive, canBatchApprove, reviewCounts, reviewList, reviewStage, reviewStatus, unitReview,
} from '../../../packages/chinese/src/utils/unit-review'
import type { BookReviewRow, ReviewRecord, SummaryRow } from '../../../packages/chinese/src/utils/unit-summary-types'

const approved: ReviewRecord = {
  decision: 'approved', version: 'v1', reviewedAt: '2026-12-12', note: '', changed: false,
}
const word: SummaryRow = {
  key: 'text:u1-l3:长大', label: '长大', section: '清单补充词', alsoIn: ['清单听写', '组词'],
  hash: 'word', sources: ['背记清单 第2页'], candidate: true,
  check: { kind: 'reading', detail: '清单没有注音' },
}

describe('整册审核', () => {
  it('按单元和审核键去重，批量通过只包含当前筛选和搜索命中的条目', () => {
    const first: BookReviewRow = { ...word, unit: 1 }
    const second: BookReviewRow = { ...word, unit: 2, sources: ['背记清单 第5页'] }
    const rows = [first, second, { ...first, key: 'other', label: '其他', alsoIn: [] },
      { ...first, key: 'done', review: approved }]
    expect(reviewList(rows, '待审核', ' 长大 ', '').rows).toEqual([first, second])
    expect(reviewList(rows, '待审核', '第2页', '组词').rows.filter(canBatchApprove)).toEqual([first])
    expect(reviewList(rows, '待审核', '第5页', '').rows).toEqual([second])
  })

  it('自动一致仍待审核，变更后只允许原先通过的条目重新批量通过', () => {
    const matched: SummaryRow = { ...word, check: { kind: 'matched', detail: '一致' } }
    const changed = { ...approved, changed: true }
    const rows: SummaryRow[] = [
      matched, { ...word, review: changed }, { ...word, review: { ...changed, decision: 'revise' } },
      { ...word, review: { ...changed, decision: 'archived' } }, { ...word, review: approved },
      { ...word, review: { ...approved, decision: 'revise' } },
    ]
    expect(reviewCounts(rows)).toMatchObject({ 待审核: 4, 家长已核对: 1, 需修订: 1, 已归档: 0, 待处理: 4 })
    expect(rows.filter(canBatchApprove)).toEqual([matched, rows[1]])
  })

  it('阻断的听写词只能归档或修订，普通条目和已归档词不能重复归档', () => {
    const blocked: SummaryRow = { ...word, blocked: '词音冲突', canArchive: true }
    const archived: SummaryRow = { ...blocked, review: { ...approved, decision: 'archived' } }
    expect(canBatchApprove(blocked)).toBe(false)
    expect(canArchive(blocked)).toBe(true)
    expect(canArchive({ ...blocked, canArchive: false })).toBe(false)
    expect([archived, { ...blocked, archived: true as const }].map(reviewStage)).toEqual(['已归档', '已归档'])
    expect(canArchive(archived)).toBe(false)
    expect(canBatchApprove(archived)).toBe(false)
    expect(reviewCounts([blocked, archived])).toMatchObject({ 待审核: 1, 已归档: 1, 待处理: 1 })
  })
})

describe('审核疑点与原始栏目', () => {
  it('自动核对、清单留档和收录差异不产生待办，也不计入家长签认', () => {
    const rows: SummaryRow[] = [
      { key: 'text:u5-l12:面对面', label: '面对面', section: '会写词', hash: 'a', sources: [],
        check: { kind: 'matched', detail: '整词读音一致' }, difference: '老师词表未列' },
      { key: 'sheet:1:会写字:1', label: '办', section: '教材版次补充', hash: 'b', sources: [],
        candidate: true, difference: '仅供对照清单' },
      { key: 'pdf:1:多音字:1', label: '教 jiāo（教书）', section: '多音字', hash: 'c', sources: [] },
    ]
    expect(unitReview(rows, '待处理', '')).toEqual({ pending: 0, sections: [] })
    expect(unitReview(rows, '家长已核对', '').sections).toEqual([])
    expect(unitReview(rows, '来源差异', '').sections).toHaveLength(2)
    expect(unitReview(rows, '全部内容', '教书').sections[0].rows).toEqual([rows[2]])
  })

  it('同课同词在待处理中仅出现一次，搜索只过滤列表', () => {
    const conflict: SummaryRow = { key: 'lesson:u1-l2', label: '我是什么', section: '课次核对',
      sources: [], hash: 'title', check: { kind: 'source', detail: '课名不同' } }
    const report = unitReview([word, conflict], '待处理', '第2页')
    expect(report.pending).toBe(2)
    expect(report.sections).toEqual([{ name: '读音待核', count: 1, rows: [word] }])
    expect(unitReview([word], '全部内容', '').sections).toHaveLength(3)
    expect(unitReview([{ ...word, review: approved }], '待处理', '').pending).toBe(0)
  })

  it('修订、内容变更和来源阻断优先于自动校验', () => {
    const row: SummaryRow = { ...word, candidate: false, check: { kind: 'matched', detail: '一致' } }
    expect(reviewStatus(row)).toBe('自动核对一致')
    expect(reviewStatus({ ...row, review: { ...approved, decision: 'revise' } })).toBe('需修订')
    expect(reviewStatus({ ...row, review: { ...approved, changed: true } })).toBe('内容变更')
    expect(reviewStatus({ ...row, blocked: '课内音冲突', review: approved })).toBe('需修订')
  })

  it('已移出听写的原意见只供查阅，长大仍按家长签认展示', () => {
    const history: SummaryRow = {
      key: 'text:u1-l1:身子', label: '身子', section: '听写留档', alsoIn: ['清单听写'],
      hash: 'old', sources: [], archived: true, review: { ...approved, decision: 'revise', note: '保留课文' },
    }
    const rows = [history, { ...word, review: approved }]
    expect(unitReview(rows, '待处理', '').pending).toBe(0)
    expect(unitReview(rows, '全部内容', '保留课文').sections.find(s => s.name === '听写留档')?.rows).toEqual([history])
    expect(unitReview(rows, '家长已核对', '身子').sections).toEqual([])
    expect(reviewStatus(rows[1])).toBe('家长已核对')
  })

  it('仅在指定课文朗读时放行身子，其他暂停键仍生效', () => {
    const holds = ['text:u1-l1:身子', 'text:u1-l1:小肚', 'text:u1-l1:尾巴', 'text:u1-l2:身子']
    const passage = passageReviewHolds('g2a', 'g2a::u1-l1', holds)
    expect(isTextHeld(passage, 'u1-l1', '黑灰色的身子')).toBe(false)
    expect(isTextHeld(passage, 'u1-l1', '长长的尾巴')).toBe(true)
    expect(isTextHeld(passage, 'u1-l1', '小肚')).toBe(true)
    expect(isTextHeld(holds, 'u1-l1', '身子')).toBe(true)
    expect(passageReviewHolds('g2b', 'u1-l1', holds)).toEqual(holds)
    expect(passageReviewHolds('g2a', 'u1-l2', holds)).toEqual(holds)
    expect(PINYIN_WRITE_WORDS.some(w => w.word === '小肚')).toBe(false)
    const words = getBookPinyinWriteWords('g2a')
    expect(words.some(w => w.unit === 1 && ['小肚', '身子', '身体'].includes(w.word))).toBe(false)
    expect(words.filter(w => w.word === '身体').map(w => w.lessonKey)).toEqual(['u2-l4'])
    expect(words.filter(w => ['肚子', '肚皮'].includes(w.word)).map(w => w.word).sort()).toEqual(['肚子', '肚皮'])
  })
})
