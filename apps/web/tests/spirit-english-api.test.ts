// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/spirit-pets/activity/route'
import type { Question } from '@/lib/spirit-pets/questions'

const { rpc, upsert } = vi.hoisted(() => ({ rpc:vi.fn(), upsert:vi.fn() }))
vi.mock('@/lib/api-auth', () => {
  const auth = async () => ({ user:{ id:'child' } })
  return { lookupUserFromRequest:auth, lookupUserFromClaims:auth, createAdminSupabase:() => ({
    rpc, from:() => ({ upsert, select:vi.fn().mockReturnThis(), eq:vi.fn().mockReturnThis(), in:async () => ({ data:[] }) }),
  }) }
})

const id = '10000000-0000-4000-8000-000000000001'
const q: Question = {
  subject:'english', kind:'word', key:'cloze:1', prompt:'What ______ is it?', answer:'colour',
  choices:['red','colour','large'], hint:'Starts with c', englishVariants:['color'],
  english:{ type:'F', letters:['l','u','c','o','r','a'], hasVariants:true },
}
const row = { id, day:'2027-01-01', subject:'english', mode:'challenge', position:0,
  deck:[q,{ ...q,key:'cloze:2' }], finished:false, helped:false, results:[] }
async function request(verb: string, extra: object = {}) {
  const res = await POST(new Request('http://localhost/api/spirit-pets/activity',{
    method:'POST', body:JSON.stringify({ id,verb,slot:0,...extra }),
  }))
  expect(res.status).toBe(200)
  return res.json()
}

beforeEach(() => {
  rpc.mockReset()
  upsert.mockResolvedValue({ error:null })
})

it('exposes only current shuffled material, never answer keys, variant lists or unrevealed hints', async () => {
  rpc.mockResolvedValue({ data:row })
  const { deck } = await request('resume')
  expect(deck[0].english.letters).toEqual(q.english!.letters)
  expect(deck[0].choices).toEqual(q.choices)
  for (const item of deck) {
    for (const key of ['key','answer','hint','englishVariants']) expect(item).not.toHaveProperty(key)
  }
  expect(deck[1]).not.toHaveProperty('english')
  expect(deck[1]).not.toHaveProperty('choices')
})

it('only maps real variants from the saved slot before grading a submission', async () => {
  rpc.mockResolvedValue({ data:row })
  await request('answer',{ answer:'color',checkVariant:true })
  expect(rpc.mock.calls[1][1].p_request).toEqual({ verb:'answer',id,slot:0,answer:'colour' })
  await request('answer',{ answer:'cool',checkVariant:true,englishVariants:['cool'] })
  expect(rpc.mock.calls[3][1].p_request.answer).toBe('cool')
})

it('allows correction and favorite on the previous miss without revealing the next answer', async () => {
  rpc.mockResolvedValue({ data:{ ...row, position:1, results:[{ ok:false, helped:false }] } })
  const { deck } = await request('answer',{ answer:'colur' })
  expect(deck[0].answer).toBe('colour')
  expect(deck[1].answer).toBeUndefined()
  expect(rpc).toHaveBeenCalledTimes(1)
  await request('favorite',{ saved:true })
  expect(upsert).toHaveBeenCalledWith({ user_id:'child',subject:'english',target:q.key },{ ignoreDuplicates:true })
})
