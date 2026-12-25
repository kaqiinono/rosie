import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Theme } from '@rosie/ui/themes'
import { FoodBag, FoodShop, foodCodes, flavors, groupFood, nutrition, type Food } from '@rosie/spirit-pets'

const foods: Food[] = foodCodes.map((sku, index) => ({
  sku, title: flavors[sku].name, price: [0,5,10,15,20,30,50,60,150][index], active: true, version: 1,
}))

describe('灵宠食物', () => {
  it('展示九款食物与五种品质，购买时使用各自的商品编号', async () => {
    const user = userEvent.setup()
    const select = vi.fn()
    render(<Theme><FoodShop products={foods} stock={{}} disabled={false} claimed={false} free shopping select={select} /></Theme>)
    expect(screen.getAllByRole('article')).toHaveLength(9)
    expect(foodCodes.map(id => nutrition[id])).toEqual([10,15,20,25,30,40,60,20,50])
    expect(foodCodes.map(id => flavors[id].label)).toEqual([
      '普通','普通','精良','精良','稀有','稀有','史诗','史诗','传说',
    ])
    expect(foodCodes.filter(groupFood)).toEqual(['feast','banquet'])
    for (const food of foods) {
      const card = within(screen.getByRole('heading', { name: food.title }).closest('article')!)
      expect(card.getByText(flavors[food.sku].label)).toBeVisible()
      await user.click(card.getByRole('button'))
      expect(select).toHaveBeenLastCalledWith(food)
    }
  })

  it('背包里草莓、奶油蛋糕与仙桃、百花蜜互不混用', async () => {
    const user = userEvent.setup()
    const select = vi.fn()
    const stock = { strawberry: 4, berry: 1, cream_cake: 2, cake: 3 }
    render(<Theme><FoodBag products={foods} stock={stock} disabled={false} select={select} /></Theme>)
    for (const [name, sku] of [
      ['甜甜草莓 × 4','strawberry'],['仙桃 × 1','berry'],['奶油蛋糕 × 2','cream_cake'],['百花蜜 × 3','cake'],
    ]) {
      const card = within(screen.getByText(name).parentElement!)
      await user.click(card.getByRole('button', { name: '给它吃' }))
      expect(select).toHaveBeenLastCalledWith(expect.objectContaining({ sku }))
    }
  })
})
