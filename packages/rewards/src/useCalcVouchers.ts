'use client'

import { useCallback, useEffect, useRef } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, supabase } from '@rosie/core'
import type { Voucher, VoucherCategory, VoucherTemplate } from '@rosie/core'
import { voucherPrices } from './useVoucherCatalog'
import type { StarSource } from './star-types'

interface VoucherRow {
  id: string
  category: VoucherCategory
  redeemed_at: string
  used_at: string | null
  coins_spent: number
  free: boolean
  price_yellow: number | null
  price_red: number | null
  price_blue: number | null
  price_cloud: number | null
}

function rowToVoucher(r: VoucherRow): Voucher {
  return {
    id: r.id,
    category: r.category,
    redeemedAt: r.redeemed_at,
    usedAt: r.used_at,
    coinsSpent: r.coins_spent,
    free: r.free,
    priceYellow: r.price_yellow ?? 0,
    priceRed: r.price_red ?? 0,
    priceBlue: r.price_blue ?? 0,
    priceCloud: r.price_cloud ?? 0,
  }
}

const voucherColumns = 'id,category,redeemed_at,used_at,coins_spent,free,price_yellow,price_red,price_blue,price_cloud'
const voucherStore = createUserSessionStore<Voucher[]>('calc_vouchers', {
  empty: [],
  async fetch(owner) {
    const vouchers: Voucher[] = []
    let total: number | null = null
    for (;;) {
      const offset = vouchers.length
      const { data, count, error } = await supabase.from('calc_vouchers').select(voucherColumns, offset ? {} : { count: 'exact' })
        .eq('user_id', owner).order('redeemed_at', { ascending: false }).order('id')
        .range(offset, offset + 499)
      if (error) throw error
      total ??= count ?? null
      if (!data.length && total !== null && offset < total) throw new Error('Incomplete voucher rows')
      vouchers.push(...data.map(row => rowToVoucher(row as VoucherRow)))
      if (total === null ? data.length < 500 : vouchers.length >= total) return vouchers
    }
  },
})

type ParentReward =
  | { action: 'add_stars'; source: StarSource; amount: number }
  | { action: 'grant_voucher'; category: string }

export async function requestParentReward(owner: string, action: ParentReward, operationId: string, pin?: string) {
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session || session.user.id !== owner) throw new Error('登录已失效，请重新登录')
  const response = await fetch('/api/rewards/parent-action', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...action, operationId, pin }),
  })
  const result = await response.json() as { ok?: boolean; error?: string; voucher?: VoucherRow }
  if (!response.ok || !result.ok) {
    throw new Error(result.error === 'invalid_parent_pin' ? '家长 PIN 不正确' : '未能确认结果，请核对记录')
  }
  if (result.voucher) {
    const voucher = rowToVoucher(result.voucher)
    voucherStore.patchSessionData(owner, prev => [voucher, ...prev.filter(item => item.id !== voucher.id)])
    return voucher
  }
  return null
}

export function useCalcVouchers(user: User | null) {
  const { data: vouchers, isLoading, error } = voucherStore.useSessionData(user)
  const refresh = useCallback(async () => {
    if (!user) return
    await voucherStore.refreshInBackground(user.id).catch(error => {
      console.error('[calc_vouchers] refresh failed', error)
    })
  }, [user])

  useEffect(() => {
    // Parent grants can also arrive through the web API while the page is closed.
    if (user && voucherStore.getSnapshot(user.id).status === 'ready') void refresh()
  }, [user, refresh])

  const pending = useRef(new Map<string, string>())
  const redeem = useCallback(
    async (template: VoucherTemplate): Promise<Voucher | null> => {
      if (!user) return null
      const prices = voucherPrices(template)
      const key = JSON.stringify([user.id, template.category, prices])
      const operation = pending.current.get(key) ?? crypto.randomUUID()
      pending.current.set(key, operation)
      try {
        const { data, error, status } = await supabase.rpc('redeem_learning_voucher', {
          p_operation: operation,
          p_category: template.category,
          p_yellow: prices.yellow,
          p_red: prices.red,
          p_blue: prices.blue,
          p_cloud: prices.cloud,
        })
        if (error || !data?.id || data.category !== template.category) {
          if (status >= 400 && status < 500) pending.current.delete(key)
          await refresh()
          return null
        }
        pending.current.delete(key)
        const v = rowToVoucher(data as VoucherRow)
        voucherStore.patchSessionData(user.id, prev => [v, ...prev.filter(item => item.id !== v.id)])
        return v
      } catch (err) {
        console.error('[calc_vouchers] redeem threw', err)
        await refresh()
        return null
      }
    },
    [user, refresh],
  )

  /** Compatibility path for existing administrators. The server checks access. */
  const grantFree = useCallback(
    async (template: VoucherTemplate): Promise<Voucher | null> => {
      if (!user) return null
      try {
        return await requestParentReward(user.id, { action: 'grant_voucher', category: template.category }, crypto.randomUUID())
      } catch {
        return null
      }
    },
    [user],
  )

  const markUsed = useCallback(
    async (id: string): Promise<boolean> => {
      if (!user) return false
      try {
        const { data, error } = await supabase.from('calc_vouchers')
          .update({ used_at: new Date().toISOString() })
          .eq('user_id', user.id).eq('id', id).is('used_at', null)
          .select('id,used_at').maybeSingle()
        if (error) throw error
        if (!data?.used_at || data.id !== id) {
          // Another device may already have used the voucher.
          await refresh()
          return false
        }
        voucherStore.patchSessionData(user.id, prev =>
          prev.map(v => v.id === id ? { ...v, usedAt: data.used_at } : v))
        return true
      } catch (error) {
        console.error('[calc_vouchers] mark used failed', error)
        return false
      }
    },
    [user, refresh],
  )

  return { vouchers, redeem, grantFree, markUsed, refresh, isLoading, error }
}
