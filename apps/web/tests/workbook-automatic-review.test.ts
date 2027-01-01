// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { needsReview, reviewQuestion } from '../src/components/workbook-preview/cloudReview'
import { Paddle } from '../src/components/workbook-preview/paddle'
import {
  forCheck, fresh, needsTranscription, resolveReading, summarize, type Entry, type Practice,
} from '../src/components/workbook-preview/practice'
import { recognizeField } from '../src/components/workbook-preview/recognition'
import type { Question, Rect, Sheet } from '../src/components/workbook-preview/sheets'

vi.mock('@rosie/chinese', () => ({
  recognizeInk: async () => null,
  inspectOrderedInk: async () => ({ result: 'uncertain', reason: 'shape' }),
}))
vi.mock('@rosie/core', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { user: { id: 'child' }, access_token: 'stub' } } }) } },
}))
vi.mock('@rosie/ui/handwriting-ocr', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/ui/handwriting-ocr')>(), inkImage: () => 'stub',
}))

const box: Rect = [0, 0, 40, 40]
const ink: Entry = { strokes: [[{ x: 1, y: 2 }, { x: 3, y: 4 }]], text: '' }
const key = '0-0-0'
function sheet(overrides: Partial<Question> = {}): Sheet {
  return {
    tab: '', name: '', image: { src: '' }, width: 40,
    questions: [{
      title: '看拼音写字', crop: box, fields: [{ kind: 'hanzi', count: 1, box }],
      reference: '办', match: ([text]) => text === '办', ...overrides,
    }],
  }
}
function attempt(entry: Entry): Practice {
  return { ...fresh(), checked: { 0: true }, answers: { [key]: entry } }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('练习册自动识别与计分', () => {
  it('低置信单字等补认，整词和单字一致时可直接判分', async () => {
    const paddle = new Paddle(() => {})
    const signal = new AbortController().signal
    const first = [{ text: '办', score: 0.72 }]
    const second = [{ text: '法', score: 0.85 }]
    vi.spyOn(paddle, 'read').mockResolvedValueOnce([first])
      .mockResolvedValueOnce([first, second]).mockResolvedValueOnce([first]).mockResolvedValueOnce([second])
    const [single] = await recognizeField(paddle, 'hanzi', [ink], signal)
    expect(single?.text).toBe('')
    expect(needsTranscription(single)).toBe(true)
    expect(resolveReading({ ...single, vision: '办' })).toBe('办')
    expect(resolveReading({ ...single, vision: '力' })).toBe('')
    const word = await recognizeField(paddle, 'hanzi', [ink, ink], signal)
    expect(word.map(e => e?.text)).toEqual(['办', '法'])
    expect(word.some(needsTranscription)).toBe(false)
  })

  it('轨迹和单字冲突时即使云端命中答案也不计分，手动确认优先', () => {
    const conflict = { ...ink, trace: '力', ocr: '办' }
    expect(needsTranscription(conflict)).toBe(false)
    const text = resolveReading({ ...conflict, vision: '办' })
    expect(summarize(sheet(), attempt({ ...conflict, text }))).toMatchObject({ unsure: 1, total: 0, score: null })
    const confirmed = attempt({ ...conflict, confirmed: true, text: '力' })
    expect(needsReview(sheet(), 0, confirmed, true)).toBe(false)
    expect(summarize(sheet(), confirmed)).toMatchObject({ total: 1, score: 0 })
  })

  it('整词选写只计完成，待复核及仅自评题不自动上传', () => {
    const optional = sheet({ daily: { word: '办', given: ['办'], mark: '' } })
    expect(summarize(optional, attempt(ink))).toMatchObject({ complete: 1, total: 0 })
    for (const page of [optional, sheet({ reviewOnly: '存疑' }), sheet({ selfOnly: '跨区' })]) {
      expect(needsReview(page, 0, attempt(ink), true)).toBe(false)
    }
  })

  it('重新检查才处理旧笔迹中的冲突，保留原记录和手动确认', () => {
    const entry = { ...ink, trace: '力', ocr: '办', vision: '办', text: '办' }
    const old = attempt(entry)
    expect(summarize(sheet(), forCheck(sheet(), old, [0])).score).toBeNull()
    expect(old.answers[key]?.text).toBe('办')
    const manual = attempt({ ...entry, confirmed: true })
    expect(summarize(sheet(), forCheck(sheet(), manual, [0])).score).toBe(100)
  })

  it('阅读和分区需单独允许上传，保留已自评的结果', () => {
    const reading = sheet({
      fields: [{ kind: 'sentence', count: 1, box }], open: true, languageTask: '阅读秋天', match: undefined,
    })
    reading.readingPage = 1
    const written = attempt({ text: '叶子黄了', strokes: [], confirmed: true })
    const region = sheet({ region: true })
    expect(needsReview(region, 0, fresh(), true)).toBe(false)
    expect(needsReview(region, 0, attempt(ink), false)).toBe(false)
    expect(needsReview(region, 0, attempt(ink), true)).toBe(true)
    expect(needsReview(reading, 0, written, false)).toBe(false)
    expect(needsReview(reading, 0, written, true)).toBe(true)
    written.reviews[0] = { self: true, result: '正确' }
    expect(needsReview(reading, 0, written, true)).toBe(false)
    expect(summarize(reading, written).score).toBe(100)
  })

  it('请求失败可重试，云端明确未认出时不反复发送同一笔迹', async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ readings: [null] }) })
    vi.stubGlobal('fetch', send)
    const state = attempt(ink)
    const check = () => reviewQuestion('child', sheet(), 0, state, false, new AbortController().signal)
    state.answers = (await check()).edits
    expect(state.answers[key]?.visionFailed).toBe(true)
    state.answers = (await check()).edits
    expect(state.answers[key]?.vision).toBeNull()
    expect(summarize(sheet(), state).unsure).toBe(1)
    await check()
    expect(send).toHaveBeenCalledTimes(2)
  })
})
