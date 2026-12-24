import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { FoodArt, flavors, type Food, type FoodId } from './FoodArt'

type Props = {
  products: Food[]
  stock: Partial<Record<FoodId, number>>
  select: (food: Food) => void
  disabled: boolean
}

export function FoodShop({ products, stock, select, disabled, claimed, free, shopping }: Props & {
  free: boolean; shopping: boolean; claimed: boolean
}) {
  return <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
    {products.filter(p => p.active).map(p => {
      const apple = p.sku === 'apple'
      const label = apple ? claimed ? '今天已领取' : free ? '免费领取' : '领取已关闭'
        : shopping ? '购买' : '购物已关闭'
      return <StickerCard key={p.sku} as="article" size="sm" tone={flavors[p.sku].tone}
        className={apple ? 'col-span-full flex flex-wrap items-center gap-3' : 'grid justify-items-center gap-2 text-center'}>
        <FoodArt id={p.sku} size={apple ? 80 : 112} />
        <div className="flex-1">
          <h3 className="text-lg font-black">{p.title}</h3>
          <p className="text-text-secondary text-sm">{apple ? '每天免费领一份，可以攒起来' : flavors[p.sku].effect}</p>
        </div>
        <Badge size="2" color="teal">背包有 {stock[p.sku] ?? 0} 份</Badge>
        <Button size="3" color={apple ? 'jade' : 'amber'} onClick={() => select(p)}
          disabled={disabled || (apple ? claimed || !free : !shopping)}>
          {!apple && '🪙 ' + p.price + ' · '}{label}
        </Button>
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
      <FoodArt id={p.sku} size={90} />
      <strong>{p.title} × {stock[p.sku]}</strong>
      <Button size="3" disabled={disabled} onClick={() => select(p)}>{p.sku === 'feast' ? '一起聚餐' : '给它吃'}</Button>
    </StickerCard>)}
  </div>
}
