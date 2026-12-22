import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@rosie/core'
import { shift } from '@/lib/time-tree/types'
import type { FocusArchive } from '@/lib/time-tree/focusHistory'
import { focusStats } from './focusStats'
import { todayKey } from './timerState'
import type { TomatoController } from './useTomatoTimer'

export function useFocusHistory({ state, homework }: TomatoController) {
  const tree = homework?.api.tree
  const owner = homework?.api.user?.id
  const today = tree?.today ?? todayKey()
  const before = tree && shift(today, -6)
  const [attempt, retry] = useState(0)
  const key = owner && before ? [owner, before, attempt].join('/') : null
  const [result, setResult] = useState<{ key: string; archive?: FocusArchive }>()

  useEffect(() => {
    if (!owner || !key || !before) return
    const controller = new AbortController()
    async function load(): Promise<FocusArchive> {
      const { data } = await supabase.auth.getSession()
      if (!data.session || data.session.user.id !== owner) throw new Error('请重新登录。')
      const response = await fetch('/api/time-tree?focusBefore=' + before, {
        headers: { Authorization: 'Bearer ' + data.session.access_token },
        cache: 'no-store', signal: controller.signal,
      })
      if (!response.ok) throw new Error('作业专注记录暂时无法读取。')
      return response.json()
    }
    void load().then(archive => {
      if (!controller.signal.aborted) setResult({ key, archive })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key })
    })
    return () => controller.abort()
  }, [owner, before, key])

  const archive = result?.key === key ? result?.archive : undefined
  const stats = useMemo(() => focusStats(state, today, tree?.steps ?? [], archive), [state, today, tree, archive])
  const loading = !!homework && (homework.api.isLoading || (!!key && result?.key !== key))
  return {
    ...stats, loading, error: !!homework && !loading && !archive,
    retry: () => tree ? retry(value => value + 1) : homework?.api.retry(),
  }
}
