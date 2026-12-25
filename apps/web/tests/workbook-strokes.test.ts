import { act, renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { pageByKey } from '@rosie/workbook'
import { buildSheet } from '@/components/workbook/material'
import { assess, cells, fresh, nextStrokeQuestion } from '@/components/workbook-preview/practice'
import { usePractice } from '@/components/workbook-preview/usePractice'

const page = pageByKey.get('g2a-cn-strokes-1')!
const sheet = buildSheet(page, page.image)

it('按原卷固定字和笔序，四个不同选项中只有一个正确答案', () => {
  expect(sheet.questions.map(q => q.stroke!.char + q.stroke!.number).join(' ')).toBe(
    '孩6 连3 轻3 转7 世4 农5 事5 丑2 哥5 秋6 数7 张3 巨2 区2 能8 阵5 第9 奇6 常3 每4 灭3 极5 跳8 蛇10',
  )
  const state = fresh()
  sheet.questions.forEach((q, i) => {
    const [cell] = cells(q, i)
    const options = cell.field.options!
    expect(new Set(options).size).toBe(4)
    expect(options.filter(text => assess(sheet, i, {
      [cell.key]: { text, strokes: [] },
    }) === '答对了')).toEqual([q.reference])
    state.answers[cell.key] = { text: q.reference, strokes: [] }
  })
  expect(nextStrokeQuestion(sheet, state)).toBe(-1)
  state.index = 12
  delete state.answers['2-0-0']
  delete state.answers['16-0-0']
  expect(nextStrokeQuestion(sheet, state)).toBe(16)
  state.index = 23
  expect(nextStrokeQuestion(sheet, state)).toBe(2)
})

it('点选即判分，保存选项顺序，重练清除该题记录', () => {
  const { result, unmount } = renderHook(() => usePractice(0, 'child', [sheet]))
  const [cell] = cells(sheet.questions[0], 0)
  const options = [...cell.field.options!].reverse()
  act(() => result.current.type(cell, '撇', options))
  expect(result.current.practice.checked[0]).toBe(true)
  expect(result.current.practice.answers[cell.key]?.strokeOptions).toEqual(options)
  expect(assess(sheet, 0, result.current.practice.answers)).toBe('再想想')
  act(() => result.current.retryQuestion())
  expect(result.current.practice.checked[0]).toBe(false)
  expect(result.current.practice.answers[cell.key]).toBeUndefined()
  unmount()
})
