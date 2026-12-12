import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVocabularyEvidenceQueue } from '../../../packages/english/src/utils/vocabularyEvidenceQueue'

const attempt = {
  id: 'a1', wordEntryId: 'entry', targetId: 'target', skill: 'meaning' as const,
  correct: true, independent: true,
}

describe('vocabulary evidence queue', () => {
  beforeEach(() => {
    vi.stubGlobal('indexedDB', undefined)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('restores the original receipt after a reload for the original account only', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    await createVocabularyEvidenceQueue(vi.fn().mockRejectedValue(new Error('offline')), refresh)('one', [attempt])
    expect(refresh).not.toHaveBeenCalled()
    const send = vi.fn().mockResolvedValue(undefined)
    const resume = createVocabularyEvidenceQueue(send, refresh)
    await resume('two', [])
    expect(send).not.toHaveBeenCalled()
    await resume('one', [])
    expect(send).toHaveBeenCalledWith('one', [attempt])
    expect(refresh).toHaveBeenCalledWith('one')
    await createVocabularyEvidenceQueue(send, refresh)('one', [])
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('keeps only the unconfirmed batch across a refresh', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const send = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('response lost'))
    const attempts = Array.from({ length: 501 }, (_, index) => ({ ...attempt, id: String(index) }))
    await createVocabularyEvidenceQueue(send, refresh)('one', attempts)
    expect(send.mock.calls[0][1]).toHaveLength(500)
    const resume = vi.fn().mockResolvedValue(undefined)
    await createVocabularyEvidenceQueue(resume, refresh)('one', [])
    expect(resume).toHaveBeenCalledWith('one', [attempts[500]])
  })

  it('keeps original answer times through retries and leaves legacy attempts undated', async () => {
    const refresh = vi.fn().mockResolvedValue(undefined)
    const queued = { ...attempt, id: 'a2', answeredAt: '2026-12-12T23:59:59.000Z' }
    const expected = { ...queued }
    const save = createVocabularyEvidenceQueue(vi.fn().mockRejectedValue(new Error('offline')), refresh)
    await save('child', [attempt, queued])
    queued.answeredAt = '2026-12-13T03:00:00.000Z'
    const send = vi.fn().mockResolvedValue(undefined)
    await createVocabularyEvidenceQueue(send, refresh)('child', [])
    expect(send.mock.calls[0][1]).toStrictEqual([attempt, expected])
  })
})
