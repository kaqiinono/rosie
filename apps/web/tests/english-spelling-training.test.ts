import { describe, expect, it } from 'vitest'
import type { EnglishPlanAttempt, EnglishPlanPractice, WeeklyPlan, WeeklyPlanSessionStash, WordEntry } from '@rosie/core'
import {
  buildConfiguredPlanQuestions, configuredPlanProgress, mergeConfiguredPlanDay,
} from '../../../packages/english/src/utils/configuredEnglishPlan'
import { settleStep3, type SessionOutcome } from '../../../packages/english/src/utils/adaptivePlanSettle'
import { avoidCombinationAnswerOrder, planLevel, spellingPool, writingLevel } from '../../../packages/english/src/utils/spellingTraining'
import { resumablePlanSession } from '@rosie/english/utils/weeklyPlanProgress'
import { planLevelKey, planLevelLookup, planPairProgress, type PlanLevelMap, type WordProgress } from '@rosie/english/utils/planQuestionPairs'
import { wordKey } from '../../../packages/english/src/utils/english-helpers'
import { parsePlanDataFromSupabase, serializePlanDataForSupabase } from '../../../packages/english/src/utils/weeklyPlanPayload'

const entry: WordEntry = { id: 'tour-entry', word: 'tour', ipa: '/tʊr/', unit: 'U5', lesson: 'L3',
  explanation: 'a short visit', example: 'We took a tour of the city.' }
const day = '2026-12-22'
const key = wordKey(entry)
function fixture(mode: EnglishPlanPractice['mode'], wordAttempts: EnglishPlanAttempt[]): WeeklyPlan {
  return { weekStart: day, weekStartDay: 2, newWordsPerDay: 1, unit: 'U5', lesson: 'L3',
    days: [{ date: day, newWordKeys: [key] }], progress: { [day]: { quizDone: false, wordAttempts } },
    practice: { mode, consolidateTypes: ['A', 'B', 'C', 'D', 'E', 'F'], previewTypes: ['A'] } }
}
function draw(plan: WeeklyPlan, round = 0, target = entry, hasPassage = true) {
  const kind = plan.wordKinds?.[wordKey(target)] ?? 'consolidate'
  return buildConfiguredPlanQuestions(plan, [{ entry: target, kind, met: false }], 42 + round, () => hasPassage)
}
function progress(plan: WeeklyPlan) {
  const kind = plan.wordKinds?.[key] ?? 'consolidate'
  return planPairProgress(plan, [{ entry, kind, met: false }]).get(key)
}
function formats(questions: ReturnType<typeof draw>) {
  return questions.map(q => q.type + (q.spellingLevel ?? ''))
}
function record(plan: WeeklyPlan, questions: ReturnType<typeof draw>, round: number, correct = [true, true], hint = false) {
  const attempts = questions.map((q, i): EnglishPlanAttempt => {
    const usedHint = hint && i === questions.length - 1
    return {
      id: `${round}-${i}`, key: q.key, wordEntryId: entry.id, task: q.type, day,
      at: `${day}T01:${String(round).padStart(2, '0')}:0${i}Z`,
      correct: correct[i], independent: !usedHint && (q.type !== 'C' || q.spellingLevel === 6),
      spellingLevel: q.spellingLevel, pair: q.pair, usedHint,
    }
  })
  const score = 100 * attempts.filter(answer => answer.correct).length / attempts.length
  plan.progress[day] = mergeConfiguredPlanDay(plan, day, attempts, score)
}

describe('spelling practice', () => {
  it('changes only revealing combination layouts and keeps the same whole tiles', () => {
    const safe = ['i', 's', 'ck']
    expect(avoidCombinationAnswerOrder(safe, ['sick'])).toEqual(safe)
    expect(avoidCombinationAnswerOrder(['s', 'i', 'ck'], ['sick']).join('')).not.toBe('sick')
    expect(avoidCombinationAnswerOrder(['c', 'at'], ['cat'])).toEqual(['at', 'c'])
    expect(avoidCombinationAnswerOrder(['a'], ['a'])).toEqual(['a'])
    const hint = avoidCombinationAnswerOrder(['i', 'ck', 's'], ['sick'], undefined, 1)
    expect(hint.filter(tile => tile !== 's')).toEqual(['ck', 'i'])
    const variants = avoidCombinationAnswerOrder(['gr', 'ay', 'ey'], ['gray', 'grey'])
    expect(variants.filter(tile => tile !== 'ey').join('')).not.toBe('gray')
    expect(variants.filter(tile => tile !== 'ay').join('')).not.toBe('grey')
  })

  it('keeps adjacent teams together but never bundles separate gaps', () => {
    expect(spellingPool(['tour'], entry, 1, 't__r', ['ou', 'au'])).toEqual(['ou', 'au'])
    expect(spellingPool(['tour'], undefined, 1, 't__r', ['au', 'ou'])).toContain('ou')
    const tokens = spellingPool(['be about to do ...'], undefined, 1, 'b_ _b__t t_ d_ ...', ['eaouoo', 'aaouoo'])
    expect(tokens.every(token => !token.includes('_') && token.length <= 3)).toBe(true)
    expect(spellingPool(['tour'], entry, 6).every(token => token.length === 1)).toBe(true)
  })
  it('keeps one question per available format regardless of support level', () => {
    const plan = fixture('all', [])
    for (const spellingMode of ['smart', 'phonics', 'mixed', 'letters'] as const) {
      plan.practice!.spellingMode = spellingMode
      expect(draw(plan).map(q => q.type)).toEqual(['B', 'A', 'D', 'E', 'F', 'C'])
      expect(parsePlanDataFromSupabase(serializePlanDataForSupabase(plan)).practice?.spellingMode).toBe(spellingMode)
    }
  })
  it('rotates random questions before repeating a covered format', () => {
    const attempts: EnglishPlanAttempt[] = []
    const plan = fixture('random', attempts)
    for (let i = 0; i < 6; i++) {
      const questions = draw(plan)
      expect(questions).toHaveLength(1)
      const q = questions[0]
      attempts.push({ id: String(i), key, task: q.type, day, at: String(i),
        independent: true, correct: true, spellingLevel: q.spellingLevel })
    }
    expect(new Set(attempts.map(a => a.task)).size).toBe(6)
  })

  it('advances on same-day pairs, then reviews a mastered required word with a single C6', () => {
    const plan = fixture('adaptive', [])
    for (const [round, expected] of [
      ['A', 'C4'], ['C4', 'D3'], ['C5', 'C6'], ['D3', 'C6'], ['E', 'C6'],
    ].entries()) {
      const questions = draw(plan, round)
      expect(formats(questions)).toEqual(expected)
      const level = round
      expect(questions[0].pair?.id).toBeTruthy()
      expect(questions.map(q => q.pair)).toMatchObject([
        { id: questions[0].pair!.id, level, position: 1 },
        { id: questions[0].pair!.id, level, position: 2 },
      ])
      record(plan, questions, round)
    }
    expect(progress(plan)).toMatchObject({ level: 5, mastered: true })
    for (const round of [5, 6]) {
      const review = draw(plan, round)
      expect(review).toMatchObject([
        { type: 'C', spellingLevel: 6, pair: { level: 5, position: 1, single: 'consolidate', mastered: true } },
      ])
      record(plan, review, round, [round === 5])
    }
    expect(progress(plan)).toMatchObject({ level: 4, mastered: false })
    const retry = draw(plan, 7)
    expect(formats(retry)).toEqual(['F', 'C6'])
    record(plan, retry, 7, [true, true], true)
    expect(progress(plan)).toMatchObject({ level: 4, mastered: false })
    expect(formats(draw(plan, 8))).toEqual(['E', 'C6'])
  })

  it('practises one preview question per round, including after mastery, and returns a miss to context practice', () => {
    const plan = fixture('adaptive', [])
    plan.wordKinds = { [key]: 'preview' }
    const rounds = [
      { level: 0, format: 'A' },
      { level: 1, format: 'C4', hint: true },
      { level: 1, format: 'C4' },
      { level: 2, format: 'C5', miss: true },
      { level: 1, format: 'C4' },
      { level: 2, format: 'C5' },
      { level: 3, format: 'D3' },
      { level: 4, format: 'E' },
      { level: 5, format: 'C6', mastered: true },
      { level: 5, format: 'C6', mastered: true, miss: true },
      { level: 4, format: 'F' },
    ]
    for (const [round, expected] of rounds.entries()) {
      expect(progress(plan)).toMatchObject({ level: expected.level, mastered: !!expected.mastered })
      const questions = draw(plan, round)
      expect(formats(questions)).toEqual([expected.format])
      expect(questions[0].pair).toMatchObject({ single: 'preview', level: expected.level, position: 1 })
      expect(!!questions[0].pair?.mastered).toBe(!!expected.mastered)
      record(plan, questions, round, [!expected.miss], expected.hint)
      expect(plan.progress[day]).toMatchObject({ previewDone: true, quizDone: true })
      expect(configuredPlanProgress(plan, day).previewPractised).toBe(1)
    }
  })

  it('holds on one miss or an explicit hint, drops on two misses and rotates the easier choice', () => {
    const plan = fixture('adaptive', [])
    const rounds = [
      { level: 0, first: 'A', correct: [false, false] },
      { level: 0, first: 'B', correct: [true, true], hint: true },
      { level: 0, first: 'A', correct: [true, true] },
      { level: 1, first: 'C', correct: [true, false] },
      { level: 1, first: 'C', correct: [false, true] },
      { level: 1, first: 'C', correct: [false, false] },
      { level: 0, first: 'B', correct: [true, true] },
    ]
    for (const [round, result] of rounds.entries()) {
      const questions = draw(plan, round)
      expect(questions[0]).toMatchObject({ type: result.first, pair: { level: result.level } })
      record(plan, questions, round, result.correct, result.hint)
    }
  })

  it('uses spelling and gaps for a saved Lv1 even without local history', () => {
    const plan = fixture('adaptive', [])
    const words = [{ entry, kind: 'consolidate' as const, met: false }]
    const levels: PlanLevelMap = new Map([[planLevelKey(entry),
      { level: 1, mastered: false, at: 1, A: 0, B: 0, E: 0, F: 0 }]])
    expect(formats(buildConfiguredPlanQuestions(plan, words, 42, () => true, { levels }))).toEqual(['C4', 'D3'])
  })

  it('shares a saved level across textbooks only when both sense and spelling match', () => {
    const textbook = { ...entry, stage: '5A', practiceSenseId: 'visit', spellingGroupId: 'tour' }
    const exam = { ...textbook, stage: 'KET', id: 'exam-entry', unit: 'travel' }
    expect(planLevelKey(textbook)).toBe('sense:visit:tour')
    expect(planLevelKey(exam)).toBe(planLevelKey(textbook))
    const lookup = planLevelLookup([exam], [textbook, exam, { ...textbook, id: 'other', practiceSenseId: 'concerts' }])
    expect(lookup.get('entry:tour-entry')).toBe(planLevelKey(exam))
    expect(lookup.has('entry:other')).toBe(false)
    const saved: WordProgress = { level: 4, mastered: false, at: 1, A: 1, B: 1, E: 1, F: 0 }
    const levels: PlanLevelMap = new Map([[planLevelKey(textbook), saved]])
    const plan = fixture('adaptive', [])
    const questions = (target: WordEntry) => buildConfiguredPlanQuestions(
      plan, [{ entry: target, kind: 'consolidate', met: true }], 42, () => true, { levels },
    )
    expect(formats(questions(exam))).toEqual(['F', 'C6'])
    expect(formats(questions({ ...exam, practiceSenseId: 'concerts' }))).toEqual(['A', 'C4'])
    expect(formats(questions({ ...exam, spellingGroupId: 'tours' }))).toEqual(['A', 'C4'])
  })

  it('uses the entry ID for partial mappings and gives persisted levels priority over assignment history', () => {
    const plan = fixture('adaptive', [])
    record(plan, draw(plan), 0)
    expect(progress(plan)?.level).toBe(1)
    const saved: WordProgress = { level: 5, mastered: true, at: 1, A: 0, B: 0, E: 0, F: 0 }
    const levels: PlanLevelMap = new Map([['entry:tour-entry', saved]])
    for (const target of [entry, { ...entry, practiceSenseId: 'visit' }, { ...entry, spellingGroupId: 'tour' }]) {
      const words = [{ entry: target, kind: 'consolidate' as const, met: false }]
      expect(planLevelKey(target)).toBe('entry:tour-entry')
      expect(planPairProgress(plan, words, levels).get(key)).toEqual(saved)
      expect(formats(buildConfiguredPlanQuestions(plan, words, 42, () => false, { levels }))).toEqual(['C6'])
      expect(formats(buildConfiguredPlanQuestions(plan, words, 42, () => false, { levels: new Map() })))
        .toEqual(['A', 'C4'])
    }
    const other = { ...entry, id: 'different-entry' }
    expect(planPairProgress(plan, [{ entry: other, kind: 'preview', met: false }], levels).get(key)?.level).toBe(0)
  })

  it('uses only local history for unidentifiable words in a mixed list', () => {
    const unbound = { ...entry, id: undefined }
    expect(planLevelKey(unbound)).toBe('')
    const plan = fixture('adaptive', [{
      id: 'old', key, day, at: day, correct: true, independent: true, task: 'A',
      pair: { id: 'preview', level: 1, position: 1, single: 'preview' },
    }])
    const mapped = { ...entry, unit: 'other' }
    const words = [unbound, mapped].map(target => ({ entry: target, kind: 'preview' as const, met: false }))
    const result = planPairProgress(plan, words, new Map())
    expect(result.get(key)?.level).toBe(2)
    expect(result.get(wordKey(mapped))?.level).toBe(0)
  })

  it('recalculates each word separately on a same-day replay, ignoring incomplete and late older answers', () => {
    const plan = fixture('adaptive', [])
    const words = ['tour', 'visit', 'guide'].map(word => ({
      entry: { ...entry, id: word, word }, kind: 'consolidate' as const, met: false,
    }))
    plan.days[0].newWordKeys = words.map(w => wordKey(w.entry))
    const drawAll = () => buildConfiguredPlanQuestions(plan, words, 42, () => false)
    const attempts = plan.progress[day].wordAttempts!
    // Two downloads issued before either settled. The older one arrives last.
    for (const [round, questions] of [drawAll(), drawAll()].entries()) {
      for (const q of questions) {
        const word = words.find(w => wordKey(w.entry) === q.key)!.entry.word
        if (!round && word === 'tour' && q.pair!.position === 2) continue
        attempts.unshift({
          id: q.pair!.id + q.pair!.position, key: q.key, wordEntryId: word, task: q.type,
          pair: q.pair, spellingLevel: q.spellingLevel, independent: q.type !== 'C',
          day, at: `${day}T03:0${round}:0${q.pair!.position}Z`,
          correct: !round || word === 'tour' || (word === 'visit' && q.pair!.position === 1),
        })
      }
    }
    const next = drawAll()
    expect(words.map(w => formats(next.filter(q => q.key === wordKey(w.entry)))))
      .toEqual([['C4', 'D3'], ['B', 'C4'], ['B', 'C4']])
  })

  it('uses progressively simpler materials when context or a gap is unavailable', () => {
    const withoutExample = { ...entry, example: '' }
    const withoutGap = { ...withoutExample, word: '123' }
    for (const target of [withoutExample, withoutGap]) {
      const plan = fixture('adaptive', [])
      plan.days[0].newWordKeys = [wordKey(target)]
      for (const [round, expected] of [
        ['A', 'C4'], ['C4', target === withoutGap ? 'C5' : 'D3'], ['C5', 'C6'],
        [target === withoutGap ? 'C5' : 'D3', 'C6'], [target === withoutGap ? 'C5' : 'D3', 'C6'],
      ].entries()) {
        const questions = draw(plan, round, target, false)
        expect(formats(questions)).toEqual(expected)
        record(plan, questions, round)
      }
    }
  })

  it('draws one first question for every word before any second question, including previews', () => {
    const words = ['stump', 'common', 'tour', 'cloud'].map((word, i) => ({
      entry: { ...entry, id: String(i), word }, kind: i === 0 ? 'preview' as const : 'consolidate' as const, met: true,
    }))
    const questions = buildConfiguredPlanQuestions(fixture('adaptive', []), words, 42, () => false)
    expect(questions.map(q => q.pair?.position)).toEqual([1, 1, 1, 1, 2, 2, 2])
    expect(new Set(questions.map(q => q.pair?.id)).size).toBe(words.length)
    for (const word of words) {
      const pair = questions.filter(q => q.key === wordKey(word.entry))
      if (word.kind === 'preview') {
        expect(pair).toMatchObject([{ type: 'A', pair: { single: 'preview', position: 1 } }])
        continue
      }
      expect(formats(pair)).toEqual(['A', 'C4'])
      expect(pair[1].pair?.id).toBe(pair[0].pair?.id)
    }
  })

  it('rebuilds untouched legacy snapshots while preserving current pairs and singles', () => {
    const plan = fixture('adaptive', [])
    const snap: WeeklyPlanSessionStash = {
      version: 3, savedAt: day, selectedDate: day, phase: 'quiz', subTask: 'consolidate', studyIdx: 0,
      words: [{ key, kind: 'consolidate' }], quizQs: [{ key, kind: 'consolidate', type: 'B' }],
      curQ: 0, quizResults: [],
    }
    expect(resumablePlanSession(plan, snap)).toBeNull()
    expect(resumablePlanSession(fixture('random', []), snap)).toBe(snap)
    expect(resumablePlanSession(plan, { ...snap, quizQs: [{ key, type: 'C', kind: 'preview' }] })).toBeNull()
    for (const saved of [
      { ...snap, curQ: 1 }, { ...snap, quizResults: [{ key, correct: false }] }, { ...snap, starsAwarded: 1 },
      { ...snap, quizQs: draw(plan) },
    ]) expect(resumablePlanSession(plan, saved)).toBe(saved)
    for (const kind of ['preview', 'consolidate'] as const) {
      const saved: WeeklyPlanSessionStash = {
        ...snap, subTask: kind, words: [{ key, kind }],
        quizQs: [{ key, type: 'C', spellingLevel: 6, kind,
          pair: { id: kind, single: kind, position: 1, level: 5, mastered: true } }],
      }
      expect(resumablePlanSession(plan, saved)).toBe(saved)
    }
  })

  it('requires a clean independent check after a guided adaptive round', () => {
    const guided: SessionOutcome = { wordKey: key, quizType: 'C', correct: true, usedHelp: true, guidedSpelling: true }
    const clean: SessionOutcome = { wordKey: key, quizType: 'C', correct: true }
    const box = (results: SessionOutcome[]) => settleStep3({
      progressRows: [{ wordKey: key, userId: 'u', planId: 'p', boxIndex: 2, targetBox: null,
        introducedOn: day, status: 'LEARNING', nextReviewDate: null, streakWrong: 0 }],
      results, today: day, masteryByKey: {}, consolidateExemptSet: new Set(),
    }).progressUpdates[0].boxIndex
    expect(box([guided])).toBe(2)
    expect(box([guided, { ...clean, usedRetry: true }])).toBe(2)
    expect(box([guided, clean])).toBe(3)
    expect(box([clean, guided])).toBe(2)
  })
  it('does not credit supported spelling and allows skipping levels', () => {
    const assisted: EnglishPlanAttempt = { id: '1', key, task: 'C', day, at: day,
      independent: false, correct: true, spellingLevel: 4 }
    expect(configuredPlanProgress(fixture('all', [assisted]), day).requiredSpelled).toBe(0)
    expect(planLevel('smart', 'C', [assisted])).toBe(6)
    expect(writingLevel('smart', 3)).toBe(4)
    expect(writingLevel('smart', 4)).toBe(5)
    expect(writingLevel('smart', 5)).toBe(6)
    expect(writingLevel('smart', 4, 2)).toBe(4)
  })
})
