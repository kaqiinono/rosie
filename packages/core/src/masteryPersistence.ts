import { advanceStage, regressStage } from './masteryUtils'
import { createUserSessionStore } from './sessionStore'
import { supabase } from './supabase'
import type { ReviewRecord, WordMasteryInfo, WordMasteryMap } from './type'

type Answer = {
  fields: Record<string, string>
  correct: boolean
  source?: ReviewRecord['source']
  answeredAt?: ReviewRecord['answeredAt']
}

type MasteryRow = {
  correct: number | null
  incorrect: number | null
  last_seen: string | null
  stage: number | null
  next_review_date: string | null
  is_hard: boolean | null
  review_history?: ReviewRecord[]
  updated_at: string | null
}

function fromRow(row: MasteryRow, previous?: WordMasteryInfo): WordMasteryInfo {
  return {
    correct: row.correct ?? previous?.correct ?? 0,
    incorrect: row.incorrect ?? 0,
    lastSeen: row.last_seen ?? '',
    stage: row.stage ?? undefined,
    nextReviewDate: row.next_review_date ?? undefined,
    isHard: row.is_hard ?? undefined,
    reviewHistory: row.review_history ?? previous?.reviewHistory,
  }
}

function applyAnswers(row: MasteryRow | undefined, key: string, day: string, answers: Answer[], history: boolean) {
  const current = row ? fromRow(row) : { correct: 0, incorrect: 0, lastSeen: '' }
  const correct = answers.filter(answer => answer.correct).length
  let next: WordMasteryInfo = current
  if (current.lastSeen < day) {
    if (correct === answers.length) next = advanceStage(current, day, key)
    else if (correct * 2 <= answers.length && answers[0].source !== 'recall') next = regressStage(current, day)
  }
  return {
    correct: current.correct + correct,
    incorrect: current.incorrect + answers.length - correct,
    last_seen: current.lastSeen > day ? current.lastSeen : day,
    stage: next.stage ?? null,
    next_review_date: next.nextReviewDate ?? null,
    is_hard: next.isHard ?? false,
    ...(history && { review_history: [
      ...(row?.review_history ?? []),
      ...answers.map(({ correct, source, answeredAt }) => ({
        date: day, correct, ...(source && { source }), ...(answeredAt && { answeredAt }),
      })),
    ] }),
  }
}

// Some legacy updated_at columns are UTC timestamps without a zone. Keep the
// original value for equality, including microseconds, and always move forward.
function nextTimestamp(raw: string | null | undefined) {
  if (!raw) return new Date().toISOString()
  const previous = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(raw) ? raw : `${raw}Z`)
  if (!Number.isFinite(previous)) throw new Error('Invalid mastery row version')
  return new Date(Math.max(Date.now(), previous + 1)).toISOString()
}

/** Keep the session cache for display. Only fresh rows may supply counters for a write. */
export function createMasteryPersistence(options: {
  storeKey: string
  table: string
  keys: [string, ...string[]]
  keyOf: (fields: Record<string, string>) => string
  history?: boolean
  overlay?: string
}) {
  const { table, keys, keyOf, history = false } = options
  const writes = new Map<string, Promise<void>>()
  const store = createUserSessionStore<WordMasteryMap>(options.storeKey, {
    empty: {},
    async fetch(userId) {
      const result: WordMasteryMap = {}
      for (const source of options.overlay ? [table, options.overlay] : [table]) {
        let total: number | null = null
        for (let offset = 0; ; ) {
          const query = supabase.from(source).select('*', offset ? {} : { count: 'exact' }).eq('user_id', userId)
          for (const column of keys) query.order(column)
          const { data, count, error } = await query.range(offset, offset + 499)
          if (error) throw error
          total ??= count ?? null
          if (!data.length && total !== null && offset < total) throw new Error('Incomplete mastery rows')
          for (const row of data) {
            const key = keyOf(row)
            result[key] = fromRow(row, result[key])
          }
          offset += data.length
          if (total === null ? data.length < 500 : offset >= total) break
        }
      }
      return result
    },
  })

  // Limit concurrent conditional updates. A unique-key collision aborts the whole
  // insert statement, so only that set and confirmed version misses are replayed.
  async function saveBatch(userId: string, day: string, groups: Map<string, Answer[]>) {
    for (let attempt = 0; groups.size && attempt < 4; attempt++) {
      const primary = keys[0]
      const values = [...new Set([...groups.values()].map(group => group[0].fields[primary]))]
      const { data, error } = await supabase.from(table).select('*')
        .eq('user_id', userId).in(primary, values)
      if (error) throw error
      const rows = new Map<string, MasteryRow>(data.map(row => [keyOf(row), row]))
      const inserts: Record<string, unknown>[] = []
      const updates: Promise<void>[] = []
      const saved: WordMasteryMap = {}
      for (const [key, answers] of groups) {
        const row = rows.get(key)
        const identity = { user_id: userId, ...answers[0].fields }
        const changes = { ...applyAnswers(row, key, day, answers, history), updated_at: nextTimestamp(row?.updated_at) }
        if (!row) {
          inserts.push({ ...identity, ...changes })
          continue
        }
        updates.push((async () => {
          const write = supabase.from(table).update(changes).match(identity)
          const guarded = row.updated_at === null ? write.is('updated_at', null) : write.eq('updated_at', row.updated_at)
          const response = await guarded.select().maybeSingle()
          if (response.error) throw response.error
          if (response.data) saved[key] = fromRow(response.data)
        })())
      }
      if (inserts.length) {
        updates.push((async () => {
          const response = await supabase.from(table).insert(inserts).select()
          if (response.error?.code === '23505') return
          if (response.error) throw response.error
          if (response.data.length !== inserts.length) throw new Error('Incomplete mastery insert receipt')
          for (const row of response.data) saved[keyOf(row)] = fromRow(row)
        })())
      }
      const results = await Promise.allSettled(updates)
      for (const key of Object.keys(saved)) groups.delete(key)
      if (Object.keys(saved).length && !options.overlay && store.getSnapshot(userId).status === 'ready') {
        store.patchSessionData(userId, prev => ({ ...prev, ...saved }))
      }
      for (const result of results) if (result.status === 'rejected') throw result.reason
    }
    if (groups.size) throw new Error('掌握度刚刚更新，请重试。')
  }

  function record(userId: string, day: string, answers: Answer[]) {
    if (!answers.length) return Promise.resolve()
    const groups = new Map<string, Answer[]>()
    for (const answer of answers) {
      const key = keyOf(answer.fields)
      const group = groups.get(key)
      // Capture the original answer before queued writes and conflict retries.
      if (group) group.push({ ...answer })
      else groups.set(key, [{ ...answer }])
    }
    const save = async () => {
      await store.ensureLoaded(userId)
      const entries = [...groups]
      for (let i = 0; i < entries.length; i += 8) {
        await saveBatch(userId, day, new Map(entries.slice(i, i + 8)))
      }
      // The overlay is authoritative for shared skills, never copy its totals
      // back into the legacy base table or replace it with the base row.
      if (options.overlay) await store.refreshInBackground(userId)
    }
    const run = (writes.get(userId) ?? Promise.resolve()).then(save, save)
    writes.set(userId, run)
    return run.finally(() => {
      if (writes.get(userId) === run) writes.delete(userId)
    })
  }

  return { store, record }
}
