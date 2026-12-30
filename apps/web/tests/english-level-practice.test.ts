import { describe, expect, it, vi } from 'vitest'
import type { WordEntry } from '@rosie/core'
import {
  levelPracticeAnswer, levelPracticeQuestions, loadLevelPractice, settleLevelPractice,
} from '@rosie/english/word-rounds/level-practice'
import { initialPlanProgress, planLevelKey } from '@rosie/english/utils/planQuestionPairs'
import { readEnglishPlanLevels } from '@rosie/english/utils/englishPlanLevels'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@rosie/core', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/core')>(), supabase: { rpc },
}))
vi.mock('@rosie/english/utils/englishPlanLevels', () => ({ readEnglishPlanLevels: vi.fn() }))

const words: WordEntry[] = ['tour', 'sick', 'marine', 'city'].map(word => ({
  word, unit: 'U6', lesson: 'L1', explanation: 'a definition', id: word,
  practiceSenseId: word, spellingGroupId: word,
}))
const levels = new Map(([1, 2, 5] as const).map((level, i) => [
  planLevelKey(words[i + 1]), { ...initialPlanProgress(), level, mastered: level === 5 },
]))
const correct = { finalCorrect: true, usedRetry: false, answeredAt: '2026-12-30T01:00:00Z' }

describe('ordinary level practice', () => {
  it('draws the current format for each identity, including unseen and qualified words', () => {
    const duplicate = { ...words[0], id: 'another-book' }
    const slots = levelPracticeQuestions([...words, duplicate], words, 'owner', 'auto', levels)
    expect(slots.map(q => q.pair?.position)).toEqual([1, 1, 1, 1, 2, 2, 2])
    expect(words.map(entry => slots.filter(q => q.word === entry).map(q => q.type + (q.spellingLevel ?? ''))))
      .toEqual([['A', 'C4'], ['C4', 'D3'], ['C5', 'C6'], ['C6']])
    expect(slots.find(q => q.word === words[3])?.pair).toMatchObject({ single: 'consolidate', mastered: true })
  })

  it('overrides materials for all words without changing their actual levels', () => {
    const slots = levelPracticeQuestions(words, words, 'owner', 2, levels)
    expect(slots.map(q => q.spellingLevel)).toEqual([5, 5, 5, 5, 6, 6, 6, 6])
    expect(slots.every(q => q.pair?.level === 2)).toBe(true)
    expect(levels.get(planLevelKey(words[3]))?.level).toBe(5)
    const [guided, , , , independent] = slots
    expect(levelPracticeAnswer(guided, correct, false)).toMatchObject({ correct: true, independent: false, usedHint: false })
    expect(levelPracticeAnswer(independent, { ...correct, usedRetry: true }, false))
      .toMatchObject({ correct: false, independent: false })
    expect(levelPracticeAnswer(independent, correct, true)).toMatchObject({ usedHint: true, independent: false })
  })

  it('keeps manual entry level distinct from Auto and reuses the receipt on retry', async () => {
    const questions = levelPracticeQuestions([words[0]], words, 'owner', 0, levels)
    const answers = questions.map(q => levelPracticeAnswer(q, correct, false))
    const practice = { owner: 'owner', level: 0 as const, questions }
    rpc.mockResolvedValueOnce({ error: new Error('offline') }).mockResolvedValue({ error: null })
    await expect(settleLevelPractice(practice, 'round', answers)).rejects.toThrow('offline')
    await settleLevelPractice(practice, 'round', answers)
    expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1])
    expect(rpc).toHaveBeenCalledWith('settle_english_level_practice', {
      p_owner: 'owner', p_round: 'round', p_manual_level: 0, p_answers: answers,
    })
    await settleLevelPractice({ ...practice, level: 'auto' }, 'next', answers)
    expect(rpc).toHaveBeenLastCalledWith('settle_english_level_practice', expect.objectContaining({ p_manual_level: null }))
  })

  it('rereads levels on replay and never silently falls back on a read error', async () => {
    vi.mocked(readEnglishPlanLevels).mockResolvedValueOnce(new Map()).mockResolvedValueOnce(levels)
      .mockRejectedValueOnce(new Error('offline'))
    const load = () => loadLevelPractice('owner', [words[3]], words, 'auto')
    expect((await load()).questions).toHaveLength(2)
    expect((await load()).questions).toHaveLength(1)
    await expect(load()).rejects.toThrow('offline')
  })
})
