import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import {
  failureLabels, type EvaluationCase, type EvaluationIndex, type EvaluationMode,
  type EvaluationResult, type EvaluationRun, type ManualReview,
} from './types'

const endpoint = '/api/admin/english/writing-coach'
interface HistoryPage { runs: EvaluationRun[]; more: boolean }
interface Batch { id: string; done: number; total: number; stopping: boolean }
interface Attempt { id: string; version: string; mode: EvaluationMode; previousId: string | null }

async function api<T>(owner: string, signal: AbortSignal, method: 'GET' | 'POST' | 'PATCH',
  body?: object, query = ''): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  if (session?.user.id !== owner || !session) throw new Error('forbidden')
  const response = await fetch(endpoint + query, {
    method, signal, cache: 'no-store',
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(response.status === 429 ? 'rate' : data?.error ?? 'unavailable')
  }
  return response.json()
}

function errorMessage(error: unknown) {
  switch (error instanceof Error && error.message) {
    case 'forbidden': return '需要管理员账号，请重新登录。'
    case 'rate': return '请求太频繁，稍后可从未完成的样本继续。'
    case 'conflict': return '这条记录已更新。请先复制要保留的备注，取消修改并刷新记录。'
    case 'changed': return '样本或课程已更新，请刷新记录再评估。'
    default: return '暂时无法读取或保存记录，请刷新后查看本次操作是否成功。'
  }
}

export function useEvaluations(owner: string) {
  const [index, setIndex] = useState<EvaluationIndex>()
  const [history, setHistory] = useState<HistoryPage>()
  const [busy, setBusy] = useState(false)
  const [batch, setBatch] = useState<Batch>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)
  const active = useRef<AbortController | null>(null)
  const stop = useRef(false)
  const unconfirmed = useRef(new Map<string, Attempt>())

  // A single owner-scoped operation runs at a time. Never start a POST on mount.
  const perform = useCallback(async (action: (signal: AbortSignal) => Promise<void>) => {
    if (active.current) return false
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await action(controller.signal)
      return !controller.signal.aborted
    } catch (reason) {
      if (!controller.signal.aborted) setError(errorMessage(reason))
      return false
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy(false)
        setBatch(undefined)
      }
    }
  }, [])

  const refresh = useCallback(() => perform(async signal => {
    const data = await api<EvaluationIndex>(owner, signal, 'GET')
    if (signal.aborted) return
    setIndex(data)
    setHistory(undefined)
  }), [owner, perform])

  useEffect(() => {
    void refresh()
    return () => {
      active.current?.abort()
      active.current = null
    }
  }, [refresh])

  useEffect(() => {
    if (!dirty && !batch) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, batch])

  function loadHistory(sample: string, more = false) {
    return perform(async signal => {
      const current = more && history ? history.runs : []
      const query = '?sample=' + encodeURIComponent(sample) + '&offset=' + current.length
      const page = await api<HistoryPage>(owner, signal, 'GET', undefined, query)
      if (!signal.aborted) setHistory({ runs: [...current, ...page.runs], more: page.more })
    })
  }

  function run(list: EvaluationCase[], mode: EvaluationMode) {
    if (!list.length || dirty || !index?.configured) return
    // Freeze what was visible at confirmation, even for the last item in a long queue.
    const observed = new Map(index.latest.map(row => [row.sample_id, row]))
    void perform(async signal => {
      setHistory(undefined)
      stop.current = false
      let done = 0
      let fallback = 0
      const counts = { reserved: 0, replay: 0, reuse: 0 }
      const pending: string[] = []
      let reason = ''
      for (const item of list) {
        if (signal.aborted || stop.current) break
        setBatch({ id: item.id, done, total: list.length, stopping: false })
        const previous = observed.get(item.id)
        const previousId = previous?.snapshot.version === item.version ? previous.id : null
        const retry = unconfirmed.current.get(item.id)
        const attempt = retry?.version === item.version && retry.mode === mode && retry.previousId === previousId
          ? retry : { id: crypto.randomUUID(), version: item.version, mode, previousId }
        unconfirmed.current.set(item.id, attempt)
        const { outcome, ...result } = await api<EvaluationResult>(owner, signal, 'POST', {
          ...attempt, sample: item.id,
        })
        if (signal.aborted) return
        unconfirmed.current.delete(item.id)
        setIndex(previous => previous && ({
          ...previous, latest: [result, ...previous.latest.filter(row => row.sample_id !== item.id)],
        }))
        done++
        if (result.status === 'pending') {
          pending.push(item.id)
          continue
        }
        counts[outcome]++
        if (result.status === 'fallback') fallback++
        if (result.failure && !['invalid_output', 'rejected'].includes(result.failure)) {
          reason = item.id + ' · ' + failureLabels[result.failure] + '。'
          break
        }
      }
      if (!signal.aborted) {
        setMessage([
          (done < list.length ? '已暂停' : '已处理') + ' ' + done + ' / ' + list.length + ' 份',
          counts.reserved && '新增 ' + counts.reserved + ' 份',
          counts.replay && '找回上次请求 ' + counts.replay + ' 份',
          counts.reuse && '沿用已有记录 ' + counts.reuse + ' 份',
          fallback && '其中 ' + fallback + ' 份仅有本地提示',
          pending.length && pending.join('、') + ' 仍在评估，已跳过，请稍后刷新记录',
          reason,
        ].filter(Boolean).join(' · '))
      }
    })
  }

  function save(run: EvaluationRun, review: ManualReview) {
    return perform(async signal => {
      const updated = await api<EvaluationRun>(owner, signal, 'PATCH', {
        id: run.id, revision: run.revision, review,
      })
      if (signal.aborted) return
      const replace = (old: EvaluationRun) => old.id === updated.id ? updated : old
      setIndex(previous => previous && ({ ...previous, latest: previous.latest.map(replace) }))
      setHistory(page => page && ({ ...page, runs: page.runs.map(replace) }))
      setMessage(run.sample_id + ' 的评阅已保存。')
    })
  }

  return {
    index, history, busy, dirty, setDirty, batch, message, error,
    refresh, run, save, loadHistory,
    clearHistory: () => { setHistory(undefined); setMessage(''); setError('') },
    pause: () => { stop.current = true; setBatch(value => value && { ...value, stopping: true }) },
  }
}
