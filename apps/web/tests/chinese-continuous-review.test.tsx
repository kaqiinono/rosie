import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useReviewProgress } from '../../../packages/chinese/src/final-review/useReviewProgress'

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }))
vi.mock('@rosie/core', () => ({ supabase: db }))
afterEach(() => { cleanup(); vi.resetAllMocks() })

async function open(picture = false) {
  db.from.mockReturnValue({
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    maybeSingle: async () => ({ data: {
      revision: 8, practiced: { prior: true }, results: { quiz: 'wrong', story: 'weak' },
      queue: ['ex-quiz', 'next'], completed_count: 3, queue_run: 2, queue_skip: true,
      picture_queue: ['story', 'picture'], picture_completed_count: 1, picture_run: 6,
    } }),
  })
  const view = renderHook((shared: string[]) => useReviewProgress('test-child', picture, shared),
    { initialProps: ['ex-word', 'quiz', 'story'] })
  await waitFor(() => expect(view.result.current.ready).toBe(true))
  return view
}

it.each([false, true])('分项自测与写话各续自己的题单，练会后只提交已练标记，写话=%s', async picture => {
  const { result, rerender } = await open(picture)
  const queue = picture ? ['story', 'picture'] : ['ex-quiz', 'next']
  const completed = picture ? 1 : 3
  const run = picture ? 6 : 2
  expect(result.current).toMatchObject({ queue, completed, run, results: { quiz: 'wrong', story: 'weak' } })
  expect(result.current.results.word).toBe(picture ? undefined : 'done')
  expect(db.rpc).not.toHaveBeenCalled()

  db.rpc.mockResolvedValueOnce({ data: 9 })
  await act(async () => {
    const id = picture ? 'story' : 'quiz'
    expect(await result.current.save(queue.slice(1), { [id]: picture ? 'self' : 'correct' })).toBe(true)
  })
  expect(db.rpc).toHaveBeenCalledWith('save_chinese_scored_review', {
    p_kind: null, p_target: null,
    p_revision: 8, p_picture: picture, p_queue: null, p_id: queue[0], p_mark: 'done', p_skip: !picture,
  })
  expect(result.current).toMatchObject({ queue: queue.slice(1), completed: completed + 1, run, revision: 9 })
  rerender([]) // 正式手写的共享已练项只在展示时合并，不写回自测。
  expect(result.current.results).toEqual({ prior: 'done', quiz: picture ? 'wrong' : 'done', story: picture ? 'done' : 'weak' })
})

it('保存版本冲突时保留当前题、进度和错题标记', async () => {
  const { result } = await open()
  db.rpc.mockResolvedValueOnce({ data: null })
  await act(async () => {
    expect(await result.current.save(['next'], { quiz: 'correct' })).toBe(false)
  })
  expect(result.current.error).toContain('重新加载')
  expect(result.current).toMatchObject({
    queue: ['ex-quiz', 'next'], completed: 3, revision: 8, saving: false, results: { quiz: 'wrong' },
  })
})
