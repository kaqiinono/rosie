import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  admin: vi.fn(), createDb: vi.fn(), rpc: vi.fn(), readUnit: vi.fn(), saved: vi.fn(),
}))
vi.mock('@/lib/api-auth', () => ({
  lookupUserFromRequest: async () => ({ user: { id: 'admin-id' } }),
  isAdminRequestUser: mocks.admin,
  createAdminSupabase: mocks.createDb,
}))
vi.mock('@rosie/chinese/unit-summary', () => ({
  readUnitSummary: mocks.readUnit, isTextHeld: () => false,
}))

import { GET, POST } from '@/app/api/chinese/unit-summary/route'

const url = 'https://rosie.test/api/chinese/unit-summary?book=g2a'
const post = (body: object, unit?: number) => POST(new Request(unit ? url + '&unit=' + unit : url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}))
const save = (items: object[], decision = 'approved') => post({ action: 'save', items, decision, note: '' })

async function open(unit: number) {
  const response = await post({ action: 'open' }, unit)
  expect(response.status).toBe(200)
  const data = await response.json()
  expect(data).not.toHaveProperty('ticket')
  return data.items.map(({ key, hash }: { key: string; hash: string }) => ({ unit, key, hash, version: null }))
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.admin.mockReturnValue(true)
  const table = {
    select: () => table, eq: () => table, order: () => table, range: () => table, returns: mocks.saved,
  }
  mocks.createDb.mockReturnValue({ from: () => table, rpc: mocks.rpc })
  mocks.saved.mockResolvedValue({ data: [] })
  mocks.readUnit.mockImplementation((_db, _book, unit) => {
    const key = 'text:u' + unit + '-l1:示例'
    return {
      items: [{ key, label: '示例', section: '会写词', sources: [], blocked: unit === 3 ? '课次冲突' : undefined }],
      inventory: { key: 'inventory:u' + unit, label: '查漏', section: '整单元查漏', sources: [] },
      dictationKeys: new Set([key]), checks: new Map(), archived: [],
    }
  })
  mocks.rpc.mockResolvedValue({ data: { version: 'v2', reviewed_at: '2026-12-13' } })
})

describe('整册审核接口', () => {
  it('普通用户不能读取审核意见或提交审核', async () => {
    mocks.admin.mockReturnValue(false)
    expect((await post({ action: 'open' }, 1)).status).toBe(403)
    expect((await save([])).status).toBe(403)
    expect(mocks.createDb).not.toHaveBeenCalled()
  })

  it('管理员无需密码，多个单元只提交一次，以登录账号作为审核人', async () => {
    const [, first] = await open(1)
    const [, second] = await open(2)
    const response = await save([first, second])
    expect(response.status).toBe(200)
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('save_chinese_unit_reviews', {
      p_book: 'g2a', p_reviewer: 'admin-id', p_decision: 'approved', p_note: '',
      p_items: [first, second].map(item => ({
        unit: item.unit, item_key: item.key, content_hash: item.hash, version: null,
      })),
    })
  })

  it('任一指纹过期、来源阻断、重复条目或非法归档都不会提交', async () => {
    const [inventory, first] = await open(1)
    const [, blocked] = await open(3)
    expect((await save([first, { ...inventory, hash: '0'.repeat(64) }])).status).toBe(409)
    expect((await save([first, blocked])).status).toBe(409)
    expect((await save([first, first])).status).toBe(400)
    expect((await save([inventory], 'archived')).status).toBe(409)
    expect((await save([first], 'revise')).status).toBe(400)
    expect(mocks.rpc).not.toHaveBeenCalled()
    expect((await save([blocked], 'archived')).status).toBe(200)
  })

  it('保留并发审核的版本冲突，学生端不返回已归档词和意见', async () => {
    const [, item] = await open(1)
    mocks.rpc.mockResolvedValueOnce({ error: { code: 'PT409' } })
    expect((await save([item])).status).toBe(409)
    mocks.saved.mockResolvedValue({ data: [{
      item_key: item.key, content_hash: item.hash, decision: 'archived', note: '原题归课有误',
    }] })
    const response = await GET(new Request(url + '&unit=1'))
    expect(await response.json()).toMatchObject({ items: [], held: 1 })
  })
})
