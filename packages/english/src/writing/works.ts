import { supabase } from '@rosie/core'
import type { WorkSummary, WritingWork } from './types'

const table = 'english_writing_works'
const shelfColumns = 'id,task_key,mode,genre,title,finished,updated_at,stage:content->>stage,support:content->support,placement:content->>placement,traits:content->traits,lesson_dates:content->lessonDates'

// Summaries exclude the manuscript, curriculum snapshot and private planning notes.
export async function listWorks(owner: string): Promise<WorkSummary[]> {
  const works: WorkSummary[] = []
  const size = 250
  for (;;) {
    const { data, error } = await supabase.from(table)
      .select(shelfColumns)
      .eq('user_id', owner)
      .order('updated_at', { ascending: false })
      .order('id')
      .range(works.length, works.length + size - 1)
      .returns<WorkSummary[]>()
    if (error) throw error
    works.push(...data)
    if (data.length < size) return works
  }
}

export async function loadWork(owner: string, id: string): Promise<WritingWork> {
  const { data, error } = await supabase.from(table)
    .select('id,revision,finished,content')
    .eq('user_id', owner)
    .eq('id', id)
    .single<WritingWork>()
  if (error) throw error
  return data
}

export async function saveWork(owner: string, work: WritingWork): Promise<number> {
  const { data, error } = await supabase.rpc('save_english_writing_work', {
    p_owner: owner,
    p_id: work.id,
    p_revision: work.revision,
    p_content: work.content,
    p_finished: work.finished,
  })
  if (error || typeof data !== 'number') throw error ?? new Error('Missing writing revision')
  return data
}
