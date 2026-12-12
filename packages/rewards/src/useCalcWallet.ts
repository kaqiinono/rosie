'use client'

import { useCallback, useEffect, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, refreshSessionStore, supabase } from '@rosie/core'
import type { CalcSession, CalcMode, CalcLevel, VoucherCategory } from '@rosie/core'
import { useTodayStr } from '@rosie/core'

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
}

interface StarSessionRow {
  coins_earned: number
  source: 'english' | 'math' | 'calc'
  ref_id: string | null
  date: string | null
}

/** Fail the whole fallback on a missing page. Partial totals cannot authorize spending. */
async function fetchWalletRows<T>(userId: string, table: string, columns: string): Promise<T[]> {
  const rows: T[] = []
  let total: number | null = null
  for (;;) {
    const offset = rows.length
    const { data, error, count } = await supabase.from(table).select(columns, offset ? {} : { count: 'exact' }).eq('user_id', userId)
      .order('id').range(offset, offset + 499)
    if (error) throw error
    if (!Array.isArray(data)) throw new Error('Wallet rows unavailable')
    total ??= count ?? null
    if (!data.length && total !== null && offset < total) throw new Error('Incomplete wallet rows')
    rows.push(...(data as unknown as T[]))
    if (total === null ? data.length < 500 : rows.length >= total) return rows
  }
}

type WalletData = {
  /** Detail rows (limit 200) — loaded lazily via loadSessions. */
  sessions: CalcSession[]
  sessionsReady: boolean
  /** The lazy detail fetch failed; don't retry-loop, and don't claim to be loading. */
  sessionsFailed: boolean
  spent: [number, number, number]
  yellowEarned: number
  redEarned: number
  blueEarned: number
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
  spent: [0, 0, 0],
  yellowEarned: 0,
  redEarned: 0,
  blueEarned: 0,
  calcCoinsByDate: [],
  coinsBySessionId: [],
}

interface WalletBalancesRpc {
  earned?: { calc?: number; english?: number; math?: number }
  spent?: { yellow?: number; red?: number; blue?: number }
  calcCoinsByDate?: [string, number][]
  coinsBySessionId?: [string, number][]
}

/** Both paths use the original voucher snapshots, including null prices as zero. */
async function fetchWalletData(userId: string): Promise<WalletData> {
  const rpcResult = await supabase.rpc('star_wallet_balances')
  const b = rpcResult.data as WalletBalancesRpc | null
  if (!rpcResult.error && b?.earned && b.spent) {
    return {
      sessions: [],
      sessionsReady: false,
      sessionsFailed: false,
      spent: [b.spent.yellow ?? 0, b.spent.red ?? 0, b.spent.blue ?? 0],
      yellowEarned: b.earned?.calc ?? 0,
      redEarned: b.earned?.english ?? 0,
      blueEarned: b.earned?.math ?? 0,
      calcCoinsByDate: (b.calcCoinsByDate ?? []).map(([date, total]) => [String(date), Number(total)]),
      coinsBySessionId: (b.coinsBySessionId ?? []).map(([refId, total]) => [String(refId), Number(total)]),
    }
  }
  if (rpcResult.error) {
    console.error('[wallet] star_wallet_balances RPC unavailable, falling back to row fetch', rpcResult.error)
  }

  const [voucherRows, starRows] = await Promise.all([
    fetchWalletRows<VoucherPriceRow>(userId, 'calc_vouchers', 'free,price_yellow,price_red,price_blue'),
    fetchWalletRows<StarSessionRow>(userId, 'star_sessions', 'coins_earned,source,ref_id,date'),
  ])
  const spent: [number, number, number] = [0, 0, 0]
  for (const voucher of voucherRows) {
    if (voucher.free === true) continue
    spent[0] += voucher.price_yellow ?? 0
    spent[1] += voucher.price_red ?? 0
    spent[2] += voucher.price_blue ?? 0
  }
  let yellowEarned = 0
  let redEarned = 0
  let blueEarned = 0
  const calcCoinsByDate = new Map<string, number>()
  const coinsBySessionId = new Map<string, number>()
  for (const r of starRows) {
    const amt = r.coins_earned ?? 0
    if (r.ref_id) coinsBySessionId.set(r.ref_id, (coinsBySessionId.get(r.ref_id) ?? 0) + amt)
    if (r.source === 'calc') {
      yellowEarned += amt
      if (r.date) calcCoinsByDate.set(r.date, (calcCoinsByDate.get(r.date) ?? 0) + amt)
    } else if (r.source === 'english') {
      redEarned += amt
    } else if (r.source === 'math') {
      blueEarned += amt
    }
  }

  return {
    sessions: [],
    sessionsReady: false,
    sessionsFailed: false,
    spent,
    yellowEarned,
    redEarned,
    blueEarned,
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

  const [yellowSpent, redSpent, blueSpent] = wallet.spent
  const yellowBalance = Math.max(0, wallet.yellowEarned - yellowSpent)
  const redBalance = Math.max(0, wallet.redEarned - redSpent)
  const blueBalance = Math.max(0, wallet.blueEarned - blueSpent)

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
    balance: yellowBalance,
    yellowBalance,
    redBalance,
    blueBalance,
    yellowEarnedTotal: wallet.yellowEarned,
    redEarned: wallet.redEarned,
    blueEarned: wallet.blueEarned,
    yellowSpent,
    redSpent,
    blueSpent,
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
