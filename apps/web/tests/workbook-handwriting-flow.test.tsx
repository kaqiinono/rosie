import { act, cleanup, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pages } from '@rosie/workbook'
import { SaveIndicator, waitForWorkbookSave } from '@/components/workbook/SaveIndicator'
import { usePractice } from '@/components/workbook-preview/usePractice'
import { assess, cells, fresh, visibleText, type Entry } from '@/components/workbook-preview/practice'
import type { Sheet } from '@/components/workbook-preview/sheets'

const { read, rpc } = vi.hoisted(() => ({ read: vi.fn(), rpc: vi.fn() }))
vi.mock('@rosie/chinese', () => {
  const countOf = (char: string) => char === '非' ? 8 : char === '常' ? 11 : 4
  return {
    matchesInkStrokeCount: async (char: string, count: number) => count === countOf(char),
    inspectOrderedInk: async (char: string, strokes: readonly unknown[]) =>
      strokes.length === countOf(char) ? { result: 'match' } :
        { result: 'uncertain', reason: 'count', expectedCount: countOf(char) },
  }
})
vi.mock('@/components/workbook-preview/recognition', () => ({
  recognizeField: async (_: unknown, kind: string, entries: (Entry | undefined)[]) =>
    entries.map(a => {
      if (!a?.reading || kind !== 'hanzi') return a
      const text = read(a.strokes.length)
      return { ...a, text, local: text, reading: false }
    }),
}))
vi.mock('@rosie/core', () => ({
  refreshSessionStore: vi.fn().mockResolvedValue(undefined),
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'child' } } } }) }, rpc },
}))

const sheet: Sheet = {
  name: '词语', tab: '', width: 80, image: { src: '' },
  questions: ['非常','天空'].map(reference => ({
    title: '听写', reference, crop: [0,0,80,40],
    fields: [{kind:'hanzi',box:[0,0,80,40],count:2}], match: ([value]) => value === reference,
  })),
}
const [first,second] = cells(sheet.questions[0],0)
const ink = (n: number) => Array.from({ length: n }, () => [{ x: 10, y: 20 }, { x: 30, y: 40 }])
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

beforeEach(() => {
  vi.useFakeTimers()
  read.mockImplementation((n: number) => n === 11 ? '常' : n === 4 ? '丰' : '非')
  rpc.mockResolvedValue({ data: 1, error: null })
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks() })

it('笔画不够时隐藏猜字，匹配后展示半秒，写错只重写当前格，整词正确才换题', async () => {
  const scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  const { result } = renderHook(() => usePractice(0,'child',[sheet]))
  act(() => result.current.write(first,ink(6)))
  await tick(1300)
  expect(visibleText(result.current.practice.answers[first.key],true)).toBe('')
  expect(result.current.practice.active).toBe(0)
  act(() => result.current.write(first,ink(8)))
  await tick(750)
  expect(visibleText(result.current.practice.answers[first.key],true)).toBe('非')
  expect(result.current.practice.checked[0]).toBe(false)
  await tick(499)
  expect(result.current.practice.active).toBe(0)
  await tick(1)
  expect(result.current.practice.active).toBe(1)
  act(() => result.current.write(second,ink(4)))
  await tick(1300)
  expect(visibleText(result.current.practice.answers[second.key],true)).toBe('丰')
  expect(assess(sheet,0,result.current.practice.answers)).toBe('再想想')
  expect(result.current.practice).toMatchObject({index:0,active:1,checked:{0:true}})
  act(() => result.current.write(second,[]))
  expect(result.current.practice.answers[second.key]).toBeUndefined()
  expect(result.current.practice.answers[first.key]?.text).toBe('非')
  expect(result.current.practice.checked[0]).toBe(false)
  act(() => result.current.write(second,ink(11)))
  await tick(750)
  expect(assess(sheet,0,result.current.practice.answers)).toBe('答对了')
  expect(result.current.practice).toMatchObject({index:0,active:1,checked:{0:true}})
  await tick(500)
  expect(result.current.practice).toMatchObject({index:1,active:0,checked:{0:true}})
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({top:0})
})

it('手动切题后不受上一次识别延迟跳转影响', async () => {
  const { result } = renderHook(() => usePractice(0,'child',[sheet]))
  act(() => result.current.write(first,ink(8)))
  await tick(750)
  act(() => result.current.select(1))
  await tick(500)
  expect(result.current.practice).toMatchObject({index:1,active:0})
})

it('落笔、停笔和换格不上传，切题、批改和离开分别提交最新草稿', async () => {
  const initial = fresh()
  const target = {owner:'child',page:pages[0],revision:0,initial,wrong:[]}
  const view = (practice: typeof initial) => <SaveIndicator target={target} sheet={sheet} practice={practice} statuses={['未写完','未做']}/>
  const { rerender,unmount } = render(view(initial))
  const draft = { ...initial, answers: { [first.key]: {strokes:ink(8),text:'非'} } }
  rerender(view(draft))
  await tick(2000)
  rerender(view({...draft,active:1}))
  await tick(2000)
  expect(rpc).not.toHaveBeenCalled()
  const next = {...draft,index:1}
  rerender(view(next))
  await act(async () => { await waitForWorkbookSave('child') })
  expect(rpc).toHaveBeenCalledTimes(1)
  const submitted = {...next,checked:{1:true}}
  rerender(view(submitted))
  await act(async () => { await waitForWorkbookSave('child') })
  expect(rpc).toHaveBeenCalledTimes(2)
  rerender(view({...submitted,answers:{},checked:{1:false}}))
  unmount()
  await waitForWorkbookSave('child')
  expect(rpc).toHaveBeenCalledTimes(3)
  expect(rpc.mock.calls[2][1].p_attempt.answers).toEqual({})
})

it('已交页再次批改后能结束等待同步，纯浏览不重写成绩', async () => {
  const initial = {...fresh(),checked:{0:true,1:true}}
  const target = {owner:'child',page:pages[0],revision:1,initial,wrong:[]}
  const onSaved = vi.fn()
  const view = (practice: typeof initial) => <SaveIndicator target={target} sheet={sheet} practice={practice}
    statuses={['答对了','答对了']} onSaved={onSaved}/>
  const { rerender } = render(view(initial))
  rerender(view({...initial,index:1}))
  expect(rpc).not.toHaveBeenCalled()
  const rechecked = {...initial,index:1,answers:{},checked:{...initial.checked},reviews:{}}
  rerender(view(rechecked))
  await act(async () => { await waitForWorkbookSave('child') })
  expect(onSaved.mock.calls.at(-1)?.[0]).toBe(rechecked)
  expect(rpc.mock.calls[0][1].p_attempt.cloudAnswers).toEqual({0:'write',1:'write'})
})
