import { describe, expect, it } from 'vitest'
import { decideInk, parseReading, type LocalReading } from '../../../packages/chinese/src/special/inkPolicy'

const ink = [[{ x: 100, y: 500 }, { x: 900, y: 500 }]]
const local: LocalReading = { trace: '一', ocr: '一', score: 0.997, ambiguous: false }
function decide(expected: string, change: Partial<LocalReading> = {}, vision?: string | null) {
  return decideInk(expected, ink, { batch: 'test', local: { ...local, ...change }, vision })
}

describe('默写只采用互相印证的识别结果', () => {
  it('选字需要独立补认，不接受候选以外的字，也不覆盖轨迹分歧', () => {
    const pick = { trace: null, ocr: '二', score: 0.55, ambiguous: true, confirmed: '一', candidates: ['二', '一'] }
    expect(decide('一', pick)).toMatchObject({ outcome: 'pending', needsVision: true })
    expect(decide('一', pick, '一').outcome).toBe('correct')
    expect(decide('一', pick, '二').outcome).toBe('pending')
    expect(decide('一', { ...pick, candidates: ['二'] }, '一').outcome).toBe('pending')
    expect(decide('一', { ...pick, trace: '二' }, '一').outcome).toBe('pending')
  })

  it('本地一致时可直接判对，判错还要云端确认', () => {
    expect(decide('一')).toMatchObject({ outcome: 'correct', needsVision: false })
    expect(decide('二')).toMatchObject({ outcome: 'pending', needsVision: true })
    expect(decide('二', {}, '一').outcome).toBe('incorrect')
    expect(decide('二', {}, null).outcome).toBe('pending')
    expect(decide('二', {}, '二').outcome).toBe('pending')
    expect(decide('二', { score: 0.97 }, '一').outcome).toBe('pending')
  })
  it('补认可印证单一路径，不覆盖分歧，也不能独自判分', () => {
    expect(decide('一', { trace: null }).needsVision).toBe(true)
    expect(decide('一', { trace: null }, '一').outcome).toBe('correct')
    expect(decide('一', { trace: null, score: 0.3 }, '一').outcome).toBe('pending')
    expect(decide('一', { ocr: null, score: 0 }, '一').outcome).toBe('correct')
    expect(decide('一', { ocr: '二' }, '一').outcome).toBe('pending')
    expect(decide('一', { ambiguous: true }, '一').outcome).toBe('pending')
    expect(decide('一', { ocr: null, trace: null, score: 0 }, '一').outcome).toBe('pending')
    expect(decide('二', { trace: null }, '一').outcome).toBe('pending')
  })
  it('易混字结构不符时即使三方一致也不判对', () => {
    expect(decide('晴', { trace: '晴', ocr: '晴' }, '晴').outcome).toBe('pending')
    const earth = [[{ x: 300, y: 400 }, { x: 700, y: 400 }],
      [{ x: 500, y: 100 }, { x: 500, y: 800 }], [{ x: 100, y: 800 }, { x: 900, y: 800 }]]
    for (const char of ['土', '士']) {
      const decision = decideInk(char, earth, { batch: 'test', local: { ...local, trace: char, ocr: char } })
      expect(decision.outcome).toBe(char === '土' ? 'correct' : 'pending')
    }
  })
  it('拒绝越界分值、非汉字和外部附加的判分字段', () => {
    expect(parseReading({ ...local, score: 1.1 })).toBeNull()
    expect(parseReading({ ...local, ocr: 'AB' })).toBeNull()
    expect(parseReading({ ...local, vision: '一', outcome: 'correct' })).toEqual(local)
  })
})
