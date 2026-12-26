'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createUserSessionStore, refreshSessionStore, supabase, useAuth, useTodayStr } from '@rosie/core'
import type { RosieWallet, ShopCommand, ShopReceipt } from './rosieShop'
import { calcWalletStore } from './useCalcWallet'

class Rejected extends Error {}

async function request<T>(owner: string, path: string, body?: object): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Rejected('请重新登录。')
  const response = await fetch('/api/spirit-pets/' + path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(18000),
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json().catch(() => null)
  if (response.status >= 400 && response.status < 500) {
    throw new Rejected(response.status === 429 ? '操作太快啦，请稍后再试。' : result?.error || '请重新确认。')
  }
  if (!response.ok || !result) throw new Error('钱包暂未同步。')
  return result
}

const store = createUserSessionStore<RosieWallet | null>('rosie_coins', {
  empty: null, fetch: owner => request<RosieWallet>(owner, 'shop?catalog=3'),
})

export async function shopHistory(owner: string, filter: string, before?: number) {
  const params = new URLSearchParams({ catalog: '3' })
  if (filter) params.set('filter', filter)
  if (before) params.set('before', String(before))
  return (await request<RosieWallet>(owner, 'shop?' + params)).history
}

export function useRosieWallet() {
  const { user } = useAuth()
  const owner = user?.id
  const date = useTodayStr()
  const { data, error, isLoading } = store.useSessionData(user)
  const writing = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [unknown, setUnknown] = useState(false)
  const key = 'rosie-shop-pending:' + owner
  // Persist only the operation ID. Never store PINs or parent commands on this device.
  const pending = useRef<{ key: string; id: string } | null>(null)
  const remember = useCallback((id: string | null) => {
    pending.current = id ? { key, id } : null
    try {
      if (id) localStorage.setItem(key, id)
      else localStorage.removeItem(key)
    } catch { /* Memory fallback in private mode. */ }
  }, [key])

  const refresh = useCallback(async () => {
    if (!owner || writing.current) return
    let id = pending.current?.key === key ? pending.current.id : null
    try { id ??= localStorage.getItem(key) } catch { /* Device storage unavailable. */ }
    if (!id) {
      await refreshSessionStore(store.storeKey, owner).catch(() => undefined)
      return
    }
    try {
      const current = await request<RosieWallet>(owner, 'shop?catalog=3&lookup=' + encodeURIComponent(id))
      if (writing.current) return
      store.replaceSessionData(owner, current)
      setNotice(current.lookup ? '上次操作已完成，请查看明细。' : '暂未查到上次回执，请核对余额后重新选择。')
      remember(null)
      setUnknown(false)
      await refreshSessionStore(calcWalletStore.storeKey, owner).catch(() => undefined)
    } catch { setUnknown(true) }
  }, [owner, remember, key])

  useEffect(() => {
    if (!owner) return
    const resume = () => { if (!document.hidden) void refresh() }
    if (store.getSnapshot(owner).status === 'ready') void refresh()
    else void store.ensureLoaded(owner).then(() => {
      try { if (localStorage.getItem(key)) void refresh() } catch { /* No stored operations. */ }
    }).catch(() => undefined)
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [owner, date, refresh, key])

  async function transact(command: ShopCommand, pin?: string): Promise<ShopReceipt> {
    if (!owner || !data || error || writing.current || unknown) throw new Error('请先同步钱包。')
    const parent = ['grant','refund','settings'].includes(command.kind) ||
      (command.kind === 'buy' && data.rules.threshold !== null && command.price * command.quantity >= data.rules.threshold)
    const path = parent ? 'shop/parent' : command.kind === 'eat' ? 'food' : command.kind === 'exchange' ? 'exchange' : 'shop'
    const operation = crypto.randomUUID()
    writing.current = true
    setBusy(true)
    setNotice('')
    remember(operation)
    try {
      let receipt: ShopReceipt
      try {
        receipt = await request<ShopReceipt>(owner, path, {
          operation, command, revision: data.revision, day: data.day, pin: parent ? pin : undefined,
        })
      } catch (failure) {
        if (failure instanceof Rejected) {
          remember(null)
          throw failure
        }
        const readback = await request<RosieWallet>(owner, 'shop?catalog=3&lookup=' + operation).catch(() => null)
        if (!readback?.lookup) {
          setUnknown(true)
          throw new Error('正在确认上次操作，请先核对回执。')
        }
        receipt = readback.lookup
      }
      remember(null)
      return receipt
    } finally {
      await Promise.allSettled([
        refreshSessionStore(store.storeKey, owner),
        ...(['eat','settings'].includes(command.kind) ? [refreshSessionStore('spirit_pets', owner)] : []),
        ...(command.kind === 'exchange' ? [refreshSessionStore(calcWalletStore.storeKey, owner)] : []),
      ])
      writing.current = false
      setBusy(false)
    }
  }
  return { data, owner, busy, error, isLoading, notice, unknown, refresh, transact }
}
