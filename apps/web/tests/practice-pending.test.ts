import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  AuthProvider,
  useAuth,
  STORAGE_KEYS,
  clearLocalPending,
  clearPendingEverywhere,
  clearTodayPlanSubjectPending,
  countLocalPendingSessions,
  getTodayPlanSyncStatus,
  isChineseFreePracticeScope,
  isPendingUnsynced,
  listTodayPendingBySubject,
  markLocalPendingSynced,
  migrateLegacyPlanPending,
  syncAllLocalPendingToCloud,
  mirrorResolvedPending,
  practicePendingLocalKey,
  readLocalPending,
  todayStr,
  writeLocalPending,
  type PracticePendingEnvelope,
} from '../../../packages/core/src/index'

const { from, upsert, through, patchWeekly } = vi.hoisted(() => ({
  from: vi.fn(), upsert: vi.fn(), through: vi.fn(), patchWeekly: vi.fn(),
}))
vi.mock('../../../packages/core/src/supabase', () => ({ supabase: {
  from,
  auth: {
    onAuthStateChange: (notify: (event: string, session: null) => void) => {
      notify('INITIAL_SESSION', null)
      return { data: { subscription: { unsubscribe: vi.fn() } } }
    },
    getSession: async () => ({ data: { session: { access_token: 'child' } } }),
    signOut: async () => ({ error: null }),
  },
} }))
vi.mock('../../../packages/core/src/weeklyPlanCloudProgress', () => ({ patchWeeklyPlanCloudProgress: patchWeekly }))

const TODAY = todayStr()

function envelope<T>(stash: T, savedAt = new Date().toISOString()): PracticePendingEnvelope<T> {
  return { version: 1, savedAt, date: TODAY, stash }
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  through.mockResolvedValue({ error: null })
  upsert.mockResolvedValue({ error: null })
  const query = { eq: vi.fn().mockReturnThis(), lte: through }
  from.mockReturnValue({ delete: () => query, upsert })
  patchWeekly.mockImplementation(async (_owner, _id, patch) => patch({}) ?? {})
})

describe('practice pending — local envelopes', () => {
  it('retains an unsettled completion across midnight and only clears the submitted revision', async () => {
    const first = { ...envelope({ phase: 'done' }, '2026-01-01T15:55:00.000Z'),
      date: '2026-01-01', awaitingSettlement: true }
    writeLocalPending('u', 'chinese', 'plan', first)
    expect(readLocalPending('u', 'chinese', 'plan', '2026-01-02')).toEqual(first)
    const next = envelope({ phase: 'chars' }, '2026-01-02T01:00:00.000Z')
    writeLocalPending('u', 'chinese', 'plan', next)
    await clearPendingEverywhere('u', 'chinese', 'plan', first.savedAt)
    expect(readLocalPending('u', 'chinese', 'plan')).toEqual(next)
    expect(through).toHaveBeenCalledWith('saved_at', first.savedAt)
  })

  it('a fresh local write is always unsynced until marked', () => {
    const env = envelope({ idx: 1 })
    writeLocalPending('user-1', 'calc', 'daily', env)

    const read = readLocalPending<{ idx: number }>('user-1', 'calc', 'daily')
    expect(read).not.toBeNull()
    expect(isPendingUnsynced(read!)).toBe(true)

    markLocalPendingSynced('user-1', 'calc', 'daily', env.savedAt)
    expect(isPendingUnsynced(readLocalPending('user-1', 'calc', 'daily')!)).toBe(false)

    // Any newer local revision drops back to unsynced.
    writeLocalPending('user-1', 'calc', 'daily', envelope({ idx: 2 }))
    expect(isPendingUnsynced(readLocalPending('user-1', 'calc', 'daily')!)).toBe(true)
  })

  it('discards and removes envelopes from a previous day', () => {
    const key = practicePendingLocalKey('user-1', 'math', 'active-queue')
    localStorage.setItem(
      key,
      JSON.stringify({ version: 1, savedAt: new Date().toISOString(), date: '2020-01-01', stash: {} }),
    )
    expect(readLocalPending('user-1', 'math', 'active-queue')).toBeNull()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('keeps adaptive-plan envelopes across calendar days until settlement', () => {
    const key = practicePendingLocalKey('user-1', 'english_adaptive', 'plan-cross-day')
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        savedAt: '2026-07-09T12:00:00.000Z',
        date: '2026-07-09',
        stash: { phase: 'review' },
      }),
    )

    expect(readLocalPending('user-1', 'english_adaptive', 'plan-cross-day')).not.toBeNull()
    expect(countLocalPendingSessions('user-1')).toEqual({ total: 1, unsynced: 1 })
    expect(getTodayPlanSyncStatus('user-1').english).toBe('unsynced')
  })

  it('counts same-day pending sessions and their unsynced subset', () => {
    const a = envelope({ n: 1 })
    const b = envelope({ n: 2 })
    writeLocalPending('user-1', 'calc', 'daily', a)
    writeLocalPending('user-1', 'chinese', 'g1b|u=1', b)
    markLocalPendingSynced('user-1', 'calc', 'daily', a.savedAt)

    expect(countLocalPendingSessions('user-1')).toEqual({ total: 2, unsynced: 1 })
  })

  it('maps kinds onto today-plan subjects, english aggregating weekly + adaptive', () => {
    const adaptive = envelope({ n: 1 })
    writeLocalPending('user-1', 'english_adaptive', 'plan-1', adaptive)
    markLocalPendingSynced('user-1', 'english_adaptive', 'plan-1', adaptive.savedAt)
    writeLocalPending('user-1', 'english_weekly', 'plan-2', envelope({ n: 2 }))
    writeLocalPending('user-1', 'math', 'active-queue', envelope({ n: 3 }))

    const status = getTodayPlanSyncStatus('user-1')
    // One english slot is synced and one is not — the card must warn.
    expect(status.english).toBe('unsynced')
    expect(status.math).toBe('unsynced')
    expect(status.calc).toBe('none')
    expect(status.chinese).toBe('none')
  })

  it('counts early Shanghai morning drafts whose UTC date is yesterday', () => {
    const earlyMorning = new Date(`${TODAY}T07:30:00+08:00`).toISOString()
    localStorage.setItem('weekly_session_plan-9', JSON.stringify({ savedAt: earlyMorning }))

    migrateLegacyPlanPending('user-1', 'english_weekly', ['plan-9'])
    expect(countLocalPendingSessions('user-1')).toEqual({ total: 1, unsynced: 1 })
    expect(getTodayPlanSyncStatus('user-1').english).toBe('unsynced')
  })

  it('mirroring a resolved snapshot keeps its synced state', () => {
    const cloudWinner = { ...envelope({ n: 1 }) }
    mirrorResolvedPending('user-1', 'calc', 'daily', { ...cloudWinner, syncedAt: cloudWinner.savedAt })
    expect(countLocalPendingSessions('user-1')).toEqual({ total: 1, unsynced: 0 })

    const localOnly = envelope({ n: 2 })
    mirrorResolvedPending('user-1', 'math', 'active-queue', localOnly)
    expect(countLocalPendingSessions('user-1')).toEqual({ total: 2, unsynced: 1 })
  })

  it('clearing an english_weekly scope removes the legacy stash and marker too', () => {
    writeLocalPending('user-1', 'english_weekly', 'plan-3', envelope({ n: 1 }))
    localStorage.setItem('weekly_session_plan-3', JSON.stringify({ savedAt: new Date().toISOString() }))
    localStorage.setItem('weekly_session_synced_plan-3', new Date().toISOString())

    migrateLegacyPlanPending('user-1', 'english_weekly', ['plan-3'])
    clearLocalPending('user-1', 'english_weekly', 'plan-3')

    expect(localStorage.getItem(practicePendingLocalKey('user-1', 'english_weekly', 'plan-3'))).toBeNull()
    expect(localStorage.getItem('weekly_session_plan-3')).toBeNull()
    expect(localStorage.getItem('weekly_session_synced_plan-3')).toBeNull()
    expect(countLocalPendingSessions('user-1')).toEqual({ total: 0, unsynced: 0 })
  })
})

describe('clearTodayPlanSubjectPending — local', () => {
  it('clears only the requested subject and leaves others', async () => {
    writeLocalPending('user-1', 'calc', 'daily', envelope({ n: 1 }))
    writeLocalPending('user-1', 'math', 'active-queue', envelope({ n: 2 }))
    writeLocalPending('user-1', 'chinese', 'g1b|u=1|p=plan', envelope({ n: 3 }))

    const result = await clearTodayPlanSubjectPending('user-1', 'calc')
    expect(result).toEqual({ cleared: 1, failed: 0 })
    expect(getTodayPlanSyncStatus('user-1').calc).toBe('none')
    expect(getTodayPlanSyncStatus('user-1').math).toBe('unsynced')
    expect(getTodayPlanSyncStatus('user-1').chinese).toBe('unsynced')
  })

  it('clears both english adaptive and weekly (incl. legacy stash)', async () => {
    writeLocalPending('user-1', 'english_adaptive', 'plan-a', envelope({ n: 1 }))
    writeLocalPending('user-1', 'english_weekly', 'plan-w', envelope({ n: 2 }))
    localStorage.setItem(
      'weekly_session_plan-legacy',
      JSON.stringify({ savedAt: new Date().toISOString() }),
    )

    migrateLegacyPlanPending('user-1', 'english_weekly', ['plan-legacy'])
    const result = await clearTodayPlanSubjectPending('user-1', 'english')
    expect(result.cleared).toBe(3)
    expect(result.failed).toBe(0)
    expect(getTodayPlanSyncStatus('user-1').english).toBe('none')
    expect(localStorage.getItem('weekly_session_plan-legacy')).toBeNull()
  })

  it('skips chinese free practice scopes', async () => {
    const freeScope = 'g1b|u=1|p=free'
    expect(isChineseFreePracticeScope(freeScope)).toBe(true)
    writeLocalPending('user-1', 'chinese', freeScope, envelope({ n: 1 }))
    writeLocalPending('user-1', 'chinese', 'g1b|u=1|p=plan', envelope({ n: 2 }))

    const result = await clearTodayPlanSubjectPending('user-1', 'chinese')
    expect(result.cleared).toBe(1)
    expect(localStorage.getItem(practicePendingLocalKey('user-1', 'chinese', freeScope))).not.toBeNull()
    expect(getTodayPlanSyncStatus('user-1').chinese).toBe('none')
  })

  it('math today-plan status ignores non-plan scopes', async () => {
    writeLocalPending('user-1', 'math', 'queue:sea', envelope({ n: 1 }))
    expect(getTodayPlanSyncStatus('user-1').math).toBe('none')

    writeLocalPending('user-1', 'math', 'queue:plan', envelope({ n: 2 }))
    expect(getTodayPlanSyncStatus('user-1').math).toBe('unsynced')

    const result = await clearTodayPlanSubjectPending('user-1', 'math')
    expect(result.cleared).toBe(1)
    expect(localStorage.getItem(practicePendingLocalKey('user-1', 'math', 'queue:sea'))).not.toBeNull()
    expect(localStorage.getItem(practicePendingLocalKey('user-1', 'math', 'queue:plan'))).toBeNull()
  })

  it('does not clear non-today envelopes', async () => {
    const key = practicePendingLocalKey('user-1', 'math', 'active-queue')
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        date: '2020-01-01',
        stash: {},
      }),
    )
    const result = await clearTodayPlanSubjectPending('user-1', 'math')
    // Stale envelopes are not "today pending"; leave key alone or let read-path clean —
    // required: cleared === 0 and we must not treat stale as today-plan pending.
    expect(result.cleared).toBe(0)
    expect(getTodayPlanSyncStatus('user-1').math).toBe('none')
  })
})

describe('today plan — confirmed draft resets', () => {
  const savedAt = '2026-12-24T06:00:00.000Z'
  const later = '2026-12-24T06:01:00.000Z'
  const draft = envelope({ answers: [1, 2], idx: 2 }, savedAt)

  function mockBackup(backup: PracticePendingEnvelope) {
    const read = {
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { stash: backup }, error: null }),
    }
    const remove = {
      eq: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: { scope_key: 'daily' }, error: null }),
    }
    from.mockReturnValue({ select: () => read, delete: () => remove })
    return { read, remove }
  }

  it('groups only the owner’s eligible plans and retains cross-day adaptive and unsettled drafts', () => {
    const earlier = { ...draft, date: '2020-01-01' }
    writeLocalPending('u', 'calc', 'daily', earlier)
    writeLocalPending('other', 'calc', 'daily', draft)
    writeLocalPending('u', 'english_weekly', 'week', draft)
    writeLocalPending('u', 'english_adaptive', 'adaptive', earlier)
    writeLocalPending('u', 'math', 'queue:sea', draft)
    writeLocalPending('u', 'chinese', 'g1b|p=free', draft)
    writeLocalPending('u', 'chinese', 'g1b|p=plan', { ...earlier, awaitingSettlement: true })

    const groups = listTodayPendingBySubject('u')
    expect(groups.calc).toEqual([])
    expect(groups.math).toEqual([])
    expect(groups.english.map(item => item.scopeKey).sort()).toEqual(['adaptive', 'week'])
    expect(groups.chinese).toMatchObject([{ scopeKey: 'g1b|p=plan', envelope: { awaitingSettlement: true } }])
    expect(listTodayPendingBySubject(null)).toEqual({ calc: [], math: [], english: [], chinese: [] })
  })

  it.each([savedAt, later])('keeps changed answers saved at %s after the dialog opened', async time => {
    writeLocalPending('u', 'calc', 'daily', draft)
    const confirmed = listTodayPendingBySubject('u').calc
    const changed = envelope({ answers: [1, 2, 3], idx: 3 }, time)
    writeLocalPending('u', 'calc', 'daily', changed)
    expect(await clearTodayPlanSubjectPending('u', 'calc', TODAY, confirmed)).toEqual({ cleared: 0, failed: 1 })
    expect(from).not.toHaveBeenCalled()
    expect(readLocalPending('u', 'calc', 'daily')).toEqual(changed)
  })

  it('deletes the matching revision despite JSONB key order and leaves newly added scopes alone', async () => {
    writeLocalPending('u', 'calc', 'daily', draft)
    const confirmed = listTodayPendingBySubject('u').calc
    writeLocalPending('u', 'calc', 'later', draft)
    const { remove } = mockBackup(envelope({ idx: 2, answers: [1, 2] }, savedAt))
    expect(await clearTodayPlanSubjectPending('u', 'calc', TODAY, confirmed)).toEqual({ cleared: 1, failed: 0 })
    expect(remove.eq).toHaveBeenCalledWith('user_id', 'u')
    expect(remove.eq).toHaveBeenCalledWith('kind', 'calc')
    expect(remove.eq).toHaveBeenCalledWith('scope_key', 'daily')
    expect(remove.eq).toHaveBeenCalledWith('saved_at', savedAt)
    expect(remove.or).toHaveBeenCalledWith(expect.stringContaining('awaitingSettlement'))
    expect(remove.maybeSingle).toHaveBeenCalledTimes(1)
    expect(readLocalPending('u', 'calc', 'daily')).toBeNull()
    expect(readLocalPending('u', 'calc', 'later')).toEqual(draft)
  })

  it.each([
    ['newer', { ...draft, savedAt: later }],
    ['changed at the same time', envelope({ answers: [2, 1], idx: 2 }, savedAt)],
    ['awaiting settlement', { ...draft, awaitingSettlement: true }],
  ] as const)('keeps both copies when the cloud draft is %s', async (_reason, backup) => {
    writeLocalPending('u', 'calc', 'daily', draft)
    const confirmed = listTodayPendingBySubject('u').calc
    const { remove } = mockBackup(backup)
    expect(await clearTodayPlanSubjectPending('u', 'calc', TODAY, confirmed)).toEqual({ cleared: 0, failed: 1 })
    expect(remove.eq).not.toHaveBeenCalled()
    expect(readLocalPending('u', 'calc', 'daily')).toEqual(draft)
  })

  it('protects unsettled work and counts successes separately when a cloud delete loses a race', async () => {
    const finished = { ...draft, awaitingSettlement: true }
    writeLocalPending('u', 'english_adaptive', 'completed', finished)
    writeLocalPending('u', 'english_adaptive', 'changed', draft)
    writeLocalPending('u', 'english_weekly', 'week', draft)
    const confirmed = listTodayPendingBySubject('u').english
    const { read, remove } = mockBackup(draft)
    remove.maybeSingle.mockResolvedValueOnce({ data: null, error: null })
    expect(await clearTodayPlanSubjectPending('u', 'english', TODAY, confirmed)).toEqual({ cleared: 1, failed: 2 })
    expect(read.maybeSingle).toHaveBeenCalledTimes(1)
    expect(readLocalPending('u', 'english_adaptive', 'completed')).toEqual(finished)
    expect(readLocalPending('u', 'english_adaptive', 'changed')).toEqual(draft)
    expect(readLocalPending('u', 'english_weekly', 'week')).toBeNull()
  })

  it('preserves the local revision written during a cloud deletion', async () => {
    writeLocalPending('u', 'calc', 'daily', draft)
    const confirmed = listTodayPendingBySubject('u').calc
    const changed = { ...draft, savedAt: later }
    const { remove } = mockBackup(draft)
    remove.maybeSingle.mockImplementationOnce(async () => {
      writeLocalPending('u', 'calc', 'daily', changed)
      return { data: { scope_key: 'daily' }, error: null }
    })
    expect(await clearTodayPlanSubjectPending('u', 'calc', TODAY, confirmed)).toEqual({ cleared: 0, failed: 1 })
    expect(readLocalPending('u', 'calc', 'daily')).toEqual(changed)
  })
})

describe('practice pending — account and revision boundaries', () => {
  it('resumes, backs up and clears only the chosen account, including identical scope keys', async () => {
    const first = envelope({ idx: 2 })
    const second = envelope({ idx: 5 })
    writeLocalPending('child', 'calc', 'daily', first)
    writeLocalPending('child-2', 'calc', 'daily', second)
    writeLocalPending(null, 'calc', 'daily', envelope({ idx: 8 }))

    expect(readLocalPending(null, 'calc', 'daily')).toBeNull()
    expect(countLocalPendingSessions(null)).toEqual({ total: 0, unsynced: 0 })
    expect(await clearTodayPlanSubjectPending(null, 'calc')).toEqual({ cleared: 0, failed: 0 })
    expect(readLocalPending('child', 'calc', 'daily')).toEqual(first)
    expect(await syncAllLocalPendingToCloud('child')).toMatchObject({ synced: 1, failed: 0 })
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'child', stash: first }), expect.anything())
    expect(getTodayPlanSyncStatus('child-2').calc).toBe('unsynced')
    await clearTodayPlanSubjectPending('child', 'calc')
    expect(through).toHaveBeenCalledWith('saved_at', first.savedAt)
    expect(readLocalPending('child-2', 'calc', 'daily')).toEqual(second)
    expect(readLocalPending('child', 'calc', 'daily')).toBeNull()
  })

  it('retains unsynced work on sign-out while clearing personal selections', async () => {
    const { result, unmount } = renderHook(useAuth, { wrapper: AuthProvider })
    const pending = envelope({ idx: 2 })
    writeLocalPending('child', 'calc', 'daily', pending)
    localStorage.setItem(STORAGE_KEYS.ENGLISH_SEL_STAGE, 'selected')
    sessionStorage.setItem(STORAGE_KEYS.AI_CONVERSATION_ID, 'conversation')
    await act(() => result.current.signOut())
    expect(localStorage.getItem(STORAGE_KEYS.ENGLISH_SEL_STAGE)).toBeNull()
    expect(sessionStorage.getItem(STORAGE_KEYS.AI_CONVERSATION_ID)).toBeNull()
    expect(readLocalPending('child', 'calc', 'daily')).toEqual(pending)
    expect(readLocalPending('other', 'calc', 'daily')).toBeNull()
    unmount()
  })

  it('adopts only old sessions tied to verified plan IDs and never assigns unowned drafts on sign-in', async () => {
    localStorage.setItem('practice-pending:calc:daily', JSON.stringify(envelope({ idx: 2 })))
    localStorage.setItem('practice-pending:english_adaptive:plan-A', JSON.stringify(envelope({ planId: 'plan-A' })))
    localStorage.setItem('weekly_session_plan-B', JSON.stringify({ savedAt: new Date().toISOString() }))
    migrateLegacyPlanPending('alice', 'english_adaptive', ['plan-A'])
    migrateLegacyPlanPending('alice', 'english_weekly', ['plan-A'])
    expect(countLocalPendingSessions('alice')).toEqual({ total: 1, unsynced: 1 })
    expect(readLocalPending('alice', 'calc', 'daily')).toBeNull()
    expect(await syncAllLocalPendingToCloud('bob')).toMatchObject({ synced: 0, failed: 0 })
    expect(upsert).not.toHaveBeenCalled()
    expect(patchWeekly).not.toHaveBeenCalled()
    migrateLegacyPlanPending('bob', 'english_weekly', ['plan-B'])
    expect(countLocalPendingSessions('bob')).toEqual({ total: 1, unsynced: 1 })
    expect(localStorage.getItem('practice-pending:calc:daily')).not.toBeNull()
  })

  it('keeps the latest answer when a delayed mirror, receipt or reset arrives', () => {
    const older = envelope({ idx: 1 }, new Date(Date.now() - 60_000).toISOString())
    const newer = envelope({ idx: 2 })
    writeLocalPending('alice', 'math', 'queue:plan', newer)
    mirrorResolvedPending('alice', 'math', 'queue:plan', { ...older, syncedAt: older.savedAt })
    markLocalPendingSynced('alice', 'math', 'queue:plan', older.savedAt)
    clearLocalPending('alice', 'math', 'queue:plan', older.savedAt)
    expect(readLocalPending('alice', 'math', 'queue:plan')).toEqual(newer)
  })

  it('does not acknowledge rejected cloud writes or overwrite a later weekly session', async () => {
    const older = new Date(Date.now() - 60_000).toISOString()
    const newer = { savedAt: new Date().toISOString(), curQ: 3 }
    writeLocalPending('alice', 'calc', 'daily', envelope({ idx: 2 }, older))
    writeLocalPending('alice', 'english_weekly', 'plan-A', envelope({ savedAt: older, curQ: 1 }, older))
    upsert.mockResolvedValueOnce({ error: { code: 'PT409' } })
    patchWeekly.mockImplementation(async (_owner, _id, patch) => patch({ __rosie_session: newer }))
    expect(await syncAllLocalPendingToCloud('alice')).toEqual({ synced: 0, failed: 2, kinds: [] })
    expect(await clearTodayPlanSubjectPending('alice', 'english')).toEqual({ cleared: 0, failed: 1 })
    expect(countLocalPendingSessions('alice')).toEqual({ total: 2, unsynced: 2 })
  })
})
