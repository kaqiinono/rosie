import { describe, expect, it, vi } from 'vitest'
import { bookByPage, books, schedule, shelfHref, type Book } from '@rosie/workbook'
import { buildSheet } from '@/components/workbook/material'
import { cells, fresh, summarize } from '@/components/workbook-preview/practice'

vi.mock('../../../packages/workbook/src/catalog.json', async (importOriginal) => {
  const { default: catalog } = await importOriginal<{ default: Book[] }>()
  const mixed = {
    id: 'mixed', stage: 'g2a', subject: '语文', groupStages: { 复习: 'g1b' },
    pages: ['字音', '复习', '复习', '字形'].map((group, i) => ({ key: 'p' + (i + 1), group })),
  }
  return { default: [...catalog, mixed] }
})

describe('练习册分册与点选题', () => {
  it('已发布页均能打开，纯点选页也必须登记题目', async () => {
    const { default: catalog } = await vi.importActual<{ default: Book[] }>('../../../packages/workbook/src/catalog.json')
    for (const book of catalog) {
      for (const page of book.pages) {
        expect(buildSheet(page, page.image).questions.length, page.key).toBeGreaterThan(0)
      }
    }
  })

  it('跨册专项的同组页面沿用原页键，独立排期和返回目录', () => {
    const review = bookByPage.get('p2')!
    expect(bookByPage.get('p3')).toBe(review)
    expect(shelfHref(review)).toBe('/workbook?book=mixed&stage=g1b')
    expect(schedule(review, '2026-12-22', new Set())).toEqual([
      { page_key: 'p2', planned_on: '2026-12-22' },
      { page_key: 'p3', planned_on: '2026-12-22' },
    ])
    const current = bookByPage.get('p1')!
    expect(current.stage).toBe('g2a')
    expect(schedule(current, '2026-12-22', new Set())).toEqual([
      { page_key: 'p1', planned_on: '2026-12-22' },
      { page_key: 'p4', planned_on: '2026-12-23' },
    ])
  })

  it('按原卷作答可判 73 处，字形第 4 题仅待复核', () => {
    const book = books.find(b => b.id === 'g2a-cn-special')!
    expect(book).toMatchObject({ subject: '语文', stage: 'g2a' })
    expect(book.pages).toHaveLength(4)
    const answers = [
      'shài zhàng zhēn shǒu zhuàng zé zhān sāng zhǐ shòu cuī cuò shòu zāi chě ④ yín yīng líng děng kěn qín lín lěng chéng jǐng shèn chén lín tǐng téng C',
      'bǔ nài chǎn bǎi wēi xián pù fèng nòng huà róng qiàng rào liǎ réng ③ chéng shèng cháng chǎng hào gān fā jié jiào jiāo háo hào dāng dàng ②',
      'B A C A C D D',
      'C C D B',
    ]
    book.pages.forEach((page, p) => {
      const sheet = buildSheet(page, page.image)
      const keys = answers[p].split(' ')
      expect(sheet.questions).toHaveLength(keys.length)
      const state = fresh()
      sheet.questions.forEach((question, i) => {
        const [cell] = cells(question, i)
        expect(cell.field.kind).toBe('choice')
        expect(cell.field.options).toContain(keys[i])
        const [x, y, w, h] = cell.box
        const [left, top, width, height] = question.crop
        expect(x >= left && y >= top && x + w <= left + width && y + h <= top + height).toBe(true)
        state.answers[cell.key] = { text: keys[i], strokes: [] }
        state.checked[i] = true
      })
      const { statuses, total, right } = summarize(sheet, state)
      expect(statuses).toEqual(keys.map((_, i) => p === 2 && i === 6 ? '待复核' : '答对了'))
      expect(total).toBe([32, 31, 6, 4][p])
      expect(right).toBe(total)
    })
  })
})
