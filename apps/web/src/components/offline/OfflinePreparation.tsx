'use client'

import { useEffect, useRef, useState } from 'react'
import { AUTH_DEVICE_SIGN_OUT, isActiveAccount, supabase, useAuth } from '@rosie/core'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { planAssignmentKey } from '@rosie/english/utils/weeklyPlanProgress'
import { matchesOfflinePlan } from '@/lib/offline/englishAssignment'
import {
  getOfflineOwner, OFFLINE_CHANGED, prepareOfflineShell, readOfflineState, setOfflineOwner, updateOfflineState,
  type OfflineState,
} from '@/lib/offline/store'
import type { PrepareInput } from '@/lib/offline/prepare'

const inFlight = new Map<string, { key: string; operation: Promise<{ message?: string } | undefined> }>()

function englishKey(input: PrepareInput) {
  const plan = input.englishPlan
  return JSON.stringify([input.day, plan?.id, plan && planAssignmentKey(plan)])
}

function hasEnglishQueue(state?: OfflineState) {
  return state?.queue.some(item => item.kind === 'english') ?? false
}

async function syncQueue(owner: string, manual: boolean) {
  const { syncOfflineQueue } = await import('@/lib/offline/sync')
  return syncOfflineQueue(owner, manual)
}

function prepare(owner: string, input: PrepareInput, manual: boolean) {
  const current = inFlight.get(owner)
  const key = englishKey(input)
  if (current?.key === key) return current.operation
  const operation = (async () => {
    const [{ prepareOfflinePack }, existing] = await Promise.all([
      import('@/lib/offline/prepare'),
      readOfflineState(owner),
      prepareOfflineShell(),
    ])
    if (!isActiveAccount(owner)) return
    const adaptive = input.englishPlan?.practice?.mode === 'adaptive'
    let synced: { message?: string } | undefined
    let englishPlan = input.englishPlan
    if (adaptive && hasEnglishQueue(existing)) {
      // Keep the old English pack until the last round's level changes have settled.
      englishPlan = null
      try {
        if (getOfflineOwner() === owner) {
          synced = { message: await syncQueue(owner, manual) }
          if (!isActiveAccount(owner)) return
          if (!hasEnglishQueue(await readOfflineState(owner))) {
            englishPlan = englishWeeklyPlansStore.getSessionData(owner)?.find(plan => plan.id === input.englishPlan?.id) ?? null
          }
        }
      } catch {
        synced = { message: '英语记录暂未同步，已保留本机练习。' }
      }
    }
    if (!isActiveAccount(owner)) return
    const pack = await prepareOfflinePack(owner, { ...input, englishPlan }, existing?.pack)
    if (!isActiveAccount(owner)) return
    if (!pack.calc && !pack.english && !pack.math?.questions.length && !pack.tree) {
      throw new Error(synced?.message || '暂时无法下载练习内容，请联网后重试。')
    }
    await updateOfflineState(owner, (state) => {
      if (inFlight.get(owner)?.key !== key) return state
      if (input.englishPlan) {
        const latest = englishWeeklyPlansStore.getSessionData(owner)?.find(plan => plan.id === input.englishPlan?.id)
        if (latest && planAssignmentKey(latest) !== planAssignmentKey(input.englishPlan)) return state
      }
      const prior = state.pack?.english
      const inProgress = prior && state.english?.roundId === prior.id && state.english.answers.length < prior.questions.length
      // Another tab can finish a round while this download is in progress.
      const blocked = adaptive && (!englishPlan || hasEnglishQueue(state))
      const preserve = prior && matchesOfflinePlan(prior, input.englishPlan, input.day) && (inProgress || blocked)
      const english = preserve ? prior : blocked ? undefined : pack.english
      return { ...state, pack: { ...pack, english }, english: state.english?.roundId === english?.id ? state.english : undefined }
    })
    return synced
  })().finally(() => {
    if (inFlight.get(owner)?.operation === operation) inFlight.delete(owner)
  })
  inFlight.set(owner, { key, operation })
  return operation
}

export function useOfflinePreparation(input: PrepareInput, ready: boolean) {
  const { user } = useAuth()
  const owner = user?.id
  const [state, setState] = useState<OfflineState>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signature = JSON.stringify([englishKey(input), input.cards, input.math.map((row) => row.assignmentId ?? row.key)])

  useEffect(() => {
    if (!owner) return
    let active = true
    const read = () => void readOfflineState(owner).then((value) => {
      if (active) setState(value)
    }).catch(() => undefined)
    read()
    window.addEventListener(OFFLINE_CHANGED, read)
    return () => {
      active = false
      window.removeEventListener(OFFLINE_CHANGED, read)
    }
  }, [owner])

  async function download(manual: boolean) {
    if (!owner || !ready || !isActiveAccount(owner) || (!manual && getOfflineOwner() !== owner)) return
    if (!navigator.onLine) {
      if (manual) setError('恢复联网后可同步。')
      return
    }
    setBusy(true)
    setError('')
    let cancelled = false
    const cancel = () => { cancelled = true }
    window.addEventListener(AUTH_DEVICE_SIGN_OUT, cancel)
    try {
      const synced = await prepare(owner, input, manual)
      if (manual && !cancelled) {
        const { data } = await supabase.auth.getSession()
        if (!cancelled && data.session?.user.id === owner && isActiveAccount(owner)) {
          setOfflineOwner(owner)
          const message = synced ? synced.message : await syncQueue(owner, true)
          if (!cancelled && message) setError(message)
        }
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : '下载失败，请重试。')
    } finally {
      window.removeEventListener(AUTH_DEVICE_SIGN_OUT, cancel)
      setBusy(false)
    }
  }

  const refresh = useRef(download)
  useEffect(() => { refresh.current = download })
  useEffect(() => {
    if (!owner || !ready) return
    const onOnline = () => { void refresh.current(false) }
    const delay = window.setTimeout(onOnline, 1_200)
    window.addEventListener('online', onOnline)
    return () => {
      window.clearTimeout(delay)
      window.removeEventListener('online', onOnline)
    }
  }, [owner, ready, signature])

  const pack = state?.pack
  const images = new Set(pack?.math?.questions.flatMap((item) =>
    item.solutionImage ? [...item.images, item.solutionImage] : item.images))
  const mediaBytes = [...images].reduce((total, blob) => total + blob.size, 0)
  const saved = owner && getOfflineOwner() === owner && pack ? [
    pack.day === input.day ? '本机已下载' : `${pack.day} 已下载`,
    new Date(pack.savedAt).toLocaleTimeString('zh-CN', {
      timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
    }) + ' 更新',
    pack.english ? '英语 1 轮' :
      input.cards.some((card) => card.key === 'english' && card.href) ? '英语需联网' : '',
    pack.math ? `数学 ${pack.math.questions.length} 题` : '',
    pack.math?.unavailable ? `${pack.math.unavailable} 题需联网` : '',
    pack.tree ? '生命树' : '生命树未下载',
    mediaBytes > 0 ? `题图 ${(mediaBytes / 1024 ** 2).toFixed(1)} MB` : '',
    state?.queue.length ? `${state.queue.length} 项待同步` : '',
  ].filter(Boolean).join(' · ') : ''

  return { busy, canSync: Boolean(owner) && ready && !busy, sync: () => void download(true), saved, error }
}
