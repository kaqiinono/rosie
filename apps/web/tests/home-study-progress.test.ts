import { describe, expect, it } from 'vitest'
import { completedChineseBatch, homeRecognitionStats, summarizeToday } from '../src/lib/home-study-progress'

describe('首页认读字数', () => {
  it('在可练识字表中按字去重，兼容一下旧键，排除写字和已移除字位', () => {
    const practiced = { correct: 0, incorrect: 1, lastSeen: '' }
    expect(homeRecognitionStats([
      { char: '春', charKey: 'g1-下::春', track: 'recognize' },
      { char: '春', charKey: 'g2a::春', track: 'recognize' },
      { char: '雪', charKey: 'g2b::雪', track: 'recognize' },
      { char: '风', charKey: 'g2a::风', track: 'recognize' },
      { char: '云', charKey: 'g2a::云', track: 'write' },
    ], {
      '春::recognize': practiced,
      'g1b::春::recognize': practiced,
      'g2a::春::recognize': practiced,
      'g2a::雪::recognize': practiced,
      'g2b::雪::write': practiced,
      'g2a::风::recognize': { correct: 0, incorrect: 0, lastSeen: '2026-12-12' },
      'g2a::云::recognize': practiced,
    })).toEqual({ chineseRecognized: 2, chineseRecognizeTotal: 3 })
  })
})

describe('今日报告', () => {
  it('每科都已练不代表每科都已完成', () => {
    const done = { practiced: true, done: true }
    expect(summarizeToday([done, done, done, { practiced: true, done: false }]))
      .toEqual({ practiced: 4, allDone: false })
    expect(summarizeToday([done, done, done, { practiced: false, done: true }]))
      .toEqual({ practiced: 3, allDone: false })
    expect(summarizeToday([done, done, done, done])).toEqual({ practiced: 4, allDone: true })
  })

  it('同批语文各课都完成后才算完成，下一批失败不撤销当天已完成的一批', () => {
    const unfinished = [{ startedAt: 'a', completed: true }, { startedAt: 'a', completed: false }]
    expect(completedChineseBatch([])).toBe(false)
    expect(completedChineseBatch([{ startedAt: 'c', completed: true, source: 'review' }])).toBe(false)
    expect(completedChineseBatch(unfinished)).toBe(false)
    expect(completedChineseBatch([{ startedAt: 'b', completed: true }, ...unfinished])).toBe(true)
  })
})
