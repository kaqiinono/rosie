import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { subjectNames, type Activity, type Subject } from '@/lib/spirit-pets'
import { prepareDeck, shuffle, type Pool, type Question } from '@/lib/spirit-pets/questions'

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

type SavedActivity = Omit<Activity, 'deck' | 'total'> & { deck: Question[] }

function visible(row: SavedActivity) {
  const { id, subject, mode, day, position, score, gain, finished, helped, results } = row
  return { id, subject, mode, day, position, score, gain, finished, helped, results,
    total: row.deck.length,
    deck: row.deck.map(({ subject, prompt, kind, choices, label, hint, answer, math, calcKind }, i) => ({
      subject, prompt, kind, choices, label, math,
      // Older saved decks predate input metadata. Never send the expression signature or answer.
      calcKind: subject === 'calc' ? calcKind ?? (answer.includes('/') ? 'fraction'
        : answer.includes('…') ? 'remainder' : answer.includes('.') ? 'decimal' : 'int') : undefined,
      hint: helped && i === position ? hint : undefined,
      answer: finished ? answer : undefined,
    })),
  }
}

export async function POST(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return reply({ error: '请联网并确认登录状态。' }, unreachable ? 503 : 401)
  const db = createAdminSupabase()
  const input = await req.json().catch(() => null)
  const invalid = () => reply({ error: '请重新选择题目。' }, 400)
  if (!input || typeof input !== 'object') return invalid()
  const run = async (request: object) => {
    const { data, error } = await db.rpc('spirit_activity', { p_owner: user.id, p_request: request })
    if (error) throw new Error(error.message)
    return data
  }
  try {
    const { verb, id, slot, mode, target } = input
    if (verb === 'start' || verb === 'treasure') {
      const review = mode === 'review'
      if (!review && mode !== 'challenge') return invalid()
      if (target !== undefined && (!review || typeof target !== 'string' || target.length > 400)) return invalid()
      const subjects = Object.keys(subjectNames) as Subject[]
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
        if (!review && subject === 'calc') {
          const { data, error } = await db.from('calc_problem_state')
            .select('signature,status,proficiency,appearanceCount:appearance_count,consecutiveWrong:consecutive_wrong,recentResults:recent_results,needsRemediation:needs_remediation')
            .eq('user_id', user.id).gt('appearance_count', 0)
            .order('updated_at', { ascending: false }).order('signature').limit(500)
          if (error) throw new Error(error.message)
          pool.calcEvidence = data
        }
        const deck = await prepareDeck(pool, subject, review, target)
        if (verb === 'treasure') {
          if (!target || !pool.mistakes.some(m => m.subject === subject && m.target === target && m.mastered)) return invalid()
          return reply({ question: deck[0] ?? null })
        }
        if (deck.length) return reply(visible(await run({ verb, mode, subject, deck, day: pool.day })))
      }
      return reply({ error: review ? '暂时没有可独立复测的原题，去错题本看看吧。'
        : '这科已学题目暂时不够，换一科吧。今天的挑战机会还在。' }, 422)
    }
    if (!['resume','hint','answer'].includes(verb) || typeof id !== 'string' ||
        !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return invalid()
    if (verb !== 'resume' && (!Number.isInteger(slot) || slot < 0 || slot > 9)) return invalid()
    if (verb === 'answer' && (typeof input.answer !== 'string' || !input.answer.trim() || input.answer.length > 160)) {
      return invalid()
    }
    return reply(visible(await run({ verb, id, slot, answer: verb === 'answer' ? input.answer.trim() : undefined })))
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ''
    if (message === 'day_locked') return reply({ error: '今日题单已更新，请返回查看最新进度。' }, 409)
    if (message === 'invalid_answer') return reply({ error: '请填写有效答案。' }, 422)
    return reply({ error: '还没有确认进度，请联网后重试。' }, 503)
  }
}
