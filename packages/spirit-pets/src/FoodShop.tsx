'use client'

import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { FoodArt, FoodGrade, flavors, groupFood, type Food, type FoodId } from './FoodArt'
import { ShopIcon } from './ShopIcon'

type Props = {
  products: Food[]
  stock: Partial<Record<FoodId, number>>
  select: (food: Food) => void
  disabled: boolean
}

export function FoodShop({ products, stock, select, disabled, claimed, free, shopping, claiming }: Props & {
  free: boolean; shopping: boolean; claimed: boolean; claiming?: boolean
}) {
  return <div className="@container grid min-w-0 grid-cols-2 gap-3 md:grid-cols-4">
    {products.filter(p => p.active).map(p => {
      const apple = p.sku === 'apple'
      const inventory = <p className="text-[13px] font-bold text-teal-800">背包里有 {stock[p.sku] ?? 0} 份</p>
      if (apple) return (
        <StickerCard key={p.sku} as="article" size="sm" tone={flavors.apple.tone}
          className="col-span-full grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 @[20rem]:gap-2 sm:gap-4">
          <div className="w-12 @[20rem]:w-16 @[22rem]:w-20">
            <FoodArt id={p.sku} size={80} />
          </div>
          <div className="grid min-w-0 gap-1">
            <div className="flex flex-wrap items-center gap-1">
              <h3 className="text-lg leading-tight font-black">{p.title}</h3>
              <FoodGrade id={p.sku} />
            </div>
            <p className="text-text-secondary text-[13px] text-balance">{flavors.apple.effect} · 每天一份，可以攒着用</p>
            {inventory}
          </div>
          <Button size="3" color="jade" loading={claiming} disabled={disabled || claimed || !free}
            onClick={() => select(p)}>
            {claimed ? '今天已领取' : free ? '免费领取' : '领取已关闭'}
          </Button>
        </StickerCard>
      )
      return <StickerCard key={p.sku} as="article" size="sm" tone={flavors[p.sku].tone}
        className="@container flex min-w-0 flex-col gap-2">
        <div className="grid justify-items-center gap-1 text-center">
          <FoodGrade id={p.sku} />
          <FoodArt id={p.sku} size={96} />
          <h3 className="text-lg font-black">{p.title}</h3>
          <p className="text-text-secondary text-sm text-balance">{flavors[p.sku].effect}</p>
        </div>
        <div className="mt-auto grid grid-cols-1 gap-3 text-center">
          {inventory}
          <Button size="3" color="amber" disabled={disabled || !shopping} onClick={() => select(p)}>
            {shopping ? <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="hidden @[8rem]:inline-flex"><ShopIcon name="coin" size={20} /></span>
              {p.price} 币购买
            </span> : <span className="text-sm whitespace-nowrap">{p.price} 币 · 已关闭</span>}
          </Button>
        </div>
      </StickerCard>
    })}
  </div>
}

export function FoodBag({ products, stock, select, disabled }: Props) {
  const owned = products.filter(p => stock[p.sku])
  if (!owned.length) return <StickerCard size="sm" tone="mint" className="flex items-center gap-3">
    <FoodArt id="apple" size={72} /><p>背包还是空的，去小铺看看今天的苹果吧！</p>
  </StickerCard>
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
    {owned.map(p => <StickerCard key={p.sku} size="sm" tone={flavors[p.sku].tone}
      className="grid justify-items-center gap-2 text-center">
      <FoodGrade id={p.sku} />
      <FoodArt id={p.sku} size={84} />
      <strong>{p.title} × {stock[p.sku]}</strong>
      <span className="text-text-secondary text-sm">{flavors[p.sku].effect}</span>
      <Button size="3" disabled={disabled} onClick={() => select(p)}>{groupFood(p.sku) ? '一起聚餐' : '给它吃'}</Button>
    </StickerCard>)}
  </div>
}
