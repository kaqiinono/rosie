import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { ActivitySession } from '@/components/spirit-pets/ActivitySession'
import { defaults } from '@/lib/spirit-pets/challenge-rules'
import type { Activity, Prompt } from '@/lib/spirit-pets'

const { request, refresh } = vi.hoisted(() => ({ request:vi.fn(), refresh:vi.fn() }))
vi.mock('@/lib/spirit-pets/request', () => ({ spiritRequest: request }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), useAuth: () => ({ user:{ id:'child' } }),
}))
vi.mock('@rosie/ui', async original => ({
  ...await original<typeof import('@rosie/ui')>(), PageShell:({ children }:{ children:ReactNode }) => children,
}))
vi.mock('@rosie/spirit-pets', () => ({ SpiritSprite:() => null }))
vi.mock('@/components/spirit-pets/Celebrations', () => ({ PendingEvolution:() => null }))
vi.mock('@/hooks/useSpiritPets', () => ({
  useSpiritPets: () => ({ state:{ pets:{}, preferences:{ mode:'off' }, day:'2027-01-01' }, refresh }),
}))

const first: Prompt = {
  subject:'english', kind:'word', label:'F · 扩展填空', prompt:'Read a ______.',
  english:{ type:'F', letters:['k','a','o','b'] }, choices:['chair','book','room'],
}
const second: Prompt = {
  subject:'english', kind:'word', label:'E · 课文语境填空', prompt:'Open the ______.',
  english:{ type:'E', letters:['r','o','d','n'] }, choices:['door','road','car'],
}
const run: Activity = {
  id:'round', day:'2027-01-01', mode:'challenge', subject:'english', total:2, position:0,
  finished:false, score:0, gain:0, helped:false, deck:[first,second], results:[],
}

it('keeps a tile draft across mode and hint changes, retries one submission, waits for corrections and advances on success', async () => {
  let offline = true
  const result = { ...run, position:1, results:[{ ok:false, helped:true }], deck:[{ ...first, answer:'book' },second] }
  request.mockImplementation(async (_user, _path, payload) => {
    if (payload.verb === 'read') return { rules:defaults() }
    if (payload.verb === 'start') return structuredClone(run)
    if (payload.verb === 'hint') return { ...run, helped:true, deck:[{ ...first,hint:'开头是 b' },second] }
    if (payload.verb === 'favorite') return { ...result, deck:[{ ...result.deck[0],favorite:true },second] }
    if (offline) { offline = false; throw new Error('网络中断') }
    if (payload.slot === 0) return structuredClone(result)
    return { ...result, position:2, finished:true, score:1, results:[...result.results,{ ok:true,helped:false }] }
  })
  render(<ActivitySession mode="challenge" />)
  const user = userEvent.setup()
  const tap = async (name: string | RegExp) => user.click(await screen.findByRole('button',{ name }))
  await tap(/英语.*题/)
  const submit = await screen.findByRole('button',{ name:'提交答案' },{ timeout:4000 })
  expect(submit).toBeDisabled()
  expect(screen.queryByText('book')).not.toBeInTheDocument()
  await tap('b')
  await tap('o')
  await user.click(screen.getByRole('radio',{ name:'选词' }))
  expect(screen.getByRole('button',{ name:'book' })).toBeVisible()
  await user.click(screen.getByRole('radio',{ name:'拼写' }))
  await tap('给我提示')
  await screen.findByText('开头是 b')
  await tap('o')
  await tap('k')
  await tap('撤回')
  await tap('a')
  await tap('提交答案')
  await tap('重新提交答案')
  expect(await screen.findByText('正确答案')).toBeVisible()
  expect(screen.getByText('你的答案').nextElementSibling).toHaveTextContent('booa')
  expect(screen.getByText('正确答案').nextElementSibling).toHaveTextContent('book')
  await tap('收藏本题')
  expect(await screen.findByText('已收藏')).toBeVisible()
  await tap('下一题')
  expect(await screen.findByText('Open the ______.')).toBeVisible()
  expect(screen.getByRole('button',{ name:'提交答案' })).toBeDisabled()
  await user.click(screen.getByRole('radio',{ name:'选词' }))
  await tap('door')
  expect(await screen.findByText(/答对啦/)).toBeVisible()
  await waitFor(() => expect(screen.getByText('挑战完成！')).toBeVisible())
  const answers = request.mock.calls.map(call => call[2]).filter(item => item.verb === 'answer')
  expect(answers.map(a => [a.slot,a.answer])).toEqual([[0,'booa'],[0,'booa'],[1,'door']])
})
