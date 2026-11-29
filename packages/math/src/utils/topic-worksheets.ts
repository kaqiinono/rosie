'use client'

import { supabase } from '@rosie/core'

import { isWorksheetQuestion, type WorksheetQuestion as TopicWorksheetQuestion } from '@rosie/math-content/utils/g2/worksheets/model'
export type { TopicWorksheetQuestion }
export type TopicWorksheetSnapshot = { title: string; questions: TopicWorksheetQuestion[] }
export type TopicWorksheetSummary = {
  topic: string
  paper_code: string
  title: string
  question_count: number
  created_at: string
}

export function worksheetAnchor(topic: string, code: string) {
  return `worksheet-${topic}-${code}`
}

export async function listTopicWorksheets(userId: string) {
  const summaries: TopicWorksheetSummary[] = []
  const pageSize = 250
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('math_topic_worksheets')
      .select('topic,paper_code,title,question_count,created_at').eq('user_id', userId)
      .order('created_at', { ascending: false }).order('topic').order('paper_code')
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    summaries.push(...data)
    if (data.length < pageSize) return summaries
  }
}

export async function readTopicWorksheet(userId: string, topic: string, code: string): Promise<TopicWorksheetSnapshot | null> {
  const { data, error } = await supabase.from('math_topic_worksheets').select('title,questions')
    .eq('user_id', userId).eq('topic', topic).eq('paper_code', code).maybeSingle()
  if (error) throw error
  if (!data) return null
  if (!Array.isArray(data.questions) || !data.questions.every(isWorksheetQuestion))
    throw new Error('试卷内容格式无效')
  return { title: data.title, questions: data.questions }
}

export async function saveTopicWorksheet(userId: string, topic: string, code: string, snapshot: TopicWorksheetSnapshot) {
  const { error } = await supabase.from('math_topic_worksheets')
    .insert({ user_id: userId, topic, paper_code: code, title: snapshot.title, questions: snapshot.questions })
  if (!error) return snapshot
  if (error.code !== '23505') throw error
  // Another tab or a retried request may already have saved this edition.
  const existing = await readTopicWorksheet(userId, topic, code)
  if (!existing) throw error
  return existing
}
