import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useChoiceQueue } from '../../../packages/chinese/src/special/useChoiceQueue'
import type { SpecialAttempt, SpecialCell } from '../../../packages/chinese/src/special/types'

function attempt(id: string, answer: string): SpecialAttempt {
  return { id, book: 'g2a', created_at: '2026-12-30', cells: null,
    question: { key: id, answer, kind: 'pinyin', title: '看拼音写字', before: '', after: '', unit: 1 } }
}

function ink(char: string, x: number): SpecialCell {
  return { strokes: [[{ x, y: 100 }]], recognized: null, evidence: { batch: char,
    local: { trace: null, ocr: null, score: 0, ambiguous: true, confirmed: char, candidates: [char] } } }
}

it.each([true, false])('上一题尚未保存时允许继续写，预留题面一致才提交后续笔迹 (%s)', async matches => {
  const first = attempt('a', '宽')
  const second = attempt('b', '条')
  first.upcoming = [{ id: second.id, question: second.question, stamp: 'b' }]
  const reserved = matches ? second : attempt('b', '冬')
  let release!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const sent: [string, SpecialCell[]][] = []
  const save = vi.fn(async (current: SpecialAttempt, prepare: () => Promise<SpecialCell[]>) => {
    const cells = await prepare()
    sent.push([current.id, cells])
    if (current.id === first.id) await blocked
    return {
      attempt: { ...current, cells: cells.map(cell => ({ ...cell, outcome: 'correct' as const })) },
      next: { attempt: current.id === first.id ? reserved : null }, grading: Promise.resolve(undefined),
    }
  })
  const enter = vi.fn()
  const conflict = vi.fn()
  const { result } = renderHook(() => useChoiceQueue({
    save, reserve: vi.fn(), clearReservation: vi.fn(), reservedAfter: vi.fn(),
  }, vi.fn(), enter, conflict, vi.fn()))
  const a = ink('宽', 1)
  const b = ink('条', 2)
  act(() => {
    const cells = result.current.write(first, [a])
    expect(cells?.[0].outcome).toBe('correct')
    expect(result.current.advance({ ...first, cells: cells! })).toBe('shown')
  })
  expect(enter).toHaveBeenCalledWith(expect.objectContaining({ id: 'b', cells: null }))
  act(() => { result.current.write(enter.mock.calls[0][0], [b]) })
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => { release() })
  await waitFor(() => expect(result.current.saving).toBe(false))
  expect(sent).toEqual(matches ? [['a', [a]], ['b', [b]]] : [['a', [a]]])
  expect(conflict).toHaveBeenCalledTimes(matches ? 0 : 1)
})
