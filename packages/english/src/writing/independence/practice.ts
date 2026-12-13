import { businessDate, shiftCalendarDay } from '@rosie/core/calendar'
import { assessments } from '../course/assessments'
import { grades, projectKey, years } from '../course/catalog'
import { lessons, lessonTask } from '../tasks'
import { supports, traits, type Genre, type Grade, type Trait, type WorkSummary, type WritingTask } from '../types'
import { isDelayed } from './approach'
import { newestFirst } from './challenges'
import { focusExercise } from './exercises'
import { delayedTopics } from './topics'

const delayDays = 3

// Only these catalog topics can supply observations or automatic practice.
const topics = new Map<string, Pick<WritingTask, 'grade' | 'mode' | 'genre'>>()
for (const { id, grade, genre } of lessons) {
  topics.set(id, { grade, genre, mode: 'lesson' })
  topics.set('transfer-' + id, { grade, genre, mode: 'transfer' })
  topics.set('ws-later-' + id, { grade, genre, mode: 'daily' })
}
for (const grade of grades) {
  for (const project of years[grade]) {
    topics.set(projectKey(project), { grade, genre: project.weeks[0].genre, mode: 'daily' })
  }
  for (const { task } of assessments(grade)) topics.set(task.id, task)
}

export function isCurriculumWork(work: WorkSummary) {
  const topic = topics.get(work.task_key)
  return !!topic && topic.grade === work.task_grade && topic.mode === work.mode && topic.genre === work.genre
}

export function genreWorks(works: WorkSummary[], grade: Grade) {
  return works.filter(work => work.task_grade === grade && isCurriculumWork(work) &&
    (work.mode === 'lesson' || work.mode === 'transfer' || isDelayed(work.task_key))).sort(newestFirst)
}

export function latestTopics(works: WorkSummary[]) {
  const latest = new Map<string, WorkSummary>()
  for (const work of works.filter(item => item.finished).sort(newestFirst)) {
    if (!latest.has(work.task_key)) latest.set(work.task_key, work)
  }
  return [...latest.values()]
}

// One new topic per grade and genre. Rewriting the original cannot postpone
// an already due exercise. Use publication dates, never the time a draft was saved.
export function delayedPractice(works: WorkSummary[], grade: Grade, today: string) {
  const entries = works.filter(work => work.task_grade === grade && isCurriculumWork(work)).sort(newestFirst)
  const slots = lessons.filter(lesson => lesson.grade === grade).flatMap(lesson => {
    const key = 'ws-later-' + lesson.id
    const attempts = entries.filter(work => work.task_key === key)
    const draft = attempts.find(work => !work.finished)
    if (!draft && attempts.length) return []
    const source = entries.filter(work => work.finished && work.genre === lesson.genre &&
      (work.task_key === lesson.id || work.task_key.startsWith('ws-v1-g'))).at(-1)
    if (!source) return []
    const due = shiftCalendarDay(businessDate(source.updated_at), delayDays)
    if (!due) return []
    const task: WritingTask = {
      ...lessonTask(lesson, true), ...delayedTopics[grade][lesson.genre],
      id: key, mode: 'daily', pages: '隔几天换题写',
    }
    return [{ task, source, due, ready: due <= today, draft }]
  })
  return slots.sort((a, b) => Number(!!b.draft) - Number(!!a.draft) || a.due.localeCompare(b.due))
}

function focusPrefix(grade: Grade, skill: Trait, genre: Genre | null) {
  return ['ws-focus-g' + grade, skill, genre ?? 'open', ''].join('-')
}

// Changing the source manuscript does not change the workshop prompt.
// Family review tasks use different prompts even when the trait is the same.
export function focusHistory(works: WorkSummary[], grade: Grade, skill: Trait, genre: Genre | null) {
  const prefix = focusPrefix(grade, skill, genre)
  const attempts = works.filter(work => work.task_grade === grade && work.mode === 'daily' &&
    work.genre === genre && work.task_key.startsWith(prefix) && !work.task_key.startsWith(prefix + 'review-'))
    .sort(newestFirst)
  return {
    draft: attempts.find(work => !work.finished),
    previous: attempts.find(work => work.finished),
  }
}

export function focusTask(grade: Grade, skill: Trait, genre: Genre | null, sourceId?: string): WritingTask {
  const { title, prompt, goal, check } = focusExercise(grade, skill, genre)
  return {
    id: focusPrefix(grade, skill, genre) + (sourceId ?? 'practice'),
    mode: 'daily', genre, grade, pages: '专项练习 · ' + traits[skill],
    title, prompt, goal, model: '', notice: '', words: [],
    plan: ['你想让读者明白什么？', '哪个细节能帮你说清楚？'], revise: [check],
  }
}

// Prefer the child's own goal. Otherwise offer a chance to practise something
// they actually used, never a diagnosis based on a missing self-check.
export function suggestedFocus(works: WorkSummary[], grade: Grade) {
  const published = works.filter(work => work.finished && work.task_grade === grade && (
    isCurriculumWork(work) || (work.mode === 'daily' && (
      work.task_key.startsWith('skill-g' + grade + '-') || work.task_key.startsWith('ws-material-') ||
      work.task_key.startsWith('ws-focus-g' + grade + '-')
    ))
  )).sort(newestFirst)
  const requested = published.find(work => work.practiceFocus && Object.hasOwn(traits, work.practiceFocus))
  const recent = published.find(isCurriculumWork)

  function suggest(source: WorkSummary, skill: Trait, reason: string) {
    const { draft, previous } = focusHistory(works, grade, skill, source.genre)
    // Only a new, explicit choice can ask for an already collected exercise again.
    if (!draft && previous && (source.practiceFocus !== skill ||
      Date.parse(previous.updated_at) >= Date.parse(source.updated_at))) return
    const task = focusTask(grade, skill, source.genre, source.id)
    if (draft) task.id = draft.task_key
    return { source, skill, reason, task, draft }
  }

  if (requested?.practiceFocus) {
    const chosen = suggest(requested, requested.practiceFocus, '你选了这个练习目标。')
    if (chosen) return chosen
  }
  if (!recent || recent.practiceFocus) return
  const help = recent.support.find(key => key === 'words' || key === 'reader' || key === 'plan')
  if (help) {
    const skill = help === 'words' ? 'words' : help === 'reader' ? 'ideas' : 'organization'
    return suggest(recent, skill, '上次打开过' + supports[help] + '，这次试试自己写。')
  }
  const skill = recent.traits.find(value => Object.hasOwn(traits, value))
  if (skill) return suggest(recent, skill, '你给这项本领打过勾，换个题目再用一次。')
}
