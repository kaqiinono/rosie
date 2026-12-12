'use client'

import { useCallback, useEffect } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, supabase } from '@rosie/core'
import type { Voucher, VoucherCategory, VoucherTemplate } from '@rosie/core'
import { templateTotalPrice } from './useVoucherCatalog'

interface VoucherRow {
  id: string
  category: VoucherCategory
  redeemed_at: string
  used_at: string | null
  coins_spent: number
}

function rowToVoucher(r: VoucherRow): Voucher {
  return {
    id: r.id,
    category: r.category,
    redeemedAt: r.redeemed_at,
    usedAt: r.used_at,
    coinsSpent: r.coins_spent,
  }
}

const voucherColumns = 'id,category,redeemed_at,used_at,coins_spent'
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

  const redeem = useCallback(
    async (template: VoucherTemplate): Promise<Voucher | null> => {
      if (!user) return null
      try {
        const { data, error } = await supabase
          .from('calc_vouchers')
          .insert({
            user_id: user.id,
            category: template.category,
            coins_spent: templateTotalPrice(template),
            // Snapshot the price at redemption (migration 0023) so a later
            // template reprice can't retroactively change historical balances.
            price_yellow: template.priceYellow,
            price_red: template.priceRed,
            price_blue: template.priceBlue,
            free: false,
          })
          .select(voucherColumns)
          .single()
        if (error || !data) {
          console.error('[calc_vouchers] redeem failed', { category: template.category, error })
          return null
        }
        const v = rowToVoucher(data as VoucherRow)
        voucherStore.patchSessionData(user.id, prev => [v, ...prev.filter(item => item.id !== v.id)])
        return v
      } catch (err) {
        console.error('[calc_vouchers] redeem threw', err)
        return null
      }
    },
    [user],
  )

  /**
   * Admin grant: create a voucher without deducting any stars from balance.
   * Persists `free=true` so `useCalcWallet` skips it in spent totals.
   */
  const grantFree = useCallback(
    async (template: VoucherTemplate): Promise<Voucher | null> => {
      if (!user) return null
      const { data, error } = await supabase
        .from('calc_vouchers')
        .insert({
          user_id: user.id,
          category: template.category,
          coins_spent: 0,
          price_yellow: 0,
          price_red: 0,
          price_blue: 0,
          free: true,
        })
        .select(voucherColumns)
        .single()
      if (error || !data) {
        console.error('[calc_vouchers] grant failed', error)
        return null
      }
      const v = rowToVoucher(data as VoucherRow)
      voucherStore.patchSessionData(user.id, prev => [v, ...prev.filter(item => item.id !== v.id)])
      return v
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
