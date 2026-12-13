import { genres, type Genre, type Grade, type WorkSummary, type WritingTask } from '../types'
import { challengeTopics } from './challengeTopics'

export function isChallenge(key: string) {
  return key.startsWith('ws-challenge-')
}

// Collected works are read-only. Their last save is the collection time.
export function newestFirst(a: WorkSummary, b: WorkSummary) {
  return Date.parse(b.updated_at) - Date.parse(a.updated_at) || a.id.localeCompare(b.id)
}

export function challengeList(grade: Grade, works: WorkSummary[]) {
  return (Object.keys(genres) as Genre[]).map(genre => {
    const id = 'ws-challenge-g' + grade + '-' + genre
    const attempts = works.filter(work => work.task_key === id && work.task_grade === grade &&
      work.mode === 'daily' && work.genre === genre).sort(newestFirst)
    const draft = attempts.find(work => !work.finished)
    const finished = attempts.filter(work => work.finished)
    const first = finished.at(-1)
    const task: WritingTask = {
      id, mode: 'daily', grade, genre, ...challengeTopics[grade][genre],
      goal: '按你自己的想法写。写完读一遍，想好了就可以收录。',
      model: '', notice: '', words: [], plan: [], revise: [],
    }
    const rewrites = finished.slice(0, -1)
    return { task, genre, draft, first, rewrites, count: finished.length }
  })
}
