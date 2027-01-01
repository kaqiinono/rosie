import { NextResponse } from 'next/server'
import { challengeFormula } from '@rosie/calc/utils/spirit-questions'
import { createAdminSupabase, lookupUserFromClaims, lookupUserFromRequest } from '@/lib/api-auth'
import { normalizeSpelling } from '@rosie/english/utils/spellingAnswers'
import { hasAnswerFeedback, subjectNames, type Activity, type Subject } from '@/lib/spirit-pets'
import { pricedQuestion } from '@/lib/spirit-pets/challenge-rewards'
import { challengeBank, readSettings } from '@/lib/spirit-pets/challenge-bank'
import { reviewDeck, shuffle, type Pool, type Question } from '@/lib/spirit-pets/questions'

type SavedActivity = Omit<Activity, 'deck' | 'total'> & { deck: Question[] }

function visible(row: SavedActivity, isFavorite?: (key: string) => boolean | undefined) {
  const { id, subject, mode, day, position, score, gain, finished, helped, results } = row
  return { id, subject, mode, day, position, score, gain, finished, helped, results,
    total: row.deck.length,
    deck: row.deck.map(({ subject, prompt, kind, choices, label, hint, answer, math, image, key, sourceBlockId, english }, i) => ({
      subject, prompt, kind, label, math, image,
      choices: !english || i === position ? choices : undefined,
      english: !finished && i === position ? english : undefined,
      favorite: isFavorite?.(key),
      calc: subject === 'calc' && !finished && i === position
        ? challengeFormula(key, prompt, answer, sourceBlockId) : undefined,
      hint: helped && i === position ? hint : undefined,
      answer: finished || (i === position - 1 && results[i]?.ok === false && hasAnswerFeedback(mode, row.deck[i]))
        ? answer : undefined,
    })),
  }
}

export async function POST(req: Request) {
  const started = performance.now()
  const timings: string[] = []
  async function timed<T>(name: string, work: () => Promise<T>) {
    const start = performance.now()
    try {
      return await work()
    } finally {
      timings.push(`${name};dur=${Math.round(performance.now() - start)}`)
    }
  }
  function reply(body: unknown, status = 200) {
    const response = NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
    timings.push(`handler;dur=${Math.round(performance.now() - started)}`)
    response.headers.set('Server-Timing', timings.join(', '))
    return response
  }
  const input = await req.json().catch(() => null)
  const verify = input?.verb === 'answer' ? lookupUserFromClaims : lookupUserFromRequest
  const { user, unreachable } = await timed('auth', async () => await verify(req))
  if (!user) return reply({ error: '请联网并确认登录状态。' }, unreachable ? 503 : 401)
  const db = createAdminSupabase()
  const owner = user.id
  const invalid = () => reply({ error: '请重新选择题目。' }, 400)
  if (!input || typeof input !== 'object') return invalid()
  const run = (request: object) => timed('activity', async () => {
    const { data, error } = await db.rpc('spirit_activity', { p_owner: owner, p_request: request })
    if (error) throw new Error(error.message)
    return data
  })
  const mathFavorite = (q: Question) => q.subject === 'math' && !q.key.startsWith('workbook:')
  async function deckFavorites(row: SavedActivity) {
    const problems = row.deck.filter(mathFavorite).map(q => q.key)
    const targets = row.deck.filter(q => !mathFavorite(q)).map(q => q.key)
    const [math, challenge] = await Promise.all([
      problems.length ? db.from('math_favorites').select('problem_id')
        .eq('user_id',owner).in('problem_id',problems) : null,
      targets.length ? db.from('spirit_challenge_favorites').select('target')
        .eq('user_id',owner).eq('subject',row.subject).in('target',targets) : null,
    ])
    return new Set([
      ...(math?.data ?? []).map(item => item.problem_id),
      ...(challenge?.data ?? []).map(item => item.target),
    ])
  }
  async function openDeck(row: SavedActivity, favorites?: string[]) {
    if (row.finished || row.mode === 'review') return reply(visible(row))
    const saved = favorites ? new Set(favorites) : await timed('favorites', () => deckFavorites(row))
    return reply(visible(row, key => saved.has(key)))
  }
  async function setFavorite(q: Question, saved: boolean) {
    if (mathFavorite(q)) {
      const table = db.from('math_favorites')
      return saved ? table.upsert({ user_id:owner,problem_id:q.key },{ ignoreDuplicates:true })
        : table.delete().eq('user_id',owner).eq('problem_id',q.key)
    }
    const table = db.from('spirit_challenge_favorites')
    return saved ? table.upsert({ user_id:owner,subject:q.subject,target:q.key },{ ignoreDuplicates:true })
      : table.delete().eq('user_id',owner).eq('subject',q.subject).eq('target',q.key)
  }
  try {
    const { verb, id, slot, mode, target } = input
    if (verb === 'start' || verb === 'treasure') {
      const review = mode === 'review'
      if (!review && mode !== 'challenge') return invalid()
      if (target !== undefined && (!review || typeof target !== 'string' || target.length > 400)) return invalid()
      const settings = review ? null : await timed('settings', () => readSettings(db,owner))
      const subjects = (Object.keys(subjectNames) as Subject[]).filter(s => !settings || settings.rules[s].enabled)
      if (settings && Object.hasOwn(subjectNames,input.subject) && !settings.rules[input.subject as Subject].enabled) {
        return reply({ error:'今日题单已更新，请重新选择科目。' },409)
      }
      const candidates = !review && input.subject === 'random' ? shuffle(subjects)
        : review && input.subject === 'all' && !target ? ['all' as const]
        : subjects.filter(s => s === input.subject)
      if (!candidates.length) return invalid()
      if (review && verb === 'start' && input.retry !== undefined) {
        if (typeof input.retry !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.retry)) return invalid()
        const previous: SavedActivity = await run({ verb: 'resume', id: input.retry })
        if (!previous.finished) return invalid()
        const deck = previous.deck.filter((_, i) => !previous.results[i].ok)
        if (!deck.length) return invalid()
        const pool: Pool = await run({ verb: 'pool' })
        return reply(visible(await run({ verb, mode, subject: previous.subject, deck, day: pool.day })))
      }
      const pool: Pool = await run({ verb: 'pool' })
      for (const subject of candidates) {
        let deck: Question[]
        let favorites: string[] | undefined
        if (settings && subject !== 'all') {
          const rule = settings.rules[subject]
          const result = await timed('bank', () => challengeBank(db,owner,subject,rule,pool))
          if (result.deck.length < rule.count) continue
          favorites = result.favorites
          deck = result.deck.map((q,i) => ({ ...pricedQuestion(q,i), scopeRevision:settings.revision ?? undefined }))
        } else {
          deck = await reviewDeck(pool,subject,target)
        }
        if (verb === 'treasure') {
          if (!target || !pool.mistakes.some(m => m.subject === subject && m.target === target && m.mastered)) return invalid()
          return reply({ question: deck[0] ?? null })
        }
        if (deck.length) {
          const row: SavedActivity = await run({ verb, mode, subject, deck, day: pool.day })
          // Another device may already have locked a different subject.
          return await openDeck(row, row.subject === subject ? favorites : undefined)
        }
      }
      return reply({ error: review ? '暂时没有可独立复测的原题，去错题本看看吧。'
        : '范围内不重复的题目暂时不够，请家长调整题量或范围。挑战机会还在。' }, 422)
    }
    if (!['resume','hint','answer','favorite'].includes(verb) || typeof id !== 'string' ||
        !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return invalid()
    if (verb !== 'resume' && (!Number.isInteger(slot) || slot < 0 || slot > 9)) return invalid()
    if (verb === 'answer' && (typeof input.answer !== 'string' || !input.answer.trim() || input.answer.length > 160)) {
      return invalid()
    }
    if (verb === 'favorite') {
      const row: SavedActivity = await run({ verb:'resume',id })
      const q = row.deck[slot]
      if (!q || row.mode === 'review' || typeof input.saved !== 'boolean') return invalid()
      // The server already advanced while the learner is reading the correction.
      const correcting = slot === row.position - 1 && row.results[slot]?.ok === false && hasAnswerFeedback(row.mode, q)
      if (slot !== row.position && !correcting) return invalid()
      const result = await timed('favorites', () => setFavorite(q,input.saved))
      if (result.error) throw result.error
      return reply(visible(row, key => key === q.key ? input.saved : undefined))
    }
    let answer = verb === 'answer' ? input.answer.trim() : undefined
    // Only a possible variant needs an extra lookup. The client never supplies the matching
    // spelling or the allowed aliases. The original RPC still checks the slot and grades it.
    if (answer && input.checkVariant === true) {
      const snapshot: SavedActivity = await run({ verb:'resume',id })
      const q = snapshot.deck[slot]
      if (q?.english && q.englishVariants?.some(w => normalizeSpelling(w) === normalizeSpelling(answer))) {
        answer = q.answer
      }
    }
    const row: SavedActivity = await run({ verb, id, slot, answer })
    if (verb === 'resume') return await openDeck(row)
    return reply(visible(row))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    if (message === 'day_locked') return reply({ error: '今日题单已更新，请返回查看最新进度。' }, 409)
    if (message === 'invalid_answer') return reply({ error: '请填写有效答案。' }, 422)
    return reply({ error: '还没有确认进度，请联网后重试。' }, 503)
  }
}
