'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createUserSessionStore, refreshSessionStore, supabase, useAuth, useTodayStr } from '@rosie/core'
import { calcWalletStore, useCalcWallet } from '@rosie/rewards'
import type { SpiritAction, SpiritAmounts, SpiritState } from '@/lib/spirit-pets'

/** Read-only practice slots share the cache without registering a wallet or refreshing per answer. */
export function useSpiritSnapshot() {
  const { user } = useAuth()
  return spiritStore.useSessionData(user).data
}

export type { SpiritAction, SpiritPetId, SpiritState } from '@/lib/spirit-pets'

async function requestState(owner: string, change?: { operationId: string; action: SpiritAction }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('账号已切换，请重新打开灵宠。')
  const response = await fetch('/api/spirit-pets', {
    method: change ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
    body: change ? JSON.stringify(change) : undefined,
  }).catch(() => null)
  if (!response) throw new Error('网络暂时不可用，请联网后刷新确认。')
  const body: { state?: SpiritState; error?: string } | null = await response.json().catch(() => null)
  if (!response.ok || !body?.state) {
    throw new Error(body?.error || '暂时无法确认灵宠记录，请刷新后重试。')
  }
  return body.state
}

const spiritStore = createUserSessionStore<SpiritState | null>('spirit_pets', {
  empty: null,
  fetch: requestState,
})

// Refreshing a mounted store keeps its contents visible and ignores earlier in-flight reads.
function refreshOwner(owner: string) {
  return Promise.allSettled([
    refreshSessionStore(spiritStore.storeKey, owner),
    refreshSessionStore(calcWalletStore.storeKey, owner),
  ]).then(() => undefined)
}

export function useSpiritPets() {
  const { user } = useAuth()
  const owner = user?.id
  const today = useTodayStr()
  const { data: state, error: readError, isLoading } = spiritStore.useSessionData(user)
  const funds = useCalcWallet(user)
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const pending = useRef<{ key: string; id: string } | null>(null)
  const refresh = useCallback(async () => {
    if (owner && !writing.current) await refreshOwner(owner)
  }, [owner])

  useEffect(() => {
    if (!owner) return
    // Practice may have just unlocked a pet, even if no elements were earned.
    if (spiritStore.getSnapshot(owner).status === 'ready') void refresh()
    else if (calcWalletStore.getSnapshot(owner).status === 'ready') {
      void calcWalletStore.refreshInBackground(owner).catch(() => undefined)
    }
    function resume() {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    }
  }, [owner, refresh, today])

  const mutate = useCallback(async (action: SpiritAction): Promise<SpiritState> => {
    if (!owner) throw new Error('请先登录。')
    if (writing.current) throw new Error('正在保存，请稍等。')
    const balance = calcWalletStore.getSnapshot(owner)
    if (action.kind === 'feed' && (balance.status !== 'ready' || balance.error)) {
      throw new Error('背包还没有同步，请稍后重试。')
    }
    const key = JSON.stringify([owner, action])
    const operationId = pending.current?.key === key ? pending.current.id : crypto.randomUUID()
    pending.current = { key, id: operationId }
    writing.current = true
    setBusy(true)
    try {
      const next = await requestState(owner, { action, operationId })
      spiritStore.replaceSessionData(owner, next)
      pending.current = null
      if (action.kind === 'feed' && (action.pet === 'baize' || action.pet === 'suanni')) {
        void refreshSessionStore('rosie_coins', owner).catch(() => undefined)
      }
      if (action.kind === 'tomato') {
        await refreshSessionStore('time_tree', owner).catch(() => undefined)
      }
      if (action.kind === 'feed') {
        await refreshSessionStore(calcWalletStore.storeKey, owner).catch(() => undefined)
      }
      return next
    } catch (error) {
      // A timed-out POST may have committed. Reload before offering another quote.
      await refreshOwner(owner)
      throw error
    } finally {
      writing.current = false
      setBusy(false)
    }
  }, [owner])

  const wallet: SpiritAmounts = {
    star: funds.yellowBalance, moon: funds.redBalance, sun: funds.blueBalance, cloud: funds.cloudBalance,
  }
  const error = readError
    ? readError instanceof Error ? readError.message : '暂时无法读取灵宠。'
    : funds.error ? '背包同步失败，请刷新后再投喂。' : null

  return { state, wallet, loading: isLoading || funds.isLoading, error, busy, refresh, mutate }
}
