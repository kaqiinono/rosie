import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SpecialQuestion } from '../../../packages/chinese/src/special/bank'
import { emptyWriting, parseWritingDraft } from '../../../packages/chinese/src/special/writingDraft'
import { writingSession } from '../../../packages/chinese/src/special/writingSession'
import { syncWritingDraft } from '../../../packages/chinese/src/special/client'

vi.mock('../../../packages/chinese/src/special/client', () => ({ syncWritingDraft: vi.fn() }))
const sync = vi.mocked(syncWritingDraft)
const target = { owner: 'child', id: 'reservation' }
const question: SpecialQuestion = {
  kind: 'poem', title: '默写', unit: 1, key: 'line', before: '', after: '', answer: '春风', unlearned: [1],
}
const ink = [[{ x: 5, y: 12 }, { x: 600, y: 450 }]]
function sample() {
  const state = emptyWriting(question)
  state.cells[0].strokes = ink
  state.cells[1].skipped = true
  state.cells[1].writingAids = ['outline']
  state.lessons[1] = { strokes: ink, mistakes: 1, complete: false }
  return { ...state, version: crypto.randomUUID() }
}

describe('专项手写草稿', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    sync.mockReset().mockResolvedValue({ status: 'saved' })
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    localStorage.clear()
  })

  it('restores every pad before the debounce, with account and attempt isolation', () => {
    const board = writingSession(question, target)
    const saved = board.update(sample())
    expect(sync).not.toHaveBeenCalled()
    expect(writingSession(question, target).current).toMatchObject({ ...saved, version: expect.any(String) })
    for (const other of [{ ...target, id: 'restart' }, { ...target, owner: 'parent' }]) {
      expect(writingSession(question, other).current).toEqual(emptyWriting(question))
    }
  })

  it('keeps freehand and assisted strokes separate on another device', async () => {
    const single = { ...question, kind: 'character' as const, answer: '风' }
    const board = writingSession(single, target)
    board.update({ mode: 'trace', cells: [{ strokes: ink, writingAids: ['trace'], recognized: null }],
      trace: { strokes: [ink[0], ink[0]], mistakes: 2, guided: false, recognized: null } })
    await board.flush()
    const draft = parseWritingDraft(single, sync.mock.calls[0][3])!
    expect(localStorage.length).toBe(0)
    expect(writingSession(single, { ...target, draft }).current).toMatchObject(board.current)
  })

  it('coalesces edits and sends a clear after an in-flight stroke using the acknowledged version', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    const gate = Promise.withResolvers<{ status: 'saved' }>()
    sync.mockReturnValueOnce(gate.promise)
    board.update(sample())
    vi.advanceTimersByTime(600)
    board.update(emptyWriting(question))
    expect(sync).toHaveBeenCalledTimes(1)
    const first = sync.mock.calls[0][3]
    expect(writingSession(question, { ...target, draft: first }).current.cells[0].strokes).toEqual([])
    gate.resolve({ status: 'saved' })
    await vi.advanceTimersByTimeAsync(1)
    expect(sync).toHaveBeenLastCalledWith(target.owner, target.id, first.version,
      expect.objectContaining({ cells: emptyWriting(question).cells }))
    detach()
  })

  it('retries offline work on reconnect and never resurrects submitted ink', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    sync.mockRejectedValueOnce(new Error('offline'))
    board.update(sample())
    await board.flush()
    expect(localStorage.length).toBe(1)
    window.dispatchEvent(new Event('online'))
    board.update(emptyWriting(question))
    board.finish()
    detach()
    await vi.advanceTimersByTimeAsync(30000)
    expect(sync).toHaveBeenCalledTimes(2)
    expect(localStorage.length).toBe(0)
  })

  it('retries the same version when an acknowledgement was lost before a later edit', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    sync.mockRejectedValueOnce(new Error('timeout'))
    board.update(sample())
    await board.flush()
    const first = sync.mock.calls[0][3]
    board.update(emptyWriting(question))
    await vi.advanceTimersByTimeAsync(600)
    expect(sync.mock.calls[1][3].version).toBe(first.version)
    expect(sync.mock.calls[2][2]).toBe(first.version)
    expect(sync.mock.calls[2][3].cells[0].strokes).toEqual([])
    detach()
  })

  it('does not replace a newer cloud draft with stale browser data', () => {
    const old = writingSession(question, target)
    old.update(sample())
    const draft = { ...emptyWriting(question), version: crypto.randomUUID() }
    expect(writingSession(question, { ...target, draft }).current).toEqual(draft)
  })

  it('rejects corrupt strokes, illegal skips and forged recognition', () => {
    const bad = sample()
    bad.cells[0].recognized = '春'
    expect(parseWritingDraft(question, bad)?.cells[0].recognized).toBeNull()
    bad.cells[0].skipped = true
    expect(parseWritingDraft(question, bad)).toBeNull()
    bad.cells[0].skipped = false
    bad.cells[0].strokes = [[{ x: 1001, y: 0 }]]
    expect(parseWritingDraft(question, bad)).toBeNull()
  })

  it('syncs on pagehide even without browser storage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    const board = writingSession(question, target)
    const notify = vi.fn()
    const detach = board.attach(notify)
    board.update(sample())
    expect(notify).toHaveBeenLastCalledWith('unsaved')
    window.dispatchEvent(new Event('pagehide'))
    await vi.advanceTimersByTimeAsync(1)
    expect(notify).toHaveBeenLastCalledWith('synced')
    detach()
  })
})
