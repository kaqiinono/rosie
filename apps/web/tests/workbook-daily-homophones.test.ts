import { describe, expect, it } from 'vitest'
import { books } from '@rosie/workbook'
import { dailyWordScope } from '@rosie/chinese/daily-word-scope'
import { buildSheet } from '../src/components/workbook/material'
import { assess, cells } from '../src/components/workbook-preview/practice'

const daily = books.find(book => book.id === 'g2a-cn')!.pages.flatMap(page => {
  const sheet = buildSheet(page, page.image)
  return sheet.questions.flatMap((question, index) => question.daily ? [{ question, index, sheet }] : [])
})

function locate(word: string) {
  const { question, index, sheet } = daily.find(row => row.question.daily!.word === word)!
  const grade = (answer: string) => assess(sheet, index, Object.fromEntries(
    cells(question, index).map((c, i) => [c.key, { text: answer[i] ?? '', strokes: [] }]),
  ))
  return { question, grade }
}

describe('每日练的同音词和原卷字位', () => {
  it('先看原卷词，给出“粒”后不能把“鼓粒”算对', () => {
    const { question, grade } = locate('谷粒')
    expect(question.daily?.given).toEqual(['', '粒'])
    expect(question.reference).toBe('谷粒')
    expect(grade('谷')).toBe('答对了')
    expect(grade('鼓')).toBe('再想想')
    expect(grade('鼓励')).toBe('再想想')
  })

  it('第一格给“带”，第二格仍须写“我”，旧选写笔迹不参与判分', () => {
    const { question, grade } = locate('带我')
    expect(question.daily?.given).toEqual(['带', ''])
    expect(question.reference).toBe('带我')
    expect(grade('待')).toBe('未做')
    expect(grade('待我')).toBe('答对了')
    expect(grade('带找')).toBe('再想想')
  })

  it('保留与已给字相符的多解和无提示原题的合理同音词', () => {
    const { question, grade } = locate('智力')
    expect(question.reference).toBe('智力 / 智利')
    expect(grade('智利')).toBe('答对了')
    expect(grade('智理')).toBe('再想想')
    const young = locate('年轻')
    expect(young.question.daily?.given).toEqual(['', ''])
    expect(young.grade('年青')).toBe('答对了')
  })

  it('含给出字的词，所有参考答案都保留同一个位置的同一个字', () => {
    for (const { question } of daily) {
      const { word, given } = question.daily!
      expect(given, word).toEqual(Array.from(word, char => dailyWordScope(char, 0).outside))
      for (const variant of question.reference.split(' / ')) {
        expect(Array.from(variant)).toHaveLength(given.length)
        given.forEach((char, i) => { if (char) expect(Array.from(variant)[i], word).toBe(char) })
      }
    }
  })
})
