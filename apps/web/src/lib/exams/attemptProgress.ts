import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExamAttemptState, ExamMode, ExamProgress } from '@rosie/exams'
import { isExamAnswerEmpty } from './attemptEngine'
import { ExamApiError } from './http'

type Target = { revisionId: string; groupId?: string }
type Round = { progress: ExamProgress; answers: ExamAttemptState['answers']; createdAt: string }
type Row = {
  id: string
  created_at: string
  content_revision_id: string
  sections: ExamAttemptState['sections']
  groupId?: string
  answers?: ExamAttemptState['answers']
  annotations?: ExamAttemptState['annotations']
  helpQuestionIds?: string[]
}

// '/' is outside the exam identifier alphabet. Never match on the display title.
function key({ revisionId, groupId }: Target) {
  return `${revisionId}/${groupId ?? ''}`
}

/** Read only the requested catalog scopes. Keep answers on the server for counting. */
export async function readExamRounds(db: SupabaseClient, userId: string, mode: ExamMode, targets: readonly Target[]) {
  const rounds = new Map<string, Round>()
  const pending = new Set(targets.map(key))
  const revisionIds = [...new Set(targets.map(target => target.revisionId))]
  const groupIds = [...new Set(targets.flatMap(target => target.groupId ? [target.groupId] : []))]
  const columns = 'id,created_at,content_revision_id,sections:state->sections' + (mode === 'practice'
    ? ',groupId:state->groupIds->>0,answers:state->answers,annotations:state->annotations,helpQuestionIds:state->helpQuestionIds,transfer:exam_word_review_transfers()' : '')
  // Use creation order so grading a previous round cannot displace a new one.
  const pageSize = 50
  for (let offset = 0; pending.size; offset += pageSize) {
    const query = db.from('exam_attempts').select(columns).eq('user_id', userId).eq('state->>mode', mode)
      .in('content_revision_id', revisionIds)
      .order('created_at', { ascending: false }).order('id').range(offset, offset + pageSize - 1)
    // A vocabulary application can use the same paper and group. Its attempt
    // belongs to the original batch and cannot replace a normal practice round.
    if (mode === 'practice') query.in('state->groupIds->>0', groupIds).is('transfer', null)
    const { data, error } = await query
    if (error || !data) throw new ExamApiError('exam_unavailable', 503)
    for (const row of data as unknown as Row[]) {
      const scope = key({ revisionId: row.content_revision_id, groupId: row.groupId })
      if (!pending.has(scope)) continue
      const sections = Object.values(row.sections)
      const submitted = sections.every(section => section.status === 'submitted')
      const answers = row.answers ?? {}
      const started = mode === 'mock' ? sections.some(section => section.status !== 'not_started')
        : Object.values(answers).some(answer => !isExamAnswerEmpty(answer))
      const marked = !!row.helpQuestionIds?.length || Object.values(row.annotations ?? {}).some(marks => marks.length > 0)
      // A legacy empty duplicate must not hide saved input. Stop at the last
      // submission so a deliberately started fresh round stays fresh.
      const previous = rounds.get(scope)
      const submittedAfterDuplicate = submitted && previous && sections.some(section =>
        section.submittedAt && Date.parse(section.submittedAt) > Date.parse(previous.createdAt))
      if (!previous || submittedAfterDuplicate || (!submitted && (started || (marked && previous.progress.status === 'ready')))) {
        const status = submitted ? 'submitted' : started || marked ? 'active' : 'ready'
        rounds.set(scope, { progress: { attemptId: row.id, status }, answers, createdAt: row.created_at })
      }
      if (submitted || started) pending.delete(scope)
    }
    if (data.length < pageSize) break
  }
  return (target: Target) => rounds.get(key(target))
}
