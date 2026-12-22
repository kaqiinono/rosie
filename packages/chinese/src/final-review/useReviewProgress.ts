'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'

export type Result = 'correct' | 'self' | 'weak'
export type Results = Record<string, Result>
type Progress = { results: Results; queue: string[]; revision: number }
const empty: Progress = { queue: [], results: {}, revision: 0 }

// The page remounts this hook on account change. Only committed checks enter the queue history.
export function useReviewProgress(userId: string) {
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
          .select('results,queue,revision').eq('book', 'g2a').eq('user_id', userId).maybeSingle()
        if (error) throw error
        if (current) {
          setProgress(data ?? empty)
          setError('')
        }
      } catch {
        if (current) setError('进度暂时没有读到。可以先看清单，联网后再加载。')
      }
    }
    void load()
    return () => { current = false }
  }, [userId, request])

  async function save(queue: string[], result: Results = {}) {
    if (lock.current || !progress) return false
    lock.current = true
    setSaving(true)
    try {
      const { data, error } = await supabase.rpc('save_chinese_final_review', {
        p_revision: progress.revision, p_result: result, p_queue: queue,
      })
      if (error) throw error
      if (typeof data !== 'number') {
        setError('其他页面已经更新进度。请重新加载，再继续练习。')
        return false
      }
      setProgress({ results: { ...progress.results, ...result }, queue, revision: data })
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
    ...(progress ?? empty), ready: !!progress, saving, error, save,
    retry: () => { setProgress(null); setError(''); reload(value => value + 1) },
  }
}
