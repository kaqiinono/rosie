import { afterEach, describe, expect, it } from 'vitest'
import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { EnglishPlanAttempt, WeeklyPlan, WeeklyPlanSessionStash, WordEntry } from '@rosie/core'
import { configuredPlanProgress } from '@rosie/english/utils/configuredEnglishPlan'
import { englishPlanDayCompleted } from '@rosie/english/utils/englishPlanDate'
import { planAssignmentKey, writeLocalSessionSnapshot } from '@rosie/english/utils/weeklyPlanProgress'
import { wordKey } from '@rosie/english/utils/english-helpers'
import PlanWordList from '@rosie/english/components/words/PlanWordList'
import MasteryStatusPanel from '@rosie/english/components/words/MasteryStatusPanel'
import { HomePlanCard } from '@/components/today/HomePlanCard'
import { buildTodayPlanCards } from '@/components/today/TodayPlanOverview'
import { englishCardProgress } from '@/components/today/englishCardProgress'

const days = ['2026-12-28', '2026-12-29']
const words: WordEntry[] = ['adapt', 'marine', 'voyage'].map(word => ({
  unit: 'Unit 6', lesson: 'Lesson 1', word, explanation: word,
}))
const keys = words.map(wordKey)
function answer(index: number, position: 1 | 2): EnglishPlanAttempt {
  return {
    id: `${index}-${position}`, key: keys[index], day: days[0], at: days[0] + 'T10:00:00Z',
    task: position === 1 ? 'C' : 'D', spellingLevel: position === 1 ? 4 : 3,
    independent: false, correct: false, pair: { id: String(index), level: 2, position },
  }
}
function fixture(...wordAttempts: EnglishPlanAttempt[]): WeeklyPlan {
  return {
    id: 'u6-plan', weekStart: days[0], weekStartDay: 1, unit: 'Unit 6', lesson: 'Lesson 1',
    days: days.map(date => ({ date, newWordKeys: keys })), newWordsPerDay: keys.length,
    practice: { mode: 'adaptive', consolidateTypes: ['C'], previewTypes: ['A'] },
    progress: { [days[0]]: { quizDone: false, wordAttempts } },
  }
}
function draft(plan: WeeklyPlan, answers: EnglishPlanAttempt[]): WeeklyPlanSessionStash {
  return {
    version: 3, phase: 'quiz', subTask: 'consolidate', savedAt: days[0] + 'T12:00:00Z',
    dailyAssignment: planAssignmentKey(plan), selectedDate: days[0], studyIdx: 0,
    words: keys.map(key => ({ key, kind: 'consolidate' })), curQ: answers.length,
    quizQs: [...keys, ...keys].map(key => ({ type: 'C', key, kind: 'consolidate' })),
    quizResults: answers.map(planAttempt => ({ key: planAttempt.key, correct: false, planAttempt })),
  }
}

afterEach(() => localStorage.clear())

describe('English plan activity', () => {
  it('distinguishes completed, started and unattempted words independently of spelling and global mastery', () => {
    const plan = fixture(answer(0, 1), answer(0, 2), answer(1, 1))
    const progress = configuredPlanProgress(plan, days[1])
    expect(progress).toMatchObject({ requiredPractised: 0, requiredMastered: 0, practisedCount: 1, startedCount: 1 })
    render(<MasteryStatusPanel vocab={words} orderedWordsInScope={words}
      masteryMap={{ [keys[2]]: { correct: 4, incorrect: 0, lastSeen: days[0] } }}
      planActivity={progress.activity} />)
    const summary = screen.getByRole('button')
    expect(summary).toHaveTextContent(/已练\s*1/)
    expect(summary).toHaveTextContent(/进行中\s*1/)
    expect(summary).toHaveTextContent(/待练\s*1/)
    fireEvent.click(summary)
    for (const [index, label] of ['已练', '进行中', '待练'].entries()) {
      const row = screen.getByRole('row', { name: new RegExp(words[index].word) })
      expect(within(row).getByText(label)).toBeInTheDocument()
    }
  })

  it('deduplicates dates, ignores removed words and keeps single-question and legacy credit', () => {
    const plan = fixture(answer(0, 1), answer(0, 2), { ...answer(1, 1), pair: undefined },
      { ...answer(2, 1), key: 'removed', pair: undefined })
    plan.progress[days[1]] = { quizDone: false, wordAttempts: [
      answer(0, 1), answer(0, 2), { ...answer(2, 1), pair: { id: 's', single: 'consolidate', level: 5, position: 1 } },
    ] }
    expect(configuredPlanProgress(plan, days[1])).toMatchObject({
      practisedCount: 3, startedCount: 0, requiredPractised: 2, requiredMastered: 0,
    })
  })

  it('only credits confirmed legacy groups, never guesses spelling from a completion flag', () => {
    const plan = fixture()
    plan.progress[days[0]] = { quizDone: true, consolidateDone: false }
    expect(configuredPlanProgress(plan, days[0]).practisedCount).toBe(0)
    plan.progress[days[0]].consolidateDone = true
    expect(configuredPlanProgress(plan, days[0])).toMatchObject({
      requiredPractised: 3, practisedCount: 3, requiredSpelled: 0, requiredMastered: 0,
    })
  })

  it('shows a local first pass in questions without checking in or granting mastery', () => {
    const plan = fixture()
    const snap = draft(plan, keys.map((_, i) => answer(i, 1)))
    writeLocalSessionSnapshot('owner', plan.id!, snap)
    expect(englishCardProgress(plan, days[0], 'owner')).toMatchObject({
      doneCount: 3, total: 6, unit: '题',
      requiredToday: 3, requiredPractised: 0, previewToday: 0, previewPractised: 0,
    })
    expect(englishCardProgress(plan, days[0], 'other')).toMatchObject({ doneCount: 0, total: 3 })
    expect(englishCardProgress(plan, days[1], 'owner')).toMatchObject({ doneCount: 0, total: 3 })
    expect(englishPlanDayCompleted(plan, days[0])).toBe(false)
    expect(configuredPlanProgress({ ...plan, pendingSession: snap }, days[0])).toMatchObject({
      requiredPractised: 0, startedCount: 3, requiredMastered: 0,
    })
    const changed = { ...plan, days: [{ date: days[0], newWordKeys: keys.slice(1) }] }
    expect(englishCardProgress(changed, days[0], 'owner')).toMatchObject({ doneCount: 0, total: 2 })
  })

  it('keeps the daily report’s required and preview word counts separate', () => {
    const plan = fixture(answer(0, 1), answer(0, 2), answer(2, 1), answer(2, 2))
    plan.planKind = 'daily'
    plan.days = plan.days.slice(0, 1)
    plan.wordKinds = { [keys[2]]: 'preview' }
    expect(englishCardProgress(plan, days[0])).toMatchObject({
      requiredToday: 2, requiredPractised: 1, previewToday: 1, previewPractised: 1,
    })
  })

  it('renders first-pass progress on the home card and switches back to words after settlement', () => {
    const plan = fixture()
    plan.pendingSession = draft(plan, keys.map((_, i) => answer(i, 1)))
    const cardFor = (date: string) => buildTodayPlanCards({
      calc: { done: 0, target: 0, coins: 0, accuracy: 0, allDone: false },
      math: { done: 0, total: 0, allDone: false },
      chinese: { done: 0, total: 0, pct: 0, subtitle: '', allDone: false, href: '/' },
      english: { ...englishCardProgress(plan, date, 'owner'), href: '/', allDone: englishPlanDayCompleted(plan, date) },
    }).find(card => card.key === 'english')!
    const { rerender } = render(<HomePlanCard card={cardFor(days[0])} sync="synced" waiting={false} />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByRole('article')).toHaveTextContent('3/6题')
    delete plan.pendingSession
    plan.progress[days[0]] = { quizDone: true, consolidateDone: true, lastScore: 0,
      wordAttempts: keys.flatMap((_, i) => [answer(i, 1), answer(i, 2)]) }
    rerender(<HomePlanCard card={cardFor(days[0])} sync="none" waiting={false} />)
    expect(screen.getByRole('article')).toHaveTextContent('3/3词')
    expect(screen.getByRole('article')).toHaveTextContent('得分 0%')
    rerender(<HomePlanCard card={cardFor(days[1])} sync="none" waiting={false} />)
    expect(screen.getByRole('article')).toHaveTextContent('0/3词')
    expect(screen.getByRole('article')).toHaveTextContent('累计已练 3/3')
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })

  it('keeps yesterday visible without marking today complete or showing future practice in history', () => {
    const plan = fixture(answer(0, 1), answer(0, 2))
    plan.progress[days[1]] = { quizDone: false, wordAttempts: [answer(1, 1), answer(1, 2)] }
    const yesterday = englishCardProgress(plan, days[0], 'owner')
    expect(yesterday.subtitle).toContain('累计已练 1/3')
    const today = englishCardProgress(plan, days[1], 'owner')
    expect(today).toMatchObject({ doneCount: 1, total: 3 })
    expect(today.subtitle).toContain('累计已练 2/3')
    expect(today.subtitle).toContain('两日默写达标 0/3')
  })
})

describe('Plan word views', () => {
  const adapt = { entry: words[0], key: keys[0], kind: 'consolidate' as const, stage: { level: 1 as const }, met: false }
  const marine = { ...adapt, key: keys[1], entry: { ...words[1], unit: 'Unit 12' }, stage: { level: 3 as const } }
  const voyage = { ...adapt, key: keys[2], entry: words[2], kind: 'preview' as const,
    stage: { level: 5 as const, mastered: true } }
  const groups = [{ items: [adapt, marine], questions: 4 }, { items: [voyage], questions: 1 }]

  it('shows only the lesson until the word reaches its first level', async () => {
    const user = userEvent.setup()
    render(<PlanWordList groups={[{ items: [{ ...adapt, stage: { level: 0 }, icon: '⭐' }] }]} />)
    const chip = screen.getByRole('button', { name: 'adapt，U6L1' })
    expect(chip.querySelector('[aria-hidden="true"]')).toBeNull()
    await user.click(chip)
    expect(screen.getByRole('dialog')).toHaveTextContent(/^U6L1$/)
    await user.click(screen.getByRole('radio', { name: '明细' }))
    expect(screen.getByRole('row', { name: 'adapt — U6L1' })).toBeInTheDocument()
  })

  it('defaults to ticks without permanent labels and reveals the tapped word’s exact level and lesson', async () => {
    const user = userEvent.setup()
    render(<PlanWordList groups={groups} />)
    const control = screen.getByRole('radiogroup', { name: '词表展示方式' })
    expect(within(control).getAllByRole('radio')).toHaveLength(2)
    expect(within(control).getByRole('radio', { name: '等级', checked: true })).toBeInTheDocument()
    expect(screen.queryByText(/Lv[1-5]|U6L1/)).not.toBeInTheDocument()
    const chip = screen.getByRole('button', { name: 'marine，Lv3 · U12L1' })
    const ticks = chip.querySelector('[aria-hidden="true"]')!.children
    expect(ticks).toHaveLength(5)
    expect(Array.from(ticks).filter(tick => !tick.classList.contains('opacity-20'))).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'voyage，已达标 · U6L1' })).toHaveTextContent('✓')
    await user.click(chip)
    expect(screen.getByRole('dialog')).toHaveTextContent('Lv3 · U12L1')
    await user.click(screen.getByRole('button', { name: 'adapt，Lv1 · U6L1' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Lv1 · U6L1')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('switches both groups together and keeps word order, levels, lessons and counts', async () => {
    const user = userEvent.setup()
    render(<PlanWordList groups={groups} />)
    await user.click(screen.getByRole('radio', { name: '明细' }))
    const tables = screen.getAllByRole('table')
    expect(tables).toHaveLength(2)
    expect(within(tables[0]).getAllByRole('rowheader').map(row => row.textContent)).toEqual(['adapt', 'marine'])
    expect(screen.getByText('必记 · 2 词 · 4 题')).toBeInTheDocument()
    expect(screen.getByText('预习 · 1 词 · 1 题')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'marine Lv3 U12L1' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'voyage 已达标 U6L1' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: '等级' }))
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(3)
  })

  it('distinguishes Lv4 from a qualified word and disambiguates the same lesson across books', async () => {
    const user = userEvent.setup()
    const review = { ...adapt, stage: { level: 4 as const }, entry: { ...adapt.entry, stage: '5A' } }
    const passed = { ...voyage, entry: { ...voyage.entry, stage: '5B' } }
    render(<PlanWordList groups={[{ items: [review] }, { items: [passed] }]} />)
    const chip = screen.getByRole('button', { name: 'adapt，Lv4 · 5A U6L1' })
    expect(chip).not.toHaveTextContent('✓')
    await user.click(chip)
    expect(screen.getByRole('dialog')).toHaveTextContent('Lv4 · 5A U6L1')
    await user.click(screen.getByRole('radio', { name: '明细' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'adapt Lv4 5A U6L1' })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'voyage 已达标 5B U6L1' })).toBeInTheDocument()
  })

  it('supports preview-only days and long phrases without making up adaptive levels', async () => {
    const user = userEvent.setup()
    const word = 'archaeologist (AmE archeologist)'
    const preview = { ...voyage, stage: undefined, entry: { ...voyage.entry, word } }
    const { rerender } = render(<PlanWordList groups={[{ items: [] }, { items: [preview] }]} />)
    expect(screen.getByRole('button', { name: word + '，U6L1' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: '明细' }))
    expect(screen.getByRole('row', { name: word + ' — U6L1' })).toBeInTheDocument()
    rerender(<PlanWordList groups={[{ items: [] }, { items: [] }]} />)
    expect(screen.queryByRole('radiogroup', { name: '词表展示方式' })).not.toBeInTheDocument()
  })
})
