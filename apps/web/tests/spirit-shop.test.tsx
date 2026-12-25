import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Theme } from '@rosie/ui/themes'
import { SpiritShop } from '@/components/spirit-pets/SpiritShop'

vi.mock('@rosie/core', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: { id: 'shop-test' } }),
}))
vi.mock('@/hooks/useSpiritPets', () => ({
  useSpiritPets: () => ({
    state: { pets: {}, tomatoes: 24 },
    wallet: { star: 12, moon: 3, sun: 2, cloud: 0 },
  }),
}))
vi.mock('@rosie/rewards', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/rewards')>(),
  useRosieWallet: () => ({
    owner: 'shop-test', busy: false, unknown: false,
    data: {
      balance: 81, earned: 120, spent: 39, weekly: 39, history: [], stock: { berry: 4 },
      rules: { exchange: true, shopping: true, apple: true, weekLimit: 50, goal: null, threshold: null,
        star: true, moon: true, sun: true, cloud: true },
      products: [
        { sku: 'apple', title: '普通苹果', price: 0, active: true, version: 1 },
        { sku: 'berry', title: '甜甜草莓', price: 2, active: true, version: 1 },
      ],
    },
  }),
}))

describe('灵宠小铺', () => {
  it('从钱包查看订单，关闭后仍在背包并恢复焦点', async () => {
    const user = userEvent.setup()
    render(<Theme><SpiritShop /></Theme>)
    const nav = screen.getByRole('group', { name: '小铺栏目' })
    expect(within(nav).getAllByRole('button').map(button => button.textContent))
      .toEqual(['食物小铺', '我的背包', '装扮衣橱'])
    await user.click(within(nav).getByRole('button', { name: '我的背包' }))
    const history = screen.getByRole('button', { name: '订单与明细' })
    await user.click(history)
    const sheet = screen.getByRole('dialog', { name: '订单与明细' })
    expect(sheet).toHaveTextContent('累计兑换 120 币 · 实际消费 39 币')
    expect(sheet).toHaveTextContent('本周已花 39 币 · 每周限额 50 币')
    await user.click(within(sheet).getByRole('button', { name: '关闭' }))
    await waitFor(() => expect(history).toHaveFocus())
    expect(screen.getByText('甜甜草莓 × 4')).toBeVisible()
  })

  it('在换币抽屉查看资源，番茄不能用于兑换', async () => {
    const user = userEvent.setup()
    render(<Theme><SpiritShop /></Theme>)
    expect(screen.queryByText(/番茄/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '换币' }))
    const sheet = screen.getByRole('dialog', { name: '兑换 ROSIE 币' })
    expect(sheet).toHaveTextContent('番茄 24 颗，不能兑换 ROSIE 币')
    expect(within(sheet).getAllByRole('textbox', { name: /兑换数量/ })).toHaveLength(4)
  })
})
