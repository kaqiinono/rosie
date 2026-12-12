import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExamAttemptState, UnlistedExamAttempt } from '@rosie/exams'
import { scanReportKeys } from './reportQueries'

type UnlistedRow = {
  id: string
  updated_at: string
  mode: ExamAttemptState['mode']
  sections: ExamAttemptState['sections']
  paper: { revision: number; title: string }
}

/** Withdrawn papers and already exposed transfer materials disappear from the
 * start catalogs. Don't lose their attempts behind the latest 100 submissions. */
export async function listUnlistedAttempts(db: SupabaseClient, userId: string) {
  const items: UnlistedExamAttempt[] = []
  const columns = 'id,updated_at,mode:state->>mode,sections:state->sections,paper:exam_content_revisions!inner(revision,title:set_snapshot->>title)'
  async function read(transfer: boolean) {
    await scanReportKeys<UnlistedRow>((after, limit) => {
      const query = db.from('exam_attempts').select(columns + (transfer
        ? ',transfer:exam_word_review_transfers!inner(attempt_id)' : ',transfer:exam_word_review_transfers()'))
        .eq('user_id', userId).order('id').limit(limit)
      if (transfer) query.eq('transfer.user_id', userId)
      else query.eq('paper.status', 'withdrawn').is('transfer', null)
      return after ? query.gt('id', after) : query
    }, row => row.id, row => {
      if (Object.values(row.sections).every(section => section.status === 'submitted')) return
      items.push({ id: row.id, mode: row.mode, updatedAt: row.updated_at, title: row.paper.title, revision: row.paper.revision, transfer })
    })
  }
  await Promise.all([read(false), read(true)])
  return items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.id.localeCompare(b.id))
}
