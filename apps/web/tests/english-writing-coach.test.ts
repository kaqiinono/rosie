import { describe, expect, it } from 'vitest'
import { resolveFeedback } from '../src/lib/writing-coach'
import { draftChange, editingHint, writingStats } from '../../../packages/english/src/writing/coach/analysis'
import { teachingPoint } from '../../../packages/english/src/writing/coach/material'
import { assessments } from '../../../packages/english/src/writing/course/assessments'
import { courseTask, dayAt, daysPerWeek, grades, projectSlot, years } from '../../../packages/english/src/writing/course/catalog'
import { completeDay } from '../../../packages/english/src/writing/course/journal'
import { startContent } from '../../../packages/english/src/writing/tasks'

describe('Write Source 每日课程', () => {
  it('每个年级的课程、热身和试写都有独立位置', () => {
    const slots = new Set<string>()
    for (const grade of grades) {
      let dayCount = 0
      for (const project of years[grade]) {
        expect(project.firstWeek).toBe(dayCount / daysPerWeek + 1)
        expect(slots.has(projectSlot(project))).toBe(false)
        slots.add(projectSlot(project))
        const days = project.weeks.flatMap(week => week.days)
        expect(days.some(day => day[3] === 'write')).toBe(true)
        for (const [index, day] of days.entries()) {
          const { week, number, dayIndex } = dayAt(project, index)
          const point = teachingPoint(grade, number, dayIndex, week)
          expect(point.prompt).toBe(day[2])
          expect(point.question.trim()).toBeTruthy()
          expect(point.strategy.trim()).toBeTruthy()
          expect(week.warmup[2][week.warmup[3]]).toBeTruthy()
        }
        dayCount += days.length
      }
      expect(dayCount).toBe(180)
      const trials = assessments(grade)
      expect(trials.map(item => item.week)).toEqual([0, 12, 24, 36])
      expect(trials.every(item => !item.task.course && item.task.prompt.trim())).toBe(true)
    }
  })

  it('旧稿的历史课没有帮助统计，完成新课只记这一次的帮助', () => {
    const project = years[1][0]
    const content = startContent(courseTask(project))
    const journal = {
      ...content.journal!, response: 'games', entries: ['Mom'],
      coach: { 1: { hints: 1, reviews: 2 } },
    }
    const patch = completeDay(content, project, journal, '2026-12-13')
    expect(patch.lessonHelp).toEqual([null, { hints: 1, reviews: 2, model: false, material: false }])
    const withMaterial = completeDay(content, project, { ...journal, materialViews: [1] }, '2026-12-13')
    expect(withMaterial.lessonHelp).toEqual([null, { hints: 1, reviews: 2, model: false, material: true }])
    expect(patch.journal?.entries).toEqual(['Mom', 'games'])
    expect(content.journal?.entries).toEqual([])
  })
})

describe('写作反馈', () => {
  const week = years[1][0].weeks[0]
  const draft = teachingPoint(1, 1, 3, week)
  const edit = teachingPoint(1, 1, 4, week)
  const text = 'I like my dog. He run to me.'
  const result = { strength: 'action', quote: 'run to me', focus: 'subject', evidence: 'He run' }

  it('只在校对时允许语言提问，忽略模型附带的改写', () => {
    expect(resolveFeedback(draft, text, result)).toBeNull()
    const answer = resolveFeedback(edit, text, { ...result, rewrite: 'Write my paper.' })
    expect(answer?.question).toContain('动词')
    expect(answer).not.toHaveProperty('rewrite')
  })

  it('不展示虚构的引文、词中片段、无依据问题或未知操作', () => {
    for (const patch of [
      { quote: 'jumps' }, { quote: 'ike' }, { evidence: 'He runs' },
      { focus: '__proto__' }, { strength: 'toString' }, { focus: 'rewrite' },
    ]) expect(resolveFeedback(edit, text, { ...result, ...patch })).toBeNull()
  })

  it('姓名任务允许只写一个词，达标时无需追问', () => {
    const answer = resolveFeedback(teachingPoint(1, 1, 0, week), 'Mom',
      { quote: 'Mom', strength: 'reader', focus: 'done', evidence: '' })
    expect(answer?.question).toBeNull()
  })

  it('重复词只做统计，诗行与署名不强制加句号', () => {
    expect(writingStats('Rain, rain! I like rain.', '送一句喜欢')).toMatchObject({
      wordCount: 5, sentences: 2, repeated: [['rain', 3]], used: ['I like'],
    })
    expect(editingHint('rain on the old roof', 'creative')).toBeUndefined()
    expect(editingHint('From Jo', null)).toBeUndefined()
    expect(draftChange('I like dogs.', 'I like small cats.')).toEqual({
      before: 3, after: 4, added: ['small', 'cats'], removed: ['dogs'],
    })
  })
})
