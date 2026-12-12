import { describe, expect, it } from 'vitest'
import { englishPlanForToday, summarizeMathMultiDayPlan } from '../../../packages/ai/src/server/student-plans'
import { buildStudentProfilePrompt, type StudentProfile } from '../../../packages/ai/src/server/student-profile'

const today = '2026-12-13'
const yesterday = '2026-12-12'

describe('AI learning plans', () => {
  it('prefers an assigned daily plan and supports legacy and configured multi-day shapes', () => {
    const days = [{ date: today, newWordKeys: ['a'] }]
    const legacy = { week_start: yesterday, unit: 'multi', plan_data: days }
    const daily = { week_start: today, plan_kind: 'daily', unit: 'daily', plan_data: { days } }
    expect(englishPlanForToday([legacy], today)).toMatchObject({ preferAssignment: false, plan: { todayAssigned: 1 } })
    expect(englishPlanForToday([legacy, daily], today)).toMatchObject({ preferAssignment: true, plan: { focus: 'daily' } })
    expect(englishPlanForToday([{ ...legacy, plan_data: { days, practice: { mode: 'all' } } }], today).preferAssignment).toBe(true)
    expect(englishPlanForToday([daily], yesterday).plan).toBeNull()
  })

  it('combines active plans without counting paused work or deferred originals', () => {
    const regular = {
      week_start: yesterday,
      plan_data: [
        { date: yesterday, problems: [{ key: 'A', assignmentId: 'original' }, { key: 'B' }] },
        { date: today, problems: [{ key: 'A', assignmentId: 'later' }] },
      ],
      progress_data: {
        __planMeta: { deferredBatches: [{ sourceAssignmentIds: ['original'] }] },
        [yesterday]: { doneKeys: ['B'] }, [today]: { doneKeys: ['A'] },
      },
    }
    const second = { week_start: today, plan_data: [{ date: today, problems: [{ key: 'C' }] }],
      progress_data: { [today]: { doneKeys: [today + '::C'] } } }
    expect(summarizeMathMultiDayPlan([regular, second, { ...second, random_status: 'paused' }], today))
      .toMatchObject({ todayAssigned: 2, todayCompleted: false, overdue: 0 })
    expect(summarizeMathMultiDayPlan([second], today)).toMatchObject({ todayCompleted: true })
  })

  it('renders fractional lesson accuracy as a percentage', () => {
    const profile = { subjects: { chinese: {
      activePlan: { kind: 'chinese_roadmap', latestAccuracy: 0.875 },
      mastery: { tracked: 1, hard: 0, due: 1 }, unresolved: { count: 0 },
    } } } as StudentProfile
    expect(buildStudentProfilePrompt(profile, 'chinese')).toContain('最近正确率88%')
  })
})
