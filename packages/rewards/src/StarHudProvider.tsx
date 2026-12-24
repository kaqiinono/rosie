'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@rosie/core'
import { useStarEarning } from './useStarEarning'
import { useCalcWallet } from './useCalcWallet'
import { playStarEarn } from './star-audio'
import { COLOR_TO_SOURCE, EMPTY_ELEMENTS, type BurstEvent, type ElementAmounts, type StarColor } from './star-types'

export interface AwardOptions {
  /** Reuse the same source attempt ID when a quiz settlement is replayed. */
  operationId?: string
  /** Optional anchor on the screen to start the burst from (e.g. button bounding rect). */
  origin?: { x: number; y: number }
  /** Bonus stars awarded on top of `amount`. Will be added to the same insert + burst. */
  bonus?: number
  /** Human-readable bonus tag, e.g. "全对加成 +20%". */
  bonusLabel?: string
  /** Skip burst animation and earn sound — still updates balance and session. */
  silent?: boolean
  /** Play earn sound but skip the burst popup (less distracting during quizzes). */
  soundOnly?: boolean
}

interface StarHudContextValue {
  yellowBalance: number
  redBalance: number
  blueBalance: number
  cloudBalance: number
  balanceUnavailable: boolean
  /** Confirmed earnings for the signed-in user since page load. */
  session: ElementAmounts
  bursts: BurstEvent[]
  awardStars: (color: StarColor, amount: number, opts?: AwardOptions) => Promise<boolean>
  consumeBurst: (id: number) => void
  /** Optional callback to re-pull totals after writes (e.g. used by /vouchers). */
  refresh: () => Promise<void>
}

const StarHudCtx = createContext<StarHudContextValue | null>(null)

export function useStarHud(): StarHudContextValue {
  const ctx = useContext(StarHudCtx)
  if (!ctx) throw new Error('useStarHud must be used inside <StarHudProvider>')
  return ctx
}

let burstIdSeq = 0

export function StarHudProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const wallet = useCalcWallet(user)
  const { recordPracticeReward } = useStarEarning(user)
  const [session, setSession] = useState<ElementAmounts>({ ...EMPTY_ELEMENTS })
  const [bursts, setBursts] = useState<BurstEvent[]>([])
  const [awardError, setAwardError] = useState(0)
  const owner = user?.id
  const ownerRef = useRef(owner)
  const [sessionOwner, setSessionOwner] = useState(owner)
  if (sessionOwner !== owner) {
    setSessionOwner(owner)
    setSession({ ...EMPTY_ELEMENTS })
    setBursts([])
    setAwardError(0)
  }
  ownerRef.current = owner
  const pendingRefreshRef = useRef<number | null>(null)
  // Refs so awardStars reads latest values without them in its dep array — prevents cascading
  // re-renders on every star award (session changes on each award, which would
  // otherwise invalidate awardStars and all consumers that close over it).
  const sessionRef = useRef(session)
  sessionRef.current = session
  // Include confirmed awards that have not reached the debounced balance read.
  const pendingBalance = useRef<ElementAmounts>({ ...EMPTY_ELEMENTS })
  const balanceRef = useRef(wallet)
  balanceRef.current = wallet
  const walletRefreshRef = useRef(wallet.refresh)
  walletRefreshRef.current = wallet.refresh

  const scheduleRefresh = useCallback(() => {
    if (pendingRefreshRef.current !== null) {
      window.clearTimeout(pendingRefreshRef.current)
    }
    pendingRefreshRef.current = window.setTimeout(() => {
      void walletRefreshRef.current().catch(error => console.error('[wallet] refresh failed', error))
      pendingRefreshRef.current = null
    }, 600)
  }, [])

  const awardStars = useCallback<StarHudContextValue['awardStars']>(
    async (color, amount, opts) => {
      const bonus = Math.max(0, Math.floor(opts?.bonus ?? 0))
      const safeAmount = Math.max(0, Math.floor(amount))
      const total = safeAmount + bonus
      if (!owner || ownerRef.current !== owner || !Number.isSafeInteger(total) || total <= 0) return false
      const result = await recordPracticeReward(COLOR_TO_SOURCE[color], total, opts?.operationId)
      if (ownerRef.current !== owner) return false
      if (result !== 'added') {
        scheduleRefresh()
        if (result === 'failed') setAwardError(n => n + 1)
        return false
      }

      const totals = { ...sessionRef.current, [color]: sessionRef.current[color] + total }
      sessionRef.current = totals
      setSession(totals)
      pendingBalance.current[color] += total
      scheduleRefresh()
      const current = balanceRef.current
      const nextTotalBalance = current.balancesByColor[color] + pendingBalance.current[color]
      if (!opts?.silent) {
        if (!opts?.soundOnly) {
          const ev: BurstEvent = {
            id: ++burstIdSeq,
            color,
            amount: safeAmount,
            bonus: bonus > 0 ? bonus : undefined,
            bonusLabel: opts?.bonusLabel,
            sessionTotal: totals[color],
            total: nextTotalBalance,
            origin: opts?.origin,
          }
          setBursts(prev => [...prev, ev])
        }
        try { playStarEarn(color, total, bonus) } catch { /* Sound is optional. */ }
      }
      return true
    },
    [recordPracticeReward, scheduleRefresh, owner],
  )

  const consumeBurst = useCallback((id: number) => {
    setBursts(prev => prev.filter(b => b.id !== id))
  }, [])

  useEffect(() => {
    pendingBalance.current = { ...EMPTY_ELEMENTS }
  }, [owner, wallet.yellowBalance, wallet.redBalance, wallet.blueBalance, wallet.cloudBalance])

  useEffect(() => () => {
    if (pendingRefreshRef.current !== null) window.clearTimeout(pendingRefreshRef.current)
  }, [owner])

  useEffect(() => {
    if (!awardError) return
    const timer = window.setTimeout(() => setAwardError(0), 4500)
    return () => window.clearTimeout(timer)
  }, [awardError])

  const value = useMemo<StarHudContextValue>(() => ({
    balanceUnavailable: Boolean(wallet.error),
    yellowBalance: wallet.yellowBalance,
    redBalance: wallet.redBalance,
    blueBalance: wallet.blueBalance,
    cloudBalance: wallet.cloudBalance,
    session,
    bursts,
    awardStars,
    consumeBurst,
    refresh: wallet.refresh,
  }), [wallet.error, wallet.yellowBalance, wallet.redBalance, wallet.blueBalance, wallet.cloudBalance, wallet.refresh, session, bursts, awardStars, consumeBurst])

  return (
    <StarHudCtx.Provider value={value}>
      {children}
      {awardError > 0 && (
        <p role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-[200] mx-auto w-fit rounded-full bg-amber-100 px-4 py-2 text-sm font-bold text-amber-950">
          元素到账暂时无法确认，请稍后查看余额。
        </p>
      )}
    </StarHudCtx.Provider>
  )
}
