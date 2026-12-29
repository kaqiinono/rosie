import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@rosie/core'
import { currentRecords, isTenPage, type Plan, type Moderation, type RecordRow } from '@rosie/workbook'
import { waitForWorkbookSave } from './SaveIndicator'

type Data = { owner: string; records:RecordRow[]; archived:RecordRow[]; plan:Plan[]; flags:Moderation[] }

export function useLibrary(owner:string) {
  const [data,setData] = useState<Data>()
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [version,setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(n=>n+1),[])
  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    const {signal} = controller
    setError('')
    waitForWorkbookSave(owner).then(() => Promise.all([
      supabase.from('workbook_progress').select('page_key,revision,summary,updated_at').eq('user_id',owner)
        .order('updated_at',{ascending:false}).abortSignal(signal),
      supabase.from('workbook_plan').select('page_key,planned_on').eq('user_id',owner).order('planned_on').abortSignal(signal),
      supabase.from('workbook_moderation').select('page_key,status,note').abortSignal(signal),
    ] as const)).then(([records,plan,flags]) => {
      if (signal.aborted) return
      if (!records.data || !plan.data || !flags.data) { setError('练习册同步失败'); return }
      setData({ owner,records:currentRecords(records.data),archived:records.data.filter(r=>isTenPage(r.page_key)),plan:plan.data,flags:flags.data })
    }).catch(() => { if (!signal.aborted) setError('暂时无法读取练习册') })
    window.addEventListener('focus',refresh)
    return () => { controller.abort(); window.removeEventListener('focus',refresh) }
  },[owner,refresh,version])
  async function save(operation:PromiseLike<{error:unknown}>) {
    setBusy(true)
    try {
      const {error} = await operation
      if (error) throw error
      refresh()
    } catch { setError('保存失败，请重试') }
    finally { setBusy(false) }
  }
  return {
    data:data?.owner === owner ? data : undefined,error,refresh,busy,
    remove:(keys:string[]) => save(supabase.from('workbook_plan').delete().eq('user_id',owner).in('page_key',keys)),
    moderate:(flag:Moderation) => save(supabase.from('workbook_moderation').upsert({...flag,updated_at:new Date().toISOString()})),
  }
}
