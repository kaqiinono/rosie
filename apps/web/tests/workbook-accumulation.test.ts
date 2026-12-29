import { describe, expect, it } from 'vitest'
import { accumulationId, books, pageByKey } from '@rosie/workbook'
import { questionsFor } from '@rosie/workbook/accumulation'
import { cellKey, mark, ready, result, retry, slots, start } from '@/components/workbook/accumulation/attempt'
import { byUnit, studyItems } from '@/components/workbook/accumulation/report'

const pages = books.find(b => b.id === accumulationId)!.pages
const units = [1, 2, 3, 4, 5, 6, 7, 8]

describe('二上日积月累专项', () => {
  it('按正式路由覆盖 32 组，全部题目都可独立完成和判分', () => {
    const counts = { original: 0, variant: 0, use: 0, compare: 0, exam: 0 }
    expect(pages).toHaveLength(32)
    for (const page of pages) {
      expect(pageByKey.get(page.key)).toBe(page)
      const section = page.accumulation!
      const questions = questionsFor(section)
      counts[section.kind] += questions.length
      if (section.kind === 'exam' || section.kind === 'compare') {
        expect(questions).toHaveLength(section.kind === 'exam' ? 12 : 8)
        expect([...new Set(questions.map(q => q.unit))].sort()).toEqual(units)
      } else {
        expect(questions.every(q => q.unit === section.number)).toBe(true)
        if (section.kind !== 'original') expect(questions).toHaveLength(10)
      }
      const p = start(questions, section.kind)
      expect(new Set(p.accumulation.order)).toEqual(new Set(questions.keys()))
      questions.forEach((q, i) => {
        expect(q.explanation.trim()).not.toBe('')
        expect(ready(result(q, i, p))).toBe(false)
        if (q.kind === 'fill') {
          expect(slots(q).some(c => c.required), q.prompt).toBe(true)
          slots(q).forEach((c, n) => {
            if (c.required) p.answers[cellKey(i, n)] = { strokes: [], text: c.char }
          })
        } else {
          expect(q.options[q.correct], q.prompt).toBeTruthy()
          expect(new Set(q.options).size, q.prompt).toBe(q.options.length)
          const ids = [...q.options.keys()]
          const order = p.accumulation.options[i]
          expect(new Set(order)).toEqual(new Set(ids))
          if (q.kind === 'line' || section.kind === 'original') expect(order).toEqual(ids)
          p.answers[cellKey(i)] = { strokes: [], text: String(q.correct) }
        }
        expect(result(q, i, p), q.prompt).toBe('答对了')
      })
      expect(p.accumulation.scores).toEqual({})
      expect(Object.keys(mark(p, questions, p.accumulation.order).accumulation.cloudAnswers)).toHaveLength(questions.length)
    }
    expect(counts).toEqual({ original: 28, variant: 80, use: 80, compare: 24, exam: 60 })
  })

  it('订正后首答不变，按上海日期推荐第 1、3、7 天的新题', () => {
    const page = pages.find(p => p.accumulation?.kind === 'original' && p.accumulation.number === 1)!
    const questions = questionsFor(page.accumulation!)
    const p = start(questions, 'original')
    p.index = 1
    p.answers[cellKey(1)] = { strokes: [], text: '0' }
    const missed = mark(p, questions, [1])
    expect(missed.accumulation.cloudAnswers).toEqual({})
    const again = retry(missed, questions[1], 'original')
    expect(again.answers[cellKey(1)]).toBeUndefined()
    again.answers[cellKey(1)] = { strokes: [], text: '2' }
    const { scores, cloudAnswers } = mark(again, questions, [1]).accumulation
    expect(scores[1].first).toBe(false)
    expect(cloudAnswers[1]).toBe('choice')
    const items = studyItems(pages, [])
    const source = items.find(item => item.page === page && item.index === 1)!
    for (const interval of [1, 3, 7]) {
      source.score = { ...scores[1], wrongDay: scores[1].lastDay - interval }
      const [unit] = byUnit(items)
      expect(unit.due).toBe(interval)
      expect(unit.suggestion?.q.unit).toBe(1)
      expect(unit.suggestion?.score).toBeUndefined()
      unit.suggestion!.score = { first: true, lastDay: scores[1].lastDay }
      expect(byUnit(items)[0].due).toBe(0)
      unit.suggestion!.score = undefined
    }
  })
})
