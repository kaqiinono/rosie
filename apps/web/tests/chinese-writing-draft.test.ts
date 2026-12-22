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

  it('restores every pad immediately, with account and attempt isolation', () => {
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
    await board.saveToCloud()
    const draft = parseWritingDraft(single, sync.mock.calls[0][3])!
    expect(localStorage.length).toBe(0)
    expect(writingSession(single, { ...target, draft }).current).toMatchObject(board.current)
  })

  it('never uploads on idle, backgrounding, reconnection, unmount or reopening', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    board.update(sample())
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(60000)
    detach()
    const restored = writingSession(question, target)
    const close = restored.attach(vi.fn())
    expect(restored.current.cells[0].strokes).toEqual(ink)
    close()
    expect(sync).not.toHaveBeenCalled()
  })

  it('bookmarks a blank question and never records a choice as an answer', async () => {
    const choice = { ...question, kind: 'radical' as const, answer: '风' }
    const board = writingSession(choice, target)
    await board.saveToCloud()
    expect(sync).toHaveBeenCalledTimes(1)
    const draft = parseWritingDraft(choice, { ...sync.mock.calls[0][3], cells: [{ selection: '风' }] })
    expect(draft?.cells).toEqual([{ recognized: null, strokes: [] }])
  })

  it('saves only the clicked snapshot, even if writing continues before the reply', async () => {
    const board = writingSession(question, target)
    const notify = vi.fn()
    const detach = board.attach(notify)
    const gate = Promise.withResolvers<{ status: 'saved' }>()
    sync.mockReturnValueOnce(gate.promise)
    board.update(sample())
    const saving = board.saveToCloud()
    await board.saveToCloud()
    board.update(emptyWriting(question))
    const first = sync.mock.calls[0][3]
    expect(first.cells[0].strokes).toEqual(ink)
    expect(writingSession(question, { ...target, draft: first }).current.cells[0].strokes).toEqual([])
    gate.resolve({ status: 'saved' })
    await saving
    await vi.advanceTimersByTimeAsync(60000)
    expect(sync).toHaveBeenCalledTimes(1)
    expect(notify).toHaveBeenLastCalledWith('local')
    expect(writingSession(question, { ...target, draft: first }).current.cells[0].strokes).toEqual([])
    await board.saveToCloud()
    expect(sync.mock.calls[1][2]).toBe(first.version)
    expect(sync.mock.calls[1][3].cells[0].strokes).toEqual([])
    detach()
  })

  it('keeps a failed save local until another click and sends the latest edits', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    sync.mockRejectedValueOnce(new Error('timeout'))
    board.update(sample())
    await board.saveToCloud()
    const first = sync.mock.calls[0][3]
    board.update(emptyWriting(question))
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(30000)
    expect(sync).toHaveBeenCalledTimes(1)
    expect(localStorage.length).toBe(1)
    await board.saveToCloud()
    expect(sync.mock.calls[1][4]).toBe(first.version)
    expect(sync.mock.calls[1][3].cells[0].strokes).toEqual([])
    detach()
  })

  it('ignores responses arriving after submission', async () => {
    const board = writingSession(question, target)
    const detach = board.attach(vi.fn())
    board.update(sample())
    const saving = board.saveToCloud()
    board.update(emptyWriting(question))
    board.finish()
    await saving
    detach()
    expect(localStorage.length).toBe(0)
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

  it('warns on storage failure and only retries local storage on exit', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    const board = writingSession(question, target)
    const notify = vi.fn()
    const detach = board.attach(notify)
    board.update(sample())
    expect(notify).toHaveBeenLastCalledWith('unsaved')
    window.dispatchEvent(new Event('pagehide'))
    expect(sync).not.toHaveBeenCalled()
    await board.saveToCloud()
    expect(notify).toHaveBeenLastCalledWith('synced')
    detach()
  })
})
