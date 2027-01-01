import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const dictionary = JSON.parse(readFileSync(resolve(__dirname, '../public/chinese-handwriting/medians-v1.json'), 'utf8')) as {
  entries: Record<string, string>
}

// Decode the production medians and draw them at a different position and size.
function inkOf(char: string) {
  const bytes = Buffer.from(dictionary.entries[char], 'base64')
  return Array.from({ length: bytes.length / 12 }, (_, i) => Array.from({ length: 6 }, (_, j) => {
    const p = 12 * i + 2 * j
    return { x: 145 + 2 * bytes[p], y: 210 + 2 * bytes[p + 1] }
  }))
}

const reader = () => import('../../../packages/chinese/src/special/recognizeInk')

describe('练习册逐笔核验', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => dictionary })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('核验完整新字和组词，不能用一格偏旁或原字代替完整新字', async () => {
    const { verifyOrderedInk } = await reader()
    for (const char of '让座上') expect(await verifyOrderedInk(char, inkOf(char))).toBe('match')
    for (const char of '讠上记') expect(await verifyOrderedInk('让', inkOf(char))).toBe('uncertain')
    expect(await verifyOrderedInk('座', inkOf('上'))).toBe('uncertain')
  })

  it('核验简笔手写，不改变独立转录结果', async () => {
    const { verifyOrderedInk, recognizeInk } = await reader()
    const ink = [
      [{ x: 430, y: 100 }, { x: 430, y: 900 }],
      [{ x: 430, y: 500 }, { x: 750, y: 500 }],
      [{ x: 100, y: 900 }, { x: 900, y: 900 }],
    ]
    expect(await recognizeInk(ink)).toBeNull()
    expect(await verifyOrderedInk('上', ink)).toBe('match')
    expect(await recognizeInk(ink)).toBeNull()
    // 竖画偏左，整体和「土」的误差差距不足时，不因题目期待「上」而强行通过。
    const ambiguous = ink.map(line => line.map(p => p.x === 430 ? { ...p, x: 400 } : p))
    expect(await verifyOrderedInk('上', ambiguous)).toBe('uncertain')
  })

  it('区分相同字形的乱序、逆向和缺笔', async () => {
    const { verifyOrderedInk, recognizeInk } = await reader()
    const [a, b, c] = inkOf('上')
    expect(await recognizeInk([b, a, c])).toBe('上')
    expect(await verifyOrderedInk('上', [b, a, c])).toBe('order')
    expect(await verifyOrderedInk('上', [a, b, [...c].reverse()])).toBe('order')
    const seat = inkOf('座')
    seat[4].reverse()
    expect(await verifyOrderedInk('座', seat)).toBe('order')
    expect(await verifyOrderedInk('上', [a, b])).toBe('uncertain')
    expect(await verifyOrderedInk('上', [a, b, b, c])).toBe('uncertain')
  })

  it('对易混字、无方向或无效笔迹保持待确认', async () => {
    const { verifyOrderedInk } = await reader()
    expect(await verifyOrderedInk('末', inkOf('未'))).toBe('uncertain')
    expect(await verifyOrderedInk('土', inkOf('士'))).toBe('uncertain')
    expect(await verifyOrderedInk('己', inkOf('己'))).toBe('uncertain')
    const [a, b, c] = inkOf('上')
    for (const ink of [[], [a, [], c], [a, [b[0], b[0]], c], [a, [{ x: NaN, y: 0 }, b[0]], c]]) {
      expect(await verifyOrderedInk('上', ink)).toBe('uncertain')
    }
  })

  it('字库加载失败、缺字或模板损坏时不会按答案猜字', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
      ok: true, json: async () => ({ entries: { 上: Buffer.alloc(36).toString('base64') } }),
    }))
    const { verifyOrderedInk } = await reader()
    expect(await verifyOrderedInk('上', inkOf('上'))).toBe('uncertain')
    expect(await verifyOrderedInk('上', inkOf('上'))).toBe('uncertain')
    expect(await verifyOrderedInk('让', inkOf('让'))).toBe('uncertain')
  })
})

vi.mock('@rosie/chinese', () => import('../../../packages/chinese/src/special/recognizeInk'))
vi.mock('@rosie/core', () => ({ supabase: {} }))

describe('答案只核验原笔迹', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok:true, json:async () => dictionary })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('按字段和字位核验第 13 题，候选列表不泄露示例，其他词保留原意', async () => {
    const { checkHanziInk } = await import('@/components/workbook-preview/inkCheck')
    const { sheets } = await import('@/components/workbook-preview/sheets')
    const { cells, inkCandidates, assess } = await import('@/components/workbook-preview/practice')
    const sheet = sheets[0]
    const [first, second, third] = cells(sheet.questions[12],12)
    const raw = {strokes:inkOf('让'),text:'',candidates:['之']}
    const checked = (await checkHanziInk(sheet,first,raw))!
    expect(checked.text).toBe('让')
    expect(inkCandidates(checked)).toEqual(['之'])
    expect(await checkHanziInk(sheet,first,{...raw,ocr:'记',ocrScore:0.25})).toMatchObject({text:'让',inkCheck:'match'})
    expect(await checkHanziInk(sheet,first,{...raw,ocr:'记',ocrScore:0.97})).toMatchObject({text:'',inkCheck:'conflict'})
    expect(await checkHanziInk(sheet,first,{...raw,ocr:'记'})).toMatchObject({text:'',inkCheck:'conflict'})
    expect(await checkHanziInk(sheet,first,{...raw,vision:'记'})).toMatchObject({text:'',inkCheck:'conflict'})
    expect(await checkHanziInk(sheet,first,{...raw,text:'记',confirmed:true})).toHaveProperty('text','记')
    expect(await checkHanziInk(sheet,first,{...raw,strokes:inkOf('讠'),text:'让',ocr:'让'})).toHaveProperty('text','')
    const next = await checkHanziInk(sheet,second,raw)
    const last = await checkHanziInk(sheet,third,{strokes:inkOf('座'),text:''})
    expect(assess(sheet,12,{[first.key]:checked,[second.key]:next,[third.key]:last})).toBe('答对了')
    const other = await checkHanziInk(sheet,third,{strokes:inkOf('开'),text:'开',ocr:'开'})
    expect(assess(sheet,12,{[first.key]:checked,[second.key]:next,[third.key]:other})).toBe('待复核')
  })

  it('续练旧原稿时，明确的笔顺问题不会被 OCR、补认或整页检查覆盖', async () => {
    const { sheets } = await import('@/components/workbook-preview/sheets')
    const { fresh, assess, needsTranscription } = await import('@/components/workbook-preview/practice')
    const { reviewQuestion } = await import('@/components/workbook-preview/cloudReview')
    const [first,second,...rest] = inkOf('让')
    const state = {...fresh(),index:12,answers:{
      '12-0-0':{strokes:[second,first,...rest],text:'让',local:'让',trace:'让',ocr:'让'},
      '12-1-0':{strokes:inkOf('让'),text:''},
      '12-1-1':{strokes:inkOf('座'),text:''},
    }}
    const { edits } = await reviewQuestion('owner',sheets[0],12,state,false,new AbortController().signal)
    expect(edits['12-0-0']).toMatchObject({text:'',inkCheck:'order'})
    expect(needsTranscription(edits['12-0-0'])).toBe(false)
    expect(assess(sheets[0],12,{...state.answers,...edits})).toBe('请确认')
    expect(vi.mocked(fetch).mock.calls.every(([url]) => url === '/chinese-handwriting/medians-v1.json')).toBe(true)
  })
})

describe('逐笔核验原因', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => dictionary })))
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it('给出第一处可确定的错序或逆向，整字不清晰时不指认某一笔', async () => {
    const { inspectOrderedInk } = await reader()
    const [a, b, c] = inkOf('上')
    expect(await inspectOrderedInk('上', [a, b, c])).toEqual({ result: 'match' })
    expect(await inspectOrderedInk('上', [b, a, c])).toEqual({
      result: 'order', stroke: 1, expectedStroke: 2, reversed: false,
    })
    expect(await inspectOrderedInk('上', [a, c.reverse(), b])).toEqual({
      result: 'order', stroke: 2, expectedStroke: 3, reversed: true,
    })
    const seat = inkOf('座')
    seat[4].reverse()
    expect(await inspectOrderedInk('座', seat)).toEqual({
      result: 'order', stroke: 5, expectedStroke: 5, reversed: true,
    })
    expect(await inspectOrderedInk('上', [b, a, a])).toHaveProperty('result', 'uncertain')
  })

  it('分别报告笔数、尺寸、数据缺失、形近和字形差异', async () => {
    const { inspectOrderedInk } = await reader()
    expect(await inspectOrderedInk('让', inkOf('讠'))).toEqual({ result: 'uncertain', reason: 'count', expectedCount: 5 })
    const tiny = inkOf('上').map(line => line.map(p => ({ x: p.x / 10, y: p.y / 10 })))
    expect(await inspectOrderedInk('上', tiny)).toEqual({ result: 'uncertain', reason: 'tiny' })
    expect(await inspectOrderedInk('上', [[]])).toEqual({ result: 'uncertain', reason: 'incomplete' })
    expect(await inspectOrderedInk('末', inkOf('未'))).toEqual({ result: 'uncertain', reason: 'ambiguous' })
    expect(await inspectOrderedInk('让', inkOf('记'))).toEqual({ result: 'uncertain', reason: 'shape' })
  })

  it('固定题对照实际笔数，组词题不以示例笔数判错或泄露示例', async () => {
    const { inkHint,checkHanziInk } = await import('@/components/workbook-preview/inkCheck')
    const { sheets } = await import('@/components/workbook-preview/sheets')
    const { cells } = await import('@/components/workbook-preview/practice')
    const sheet = sheets[0]
    const open = sheet.questions[12]
    const first = cells(open,12)[0]
    const raw = { strokes:inkOf('讠'), text:'' }
    const result = await checkHanziInk(sheet,first,raw)
    const hint = inkHint(open,first,result)
    expect(hint).toContain('记录到 2 笔')
    expect(hint).toContain('偏旁和原字')
    expect(hint).not.toMatch(/让|5 笔|漏笔/)
    const fixed = {...open,fields:[open.fields[0]],open:false,reference:'让',languageTask:undefined}
    const cell = cells(fixed,0)[0]
    const checked = await checkHanziInk({...sheet,questions:[fixed]},cell,raw)
    expect(inkHint(fixed,cell,checked)).toContain('记录到 2 笔，参考写法是 5 笔')
    expect(inkHint(fixed,cell,checked)).not.toContain('让')
    const corrected = await checkHanziInk({...sheet,questions:[fixed]},cell,{...checked!,strokes:inkOf('让')})
    expect(corrected?.inkIssue).toBeUndefined()
    expect(inkHint(fixed,cell,corrected)).toBeUndefined()
  })

  it('字库离线、缺模板时不给出猜测笔数', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('offline'))
    const { inspectOrderedInk } = await reader()
    expect(await inspectOrderedInk('让', inkOf('讠'))).toEqual({ result: 'uncertain', reason: 'unavailable' })
    expect(await inspectOrderedInk('𠮷', inkOf('讠'))).toEqual({ result: 'uncertain', reason: 'missing' })
  })
})
