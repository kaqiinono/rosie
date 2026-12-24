import { statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { nextPulse, type PracticePulse } from '@rosie/core/companion'
import { levels, spiritById } from '@rosie/spirit-pets/catalog'
import { emptyPortions, feedQuote, ids, progressFor, xpFor } from '@rosie/spirit-pets/growth'
import { evolutionMessages } from '../../../packages/spirit-pets/src/evolutionMessages'
import { asset } from '../../../packages/spirit-pets/src/media'

describe('spirit growth', () => {
  it('ships every stage, story and evolution message without the source pack', () => {
    const paths = new Set<string>()
    expect(ids).toHaveLength(7)
    for (const id of ids) {
      expect(spiritById(id).stages).toHaveLength(8)
      expect(evolutionMessages[id]).toHaveLength(7)
      for (const level of levels) {
        for (const path of Object.values(asset(id, level))) paths.add(path)
      }
    }
    expect(paths.size).toBe(343)
    for (const path of paths) {
      const file = join(__dirname, '../public', path)
      expect(statSync(file).size, path).toBeGreaterThan(0)
    }
  })

  it('carries excess XP through multiple stages and stops at level eight', () => {
    const wallet = { ...emptyPortions, cloud: 250 }
    const feed = { ...emptyPortions, cloud: 220 }
    expect(feedQuote('qinglong', 190, wallet, feed)).toMatchObject({
      gain: 220, after: { cloud: 30 }, progress: { stage: 5, xp: 10, remaining: 90 },
    })
    expect(progressFor(699)).toMatchObject({ stage: 7, remaining: 1 })
    expect(progressFor(700)).toMatchObject({ stage: 8, full: true, remaining: 0 })
    expect(feedQuote('qinglong', 481, wallet, feed)).toBeNull()
    expect(wallet.cloud).toBe(250)
  })

  it('keeps subject resources, tomato feeding and Pixiu activity separate', () => {
    expect(xpFor('star', 9)).toBe(1)
    expect(xpFor('sun', 2)).toBe(10)
    const moon = { ...emptyPortions, moon: 1 }
    const tomato = { ...emptyPortions, tomato: 1 }
    expect(feedQuote('qinglong', 0, moon, moon)).toBeNull()
    expect(feedQuote('unicorn', 0, moon, moon)?.gain).toBe(1)
    expect(feedQuote('jiuweihu', 95, tomato, tomato)?.progress.stage).toBe(2)
    expect(feedQuote('pixiu', 0, tomato, tomato)).toBeNull()
  })

  it('rewards independent streaks locally and marks a correction separately', () => {
    let pulse: PracticePulse = { signal: 'practice_started', streak: 0, serial: 0 }
    const milestones = []
    for (let i = 0; i < 21; i++) {
      pulse = nextPulse(pulse, true, false)
      if (pulse.signal === 'streak_reached') milestones.push(pulse.streak)
    }
    expect(milestones).toEqual([3, 5, 10, 20])
    pulse = nextPulse(pulse, false, false)
    expect(pulse).toEqual({ signal: 'answer_wrong', streak: 0, serial: 22 })
    expect(nextPulse(pulse, true, true)).toEqual({ signal: 'mistake_corrected', streak: 0, serial: 23 })
  })
})
