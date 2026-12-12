'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '@rosie/core'
import { useStarEarning } from './useStarEarning'
import { useCalcWallet } from './useCalcWallet'
import { playStarEarn } from './star-audio'
import type { BurstEvent, StarColor } from './star-types'

interface SessionTotals {
  yellow: number
  red: number
  blue: number
}

interface AwardOptions {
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
  balanceUnavailable: boolean
  /** Confirmed earnings for the signed-in user since page load. */
  session: SessionTotals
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

const COLOR_TO_SOURCE: Record<StarColor, 'english' | 'math' | 'calc'> = {
  red: 'english',
  blue: 'math',
  yellow: 'calc',
}

let burstIdSeq = 0

export function StarHudProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const wallet = useCalcWallet(user)
  const { earnStars } = useStarEarning(user)
  const [session, setSession] = useState<SessionTotals>({ yellow: 0, red: 0, blue: 0 })
  const [bursts, setBursts] = useState<BurstEvent[]>([])
  const [awardError, setAwardError] = useState(0)
  const owner = user?.id
  const ownerRef = useRef(owner)
  const [sessionOwner, setSessionOwner] = useState(owner)
  if (sessionOwner !== owner) {
    setSessionOwner(owner)
    setSession({ yellow: 0, red: 0, blue: 0 })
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
  const pendingBalance = useRef<SessionTotals>({ yellow: 0, red: 0, blue: 0 })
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
      const saved = await earnStars(COLOR_TO_SOURCE[color], total).catch(() => false)
      if (ownerRef.current !== owner) return false
      if (!saved) {
        scheduleRefresh()
        setAwardError(n => n + 1)
        return false
      }

      const totals = { ...sessionRef.current, [color]: sessionRef.current[color] + total }
      sessionRef.current = totals
      setSession(totals)
      pendingBalance.current[color] += total
      scheduleRefresh()
      const current = balanceRef.current
      const nextTotalBalance =
        (color === 'yellow' ? current.yellowBalance
          : color === 'red' ? current.redBalance
            : current.blueBalance) + pendingBalance.current[color]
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
    [earnStars, scheduleRefresh, owner],
  )

  const consumeBurst = useCallback((id: number) => {
    setBursts(prev => prev.filter(b => b.id !== id))
  }, [])

  useEffect(() => {
    pendingBalance.current = { yellow: 0, red: 0, blue: 0 }
  }, [owner, wallet.yellowBalance, wallet.redBalance, wallet.blueBalance])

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
    session,
    bursts,
    awardStars,
    consumeBurst,
    refresh: wallet.refresh,
  }), [wallet.error, wallet.yellowBalance, wallet.redBalance, wallet.blueBalance, wallet.refresh, session, bursts, awardStars, consumeBurst])

  return (
    <StarHudCtx.Provider value={value}>
      {children}
      {awardError > 0 && (
        <p role="status" className="pointer-events-none fixed inset-x-4 bottom-6 z-[200] mx-auto w-fit rounded-full bg-amber-100 px-4 py-2 text-sm font-bold text-amber-950">
          星星到账暂时无法确认，请稍后查看余额。
        </p>
      )}
    </StarHudCtx.Provider>
  )
}
