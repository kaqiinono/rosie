'use client'

import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, refreshSessionStore, supabase } from '@rosie/core'
import type { CalcSession, CalcMode, CalcLevel, VoucherCategory } from '@rosie/core'
import { useTodayStr } from '@rosie/core'
import {
  COLOR_TO_SOURCE, EMPTY_ELEMENTS, SOURCE_TO_COLOR, STAR_COLORS,
  type ElementAmounts, type StarColor, type StarSource,
} from './star-types'

const levelKey = (level: CalcLevel): string =>
  typeof level === 'number' ? String(level) : level

interface SessionRow {
  id: string
  date: string
  started_at: string
  finished_at: string
  count: number
  correct_count: number
  retry_count: number
  wrong_count: number
  challenge_correct: number
  time_spent_sec: number
  mode: CalcMode
  max_streak: number
  top_level: string
  question_times_ms: number[] | null
  question_log: {
    key: string
    ms: number
    ok: boolean
    display?: string
    targetSec?: number | null
    label?: string
    finallyOk?: boolean
  }[] | null
}

function rowToSession(r: SessionRow, coinsEarned: number): CalcSession {
  return {
    id: r.id,
    date: r.date,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
    count: r.count,
    correctCount: r.correct_count,
    retryCount: r.retry_count,
    wrongCount: r.wrong_count,
    challengeCorrect: r.challenge_correct,
    timeSpentSec: r.time_spent_sec,
    coinsEarned,
    mode: r.mode,
    maxStreak: r.max_streak,
    topLevel: r.top_level === 'C' ? 'C' : Number(r.top_level),
    questionTimesMs: r.question_times_ms ?? [],
    questionLog: r.question_log ?? [],
  }
}

interface VoucherPriceRow {
  free: boolean | null
  price_yellow: number | null
  price_red: number | null
  price_blue: number | null
  price_cloud: number | null
}

interface StarSessionRow {
  coins_earned: number
  source: StarSource
  entry_kind: 'legacy' | 'practice' | 'grant' | 'gift'
  ref_id: string | null
  date: string | null
}

export interface RewardTransactionRow {
  id: string
  kind: string
  star: number
  moon: number
  sun: number
  cloud: number
  created_at: string
}

/** Voucher receipts link to calc_vouchers. Only the original price snapshots count. */
export function transactionCosts(row: RewardTransactionRow): ElementAmounts {
  if (row.kind !== 'spend' && row.kind !== 'feed' && row.kind !== 'exchange') return { ...EMPTY_ELEMENTS }
  return { yellow: row.star, red: row.moon, blue: row.sun, cloud: row.cloud }
}

/** Fail the whole fallback on a missing page. Partial totals cannot authorize spending. */
async function fetchWalletRows<T>(userId: string, table: string, columns: string,
  range?: { column: 'created_at' | 'redeemed_at'; start: string; end: string },
): Promise<T[]> {
  const rows: T[] = []
  let total: number | null = null
  for (;;) {
    const offset = rows.length
    let query = supabase.from(table).select(columns, offset ? {} : { count: 'exact' }).eq('user_id', userId)
    if (range) query = query.gte(range.column, range.start).lt(range.column, range.end)
    const { data, error, count } = await query.order('id').range(offset, offset + 499)
    if (error) throw error
    if (!Array.isArray(data)) throw new Error('Wallet rows unavailable')
    total ??= count ?? null
    if (!data.length && total !== null && offset < total) throw new Error('Incomplete wallet rows')
    rows.push(...(data as unknown as T[]))
    if (total === null ? data.length < 500 : rows.length >= total) return rows
  }
}

type ActivityStarRow = StarSessionRow & { id: string; created_at: string }
type ActivityVoucherRow = VoucherPriceRow & { id: string; category: string; redeemed_at: string }

export type ElementActivity = {
  id: string
  time: string
  kind: 'grant' | 'gift' | 'practice' | 'legacy' | 'spend' | 'feed' | 'exchange' | 'voucher' | 'free'
  category?: string
  changes: ElementAmounts
}

export async function loadElementActivity(userId: string, range: { start: string; end: string }) {
  const created = { ...range, column: 'created_at' } as const
  const [stars, vouchers, transactions] = await Promise.all([
    fetchWalletRows<ActivityStarRow>(userId, 'star_sessions', 'id,created_at,date,source,entry_kind,coins_earned,ref_id', created),
    fetchWalletRows<ActivityVoucherRow>(userId, 'calc_vouchers',
      'id,category,free,redeemed_at,price_yellow,price_red,price_blue,price_cloud', { ...range, column: 'redeemed_at' }),
    fetchWalletRows<RewardTransactionRow>(userId, 'reward_transactions', 'id,kind,star,moon,sun,cloud,created_at', created),
  ])
  const entries: ElementActivity[] = []
  for (const row of stars) {
    entries.push({
      id: row.id, kind: row.entry_kind, time: row.created_at,
      changes: { ...EMPTY_ELEMENTS, [SOURCE_TO_COLOR[row.source]]: row.coins_earned },
    })
  }
  for (const row of vouchers) {
    entries.push({
      id: row.id, time: row.redeemed_at, category: row.category, kind: row.free ? 'free' : 'voucher',
      changes: row.free ? { ...EMPTY_ELEMENTS } : {
        yellow: -(row.price_yellow ?? 0), red: -(row.price_red ?? 0),
        blue: -(row.price_blue ?? 0), cloud: -(row.price_cloud ?? 0),
      },
    })
  }
  for (const row of transactions) {
    if (row.kind !== 'feed' && row.kind !== 'spend' && row.kind !== 'exchange') continue
    const changes = transactionCosts(row)
    for (const color of STAR_COLORS) changes[color] = -changes[color]
    entries.push({ id: row.id, kind: row.kind, time: row.created_at, changes })
  }
  return entries.sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
}

type WalletData = {
  /** Detail rows (limit 200) — loaded lazily via loadSessions. */
  sessions: CalcSession[]
  sessionsReady: boolean
  /** The lazy detail fetch failed; don't retry-loop, and don't claim to be loading. */
  sessionsFailed: boolean
  spent: ElementAmounts
  earned: ElementAmounts
  /**
   * Calc coins per YYYY-MM-DD from star_sessions (no calc_sessions join needed).
   * Kept per-date rather than pre-summed for today so a PWA left open across
   * midnight doesn't show yesterday's coins next to a reset question count.
   */
  calcCoinsByDate: [string, number][]
  /** ref_id → coins; used when hydrating session detail rows. */
  coinsBySessionId: [string, number][]
}

const EMPTY_WALLET: WalletData = {
  sessions: [],
  sessionsReady: false,
  sessionsFailed: false,
  spent: { ...EMPTY_ELEMENTS },
  earned: { ...EMPTY_ELEMENTS },
  calcCoinsByDate: [],
  coinsBySessionId: [],
}

interface WalletBalancesRpc {
  earned?: Partial<Record<StarSource, number>>
  spent?: Partial<ElementAmounts>
  calcCoinsByDate?: [string, number][]
  coinsBySessionId?: [string, number][]
}

/** Both paths use the original voucher snapshots, including null prices as zero. */
async function fetchWalletData(userId: string): Promise<WalletData> {
  const rpcResult = await supabase.rpc('star_wallet_balances')
  const b = rpcResult.data as WalletBalancesRpc | null
  if (!rpcResult.error && b?.earned && b.spent && typeof b.spent.cloud === 'number') {
    return {
      sessions: [],
      sessionsReady: false,
      sessionsFailed: false,
      spent: { ...EMPTY_ELEMENTS, ...b.spent },
      earned: {
        yellow: b.earned.calc ?? 0, red: b.earned.english ?? 0,
        blue: b.earned.math ?? 0, cloud: b.earned.chinese ?? 0,
      },
      calcCoinsByDate: (b.calcCoinsByDate ?? []).map(([date, total]) => [String(date), Number(total)]),
      coinsBySessionId: (b.coinsBySessionId ?? []).map(([refId, total]) => [String(refId), Number(total)]),
    }
  }
  if (rpcResult.error) {
    console.error('[wallet] star_wallet_balances RPC unavailable, falling back to row fetch', rpcResult.error)
  }

  const [voucherRows, starRows, transactions] = await Promise.all([
    fetchWalletRows<VoucherPriceRow>(userId, 'calc_vouchers', 'free,price_yellow,price_red,price_blue,price_cloud'),
    fetchWalletRows<StarSessionRow>(userId, 'star_sessions', 'coins_earned,source,entry_kind,ref_id,date'),
    fetchWalletRows<RewardTransactionRow>(userId, 'reward_transactions', 'id,kind,star,moon,sun,cloud,created_at'),
  ])
  const spent = { ...EMPTY_ELEMENTS }
  for (const voucher of voucherRows) {
    if (voucher.free === true) continue
    spent.yellow += voucher.price_yellow ?? 0
    spent.red += voucher.price_red ?? 0
    spent.blue += voucher.price_blue ?? 0
    spent.cloud += voucher.price_cloud ?? 0
  }
  for (const transaction of transactions) {
    const costs = transactionCosts(transaction)
    for (const color of STAR_COLORS) spent[color] += costs[color]
  }
  const earned = { ...EMPTY_ELEMENTS }
  const calcCoinsByDate = new Map<string, number>()
  const coinsBySessionId = new Map<string, number>()
  for (const r of starRows) {
    const amt = r.coins_earned
    earned[SOURCE_TO_COLOR[r.source]] += amt
    if (r.source !== 'calc') continue
    if (r.ref_id) coinsBySessionId.set(r.ref_id, (coinsBySessionId.get(r.ref_id) ?? 0) + amt)
    if (r.date && amt > 0 && (r.entry_kind === 'practice' || r.entry_kind === 'legacy')) {
      calcCoinsByDate.set(r.date, (calcCoinsByDate.get(r.date) ?? 0) + amt)
    }
  }

  return {
    sessions: [],
    sessionsReady: false,
    sessionsFailed: false,
    spent,
    earned,
    calcCoinsByDate: [...calcCoinsByDate.entries()],
    coinsBySessionId: [...coinsBySessionId.entries()],
  }
}

const sessionsInflight = new Map<string, Promise<void>>()

export async function loadWalletSessions(userId: string, force = false): Promise<void> {
  const existing = calcWalletStore.getSessionData(userId)
  if (!force && (existing?.sessionsReady || existing?.sessionsFailed)) return

  const inflight = sessionsInflight.get(userId)
  if (inflight) return inflight

  const promise = (async () => {
    let sessions: CalcSession[] = []
    let failed = false
    try {
      const { data: sessionRows, error: sessErr } = await supabase
        .from('calc_sessions')
        .select(
          'id,date,started_at,finished_at,count,correct_count,retry_count,wrong_count,challenge_correct,time_spent_sec,mode,max_streak,top_level,question_times_ms,question_log',
        )
        .eq('user_id', userId)
        .order('finished_at', { ascending: false })
        .limit(200)
      if (sessErr) throw sessErr

      const coinsMap = new Map(calcWalletStore.getSessionData(userId)?.coinsBySessionId ?? [])
      sessions = (sessionRows ?? []).map((r) => {
        const row = r as SessionRow
        return rowToSession(row, coinsMap.get(row.id) ?? 0)
      })
    } catch (err) {
      // Settle either way — leaving `sessionsReady` false would pin consumers in
      // `isLoading` forever, since nothing re-triggers the effect.
      console.error('[wallet] calc_sessions fetch failed', err)
      failed = true
    }
    calcWalletStore.patchSessionData(userId, (prev) => ({
      ...prev,
      sessions: failed ? prev.sessions : sessions,
      sessionsReady: !failed,
      sessionsFailed: failed,
    }))
  })().finally(() => {
    sessionsInflight.delete(userId)
  })

  sessionsInflight.set(userId, promise)
  return promise
}

/**
 * Minimal history used while allocating a new adaptive calc session.
 *
 * Session preparation inspects each question's source key / correctness. The most
 * recent row's aggregate timing is also used by the completion comparison.
 * Keeping this separate from `loadWalletSessions` avoids downloading report-only
 * identity, level, streak, and reward fields before the first question.
 */
export async function loadCalcProgressionSessions(userId: string): Promise<CalcSession[]> {
  const { data, error } = await supabase
    .from('calc_sessions')
    .select('finished_at,count,time_spent_sec,question_times_ms,question_log')
    .eq('user_id', userId)
    .order('finished_at', { ascending: false })
    .limit(50)
  if (error) {
    console.warn('[wallet] calc progression history unavailable', error)
    return []
  }

  return ((data ?? []) as Pick<
    SessionRow,
    'finished_at' | 'count' | 'time_spent_sec' | 'question_times_ms' | 'question_log'
  >[]).map((row) => ({
    date: '',
    startedAt: '',
    finishedAt: row.finished_at,
    count: row.count,
    correctCount: 0,
    retryCount: 0,
    wrongCount: 0,
    challengeCorrect: 0,
    timeSpentSec: row.time_spent_sec,
    coinsEarned: 0,
    mode: 'daily',
    maxStreak: 0,
    topLevel: 1,
    questionTimesMs: row.question_times_ms ?? [],
    questionLog: row.question_log ?? [],
  }))
}

export const calcWalletStore = createUserSessionStore<WalletData>('calc_wallet', {
  fetch: fetchWalletData,
  empty: EMPTY_WALLET,
})

export type UseCalcWalletOptions = {
  /** Load recent calc_sessions detail (report / session / calc home). Default false. */
  loadSessions?: boolean
}

export function useCalcWallet(user: User | null, options: UseCalcWalletOptions = {}) {
  const loadSessions = options.loadSessions === true
  const { data: wallet, isLoading, error } = calcWalletStore.useSessionData(user)

  useEffect(() => {
    // Wait until balance slot is ready so ensureLoaded replace can't wipe sessions.
    if (!user || !loadSessions || isLoading || error || wallet.sessionsReady || wallet.sessionsFailed) return
    void loadWalletSessions(user.id)
  }, [user, loadSessions, isLoading, error, wallet.sessionsReady, wallet.sessionsFailed])

  const refresh = useCallback(async () => {
    if (!user) return
    calcWalletStore.invalidate(user.id)
    try {
      await calcWalletStore.ensureLoaded(user.id)
    } catch (err) {
      // recordSession awaits this; a wallet refetch failure must not fail the session.
      console.error('[wallet] refresh failed', err)
      return
    }
    // force: the caller just invalidated, so a previously-ready (or failed) slot
    // must be re-fetched rather than short-circuited.
    if (loadSessions) await loadWalletSessions(user.id, true)
  }, [user, loadSessions])

  const balancesByColor = useMemo(() => {
    const balances = { ...EMPTY_ELEMENTS }
    for (const key of STAR_COLORS) balances[key] = Math.max(0, wallet.earned[key] - wallet.spent[key])
    return balances
  }, [wallet.earned, wallet.spent])

  // Reuse an uncertain receipt until this exact request is acknowledged.
  const pendingSpends = useRef(new Map<string, string>())
  const spendElements = useCallback(async (color: StarColor, amount: number) => {
    if (!user || error || isLoading || !Number.isSafeInteger(amount) || amount < 1) return false
    const key = JSON.stringify([user.id, color, amount])
    const operation = pendingSpends.current.get(key) ?? crypto.randomUUID()
    pendingSpends.current.set(key, operation)
    try {
      const result = await supabase.rpc('spend_learning_elements', {
        p_operation: operation, p_source: COLOR_TO_SOURCE[color], p_amount: amount,
      })
      if (result.error) {
        if (result.status >= 400 && result.status < 500) pendingSpends.current.delete(key)
        throw result.error
      }
      pendingSpends.current.delete(key)
      return true
    } catch (cause) {
      console.error('[wallet] debit unavailable', cause)
      return false
    } finally {
      await refresh()
    }
  }, [user, error, isLoading, refresh])

  const today = useTodayStr()
  const todaySessions = useMemo(
    () => wallet.sessions.filter(s => s.date === today),
    [today, wallet.sessions],
  )

  const todayQuestionsDone = useMemo(
    () =>
      todaySessions.reduce(
        (sum, s) => sum + s.correctCount + s.retryCount + s.wrongCount,
        0,
      ),
    [todaySessions],
  )

  const todayCorrect = useMemo(
    () => todaySessions.reduce((sum, s) => sum + s.correctCount + s.retryCount, 0),
    [todaySessions],
  )

  const recordSession = useCallback(
    async (session: Omit<CalcSession, 'id'>, sessionId: string) => {
      if (!user || !sessionId) throw new Error('无法确认本次口算记录。')
      const sessionRow = {
        id: sessionId,
        user_id: user.id,
        date: session.date,
        started_at: session.startedAt,
        finished_at: session.finishedAt,
        count: session.count,
        correct_count: session.correctCount,
        retry_count: session.retryCount,
        wrong_count: session.wrongCount,
        challenge_correct: session.challengeCorrect,
        time_spent_sec: session.timeSpentSec,
        mode: session.mode,
        max_streak: session.maxStreak,
        top_level: levelKey(session.topLevel as CalcLevel),
        question_times_ms: session.questionTimesMs ?? [],
        question_log: session.questionLog ?? [],
      }
      const { error } = await supabase.rpc('record_calc_session_reward', {
        p_session: sessionRow,
        p_coins: session.coinsEarned,
      })
      if (error) throw error
      await Promise.allSettled([
        refreshSessionStore('calc_session_summaries', user.id),
        refreshSessionStore('calc_sessions_today', user.id),
        refresh(),
      ])
    },
    [user, refresh],
  )

  // Historical callers notify us after a confirmed redemption. Its snapshot
  // is authoritative, so never infer the debit from a category's current price.
  const spendVoucher = useCallback((_category: VoucherCategory) => refresh(), [refresh])
  const todayCoinsEarned = wallet.calcCoinsByDate.find(([date]) => date === today)?.[1] ?? 0

  return {
    sessions: wallet.sessions,
    sessionsReady: wallet.sessionsReady,
    sessionsFailed: wallet.sessionsFailed || (loadSessions && Boolean(error)),
    balancesByColor,
    balance: balancesByColor.yellow,
    yellowBalance: balancesByColor.yellow,
    redBalance: balancesByColor.red,
    blueBalance: balancesByColor.blue,
    cloudBalance: balancesByColor.cloud,
    earnedByColor: wallet.earned,
    spentByColor: wallet.spent,
    yellowEarnedTotal: wallet.earned.yellow,
    redEarned: wallet.earned.red,
    blueEarned: wallet.earned.blue,
    cloudEarned: wallet.earned.cloud,
    yellowSpent: wallet.spent.yellow,
    redSpent: wallet.spent.red,
    blueSpent: wallet.spent.blue,
    cloudSpent: wallet.spent.cloud,
    spendElements,
    todayQuestionsDone,
    todayCorrect,
    todayCoinsEarned,
    recordSession,
    spendVoucher,
    refresh,
    error,
    isLoading: isLoading || (!error && loadSessions && !wallet.sessionsReady && !wallet.sessionsFailed),
  }
}
