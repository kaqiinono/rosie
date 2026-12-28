'use client'

import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import { refreshChineseRewards } from '../utils/chineseRewards'
import { sourceId, type SectionKey } from './sections'
import { reviewReward } from './reviewReward'
import type { ReviewItem } from './types'

export type Result = 'correct' | 'self' | 'weak' | 'wrong'
export type Results = Record<string, Result | 'done'>
type Round = {
  queue: string[]
  completed: number
  run: number
  skip: boolean
}
type ShelfSection = SectionKey | 'picture'
type Slot = SectionKey | `${ShelfSection}:drill`
type Progress = {
  results: Results
  revision: number
  custom: Round
  picture: Round
  workbooks: Partial<Record<Slot, Round>>
}
const fresh: Round = { queue: [], completed: 0, run: 0, skip: true }
const empty: Progress = { results: {}, revision: 0, custom: fresh, picture: { ...fresh, skip: false }, workbooks: {} }

function savedMarks(practiced: Record<string, boolean>, results: Results) {
  const marks: Results = {}
  for (const [id, flag] of Object.entries(practiced)) if (flag === true) marks[sourceId(id)] = 'done'
  // Preserve old self/correct records and keep actionable marks ahead of shared progress.
  for (const [id, value] of Object.entries(results)) marks[sourceId(id)] = results[sourceId(id)] ?? value
  return marks
}

// The page remounts this hook on account change. Only committed checks enter the queue history.
export function useReviewProgress(userId: string, pictureOnly = false, sharedIds?: string[]) {
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const lock = useRef(false)
  const [request, reload] = useState(0)
  useEffect(() => {
    let current = true
    async function load() {
      try {
        const { data, error } = await supabase.from('chinese_final_review')
          .select('results,practiced,queue,picture_queue,revision,completed_count,picture_completed_count,queue_run,picture_run,queue_skip,workbooks')
          .eq('book', 'g2a').eq('user_id', userId).maybeSingle()
        if (error) throw error
        if (current) {
          setProgress(data ? {
            results: savedMarks(data.practiced ?? {}, data.results), revision: data.revision,
            custom: { completed: data.completed_count, run: data.queue_run, skip: data.queue_skip, queue: data.queue },
            picture: { completed: data.picture_completed_count, run: data.picture_run, skip: false, queue: data.picture_queue },
            workbooks: data.workbooks ?? {},
          } : empty)
          setError('')
        }
      } catch {
        if (current) setError('进度暂时没有读到。可以先看清单，联网后再加载。')
      }
    }
    void load()
    return () => { current = false }
  }, [userId, pictureOnly, request])

  const results = useMemo(() => {
    const local = progress?.results ?? empty.results
    if (!sharedIds?.length || pictureOnly) return local
    const merged = { ...local }
    for (const id of sharedIds) merged[sourceId(id)] ??= 'done'
    return merged
  }, [progress, sharedIds, pictureOnly])

  function view(section?: ShelfSection, drill = false) {
    const slot: Slot | undefined = section && drill ? `${section}:drill` : section === 'picture' ? undefined : section
    const picture = section ? section === 'picture' : pictureOnly
    const state = progress ?? empty
    const round = slot ? state.workbooks[slot] ?? fresh
      : picture ? state.picture : state.custom
    async function save(queue: string[], result: Results = {}, skip = true, scored?: ReviewItem, move = false) {
      if (lock.current || !progress) return false
      lock.current = true
      setSaving(true)
      try {
        const id = Object.keys(result)[0]
        const current = id && round.queue.find(key => sourceId(key) === sourceId(id))
        if (id && !current) throw new Error('Missing question')
        const value = result[id]
        const mark = value === 'weak' || value === 'wrong' ? value : 'done'
        const advance = current && current === round.queue[0] && queue.length === round.queue.length - 1
        const { kind, target } = scored ? reviewReward(scored) : { kind: null, target: null }
        const gain = capturePracticeGain(userId,'chinese','review')
        const { data, error } = await supabase.rpc('save_chinese_scored_review', {
          p_kind: kind, p_target: target,
          p_revision: progress.revision, p_picture: picture,
          p_queue: section ? { section, items: advance ? null : queue, move, drill } : advance ? null : queue, p_id: current ?? null,
          p_mark: current ? mark : null, p_skip: current ? round.skip : !picture && skip,
        })
        if (error) throw error
        if (typeof data !== 'number') {
          setError('其他页面已经更新进度。请重新加载，再继续练习。')
          return false
        }
        if (kind) {
          if (mark === 'done') gain('review:'+data)
          refreshChineseRewards(userId)
        }
        const next: Round = current ? { ...round, queue, completed: round.completed + 1 }
          : move ? { ...round, queue } : { queue, completed: 0, run: data, skip: !picture && skip }
        setProgress({
          ...progress, revision: data,
          results: current ? { ...progress.results, [sourceId(id)]: mark } : progress.results,
          ...(slot ? { workbooks: { ...progress.workbooks, [slot]: next } }
            : picture ? { picture: next } : { custom: next }),
        })
        setError('')
        return true
      } catch {
        setError('这次没有保存成功，请联网后重试。')
        return false
      } finally {
        lock.current = false
        setSaving(false)
      }
    }

    return {
      ...round, revision: state.revision, userId,
      logKey: ['rosie:chinese:review-results', userId, slot ?? (picture ? 'picture' : 'custom')].join(':'),
      pictureOnly: picture, results, ready: !!progress, saving, error, save,
      retry: () => { setProgress(null); setError(''); reload(value => value + 1) },
    }
  }
  return { ...view(), workbook: view }
}
