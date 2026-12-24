import { NextResponse } from 'next/server'
import { ids } from '@rosie/spirit-pets/growth'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { subjectNames } from '@/lib/spirit-pets'
import { teachingDeck, type Question } from '@/lib/spirit-pets/questions'

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
const empty = () => reply({ error: '这科暂时没有合适的题目。可以换一科，或先去完成练习和巩固。' },422)

function wrongGuess(q: Question) {
  const distractor = q.choices?.find(item => item !== q.answer)
  if (distractor) return distractor
  if (q.kind === 'number') {
    const answer = Number(q.answer)
    const offByOne = answer + (answer > 1 ? -1 : 1)
    return String(offByOne !== answer ? Number(offByOne.toFixed(6)) : 0)
  }
  if (q.subject === 'english') return q.answer.slice(0,-1) + '?'
  if (q.answer.includes('/')) return '把分子和分母交换一下'
  return '只写商，不写余数'
}

export async function POST(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return reply({ error: '请重新登录。' },unreachable ? 503 : 401)
  const db = createAdminSupabase()
  const input = await req.json().catch(() => null)
  const invalid = () => reply({ error: '请重新选择教学内容。' },400)
  if (!input || typeof input !== 'object') return invalid()
  const { pet, mode, subject, count, target, id, answer, slot, note, lines } = input
  let request
  if (input.verb === 'start') {
    if (target !== undefined && (typeof target !== 'string' || !target || target.length > 400 ||
      (subject !== 'math' && subject !== 'chinese') || count !== 1)) return invalid()
    if (!ids.includes(pet) || !['guide','correct','explain'].includes(mode) ||
        typeof subject !== 'string' || !Object.hasOwn(subjectNames,subject) || ![1,2,3].includes(count)) return invalid()
    const { data, error } = await db.rpc('spirit_activity', { p_owner: user.id, p_request: { verb: 'pool' } })
    if (error || !data) return reply({ error: '无法取回已学题目。' },503)
    const deck = await teachingDeck(data,subject as keyof typeof subjectNames,count,input.mistakes === true,target)
    if (!deck.length && target) return reply({ error:'这道题暂时不能教。可以稍后重试，或取消勾选，从已学内容中选题。' },422)
    if (!deck.length) return empty()
    request = { id: crypto.randomUUID(), pet, mode, subject, deck: deck.map(q => {
      if (mode !== 'correct') return q
      return { ...q, guess:wrongGuess(q) }
    }) }
  } else if (input.verb === 'answer') {
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) ||
        ![0,1,2].includes(slot) || typeof answer !== 'string' || !answer.trim() || answer.length > 160 ||
        typeof note !== 'string' || note.length > 240 || !Array.isArray(lines) || lines.length > 60 ||
        lines.some(line => !Array.isArray(line) || !line.length || line.length > 256 ||
          line.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||
            p.x<0 || p.y<0 || p.x>400 || p.y>200))) return invalid()
    const ink = lines.map(line => line.map(({ x,y }: { x: number; y: number }) => ({ x: Math.round(x),y: Math.round(y) })))
    request = { id, answer: answer.trim(), slot, note: note.trim(), lines: ink }
  } else return invalid()
  const { data, error } = await db.rpc('spirit_teach', { p_owner: user.id, p_request: request })
  if (error?.message === 'empty_deck') return empty()
  if (error?.message === 'invalid_answer') return reply({ error: '请检查答案格式。' },422)
  if (error) return reply({ error: '教学记录暂时无法保存，请重试。' },503)
  return reply(data)
}
