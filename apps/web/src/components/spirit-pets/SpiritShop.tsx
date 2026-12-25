'use client'

import Link from 'next/link'
import { useRef, useState, type MouseEvent } from 'react'
import { launchConfetti, useAuth } from '@rosie/core'
import { quoteRosieExchange, useRosieWallet, type FoodProduct, type ShopCommand, type ShopReceipt } from '@rosie/rewards'
import { AppDialog, ArrowRightLeft, ChevronRight, LockKeyhole, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress, Spinner } from '@rosie/ui/themes'
import {
  elements, ExchangePanel, flavors, groupFood, FoodArt, FoodBag, FoodInteraction,
  FoodShop, ids, PetTouch, resources, ShopIcon, SpiritAvatar, type MealGuest, type PetId,
} from '@rosie/spirit-pets'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { profileFor, type SpiritModel } from './personal'
import { ParentPin, Quantity } from './ShopControls'
import { Wardrobe } from './Wardrobe'
import { ShopHistory } from './ShopHistory'

type Sheet = 'exchange' | 'bag' | 'buy' | 'eat' | 'meal' | 'touch' | 'receipt' | 'history'
const titles: Record<Sheet,string> = {
  exchange: '兑换 ROSIE 币', bag: '食物背包', buy: '确认购买', eat: '开饭啦',
  meal: '谢谢你的款待！', touch: '摸摸它', receipt: '已放进背包', history: '订单与明细',
}
const tabs = [
  { key: 'food', label: '食物小铺' },
  { key: 'bag', label: '我的背包' },
  { key: 'wardrobe', label: '灵宝阁' },
] as const
type ShopTab = typeof tabs[number]['key']

export function SpiritShop({ initial }: { initial?: PetId }) {
  const model = useSpiritPets()
  const { user } = useAuth()
  return <PageShell tone="mint" backHref="/spirit-pets"
    title={<span className="absolute top-1/2 left-1/2 -translate-1/2 text-xl text-amber-950 max-[22rem]:text-lg">灵宠小铺</span>}
    actions={<Button asChild variant="ghost" color="gray" mx="2">
      <Link href="/setting/spirit-pets"><LockKeyhole aria-hidden size={16} /><span className="py-1.5">家长设置</span></Link>
    </Button>}>
    {user && <ShopPanel key={user.id} model={model} id={initial ?? model.state?.companion ?? 'baize'} layout="shop" />}
  </PageShell>
}

export function ShopPanel({ model, id, layout = 'pet', onSheet }: {
  model: SpiritModel; id: PetId; layout?: 'pet' | 'shop' | 'quick'; onSheet?: (active: boolean) => void
}) {
  const coins = useRosieWallet()
  const { data, owner, busy, unknown } = coins
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [tab, setTab] = useState<ShopTab>('food')
  const [selected, setFood] = useState<FoodProduct>()
  const food = data?.products.find(p => p.sku === selected?.sku)
  const groupMeal = food && groupFood(food.sku)
  const newPrice = selected && food && (selected.version !== food.version || selected.price !== food.price)
  const [pet, setPet] = useState(id)
  const [quantity, setQuantity] = useState(1)
  const [pin, setPin] = useState('')
  const [problem, setProblem] = useState('')
  const [receipt, setReceipt] = useState<ShopReceipt>()
  const trigger = useRef<HTMLElement>(null)
  const { state, wallet } = model
  const guests: MealGuest[] = ids.flatMap(key => {
    const { nick, stage, profile } = profileFor(state, key)
    return profile ? [{ id: key, stage, nick, outfit: profile.outfit }] : []
  })
  const { nick, stage, profile } = profileFor(state, id)
  const guest = guests.find(g => g.id === pet) ?? guests[0]
  const shopHref = '/spirit-pets/shop?pet=' + id
  const shop = layout === 'shop'
  const compact = layout === 'quick'
  const disabled = !!coins.error || unknown || busy || !state
  const unavailable = disabled || !!model.error || model.loading || model.busy
  const stock = food && data ? data.stock[food.sku] ?? 0 : 0
  const cost = (food?.price ?? 0) * quantity
  const remaining = data && data.rules.weekLimit !== null ? Math.max(0, data.rules.weekLimit - data.weekly) : null
  const permission = data && data.rules.threshold !== null && cost >= data.rules.threshold
  function remember(e?: MouseEvent<HTMLElement>) {
    if (!sheet) trigger.current = e?.currentTarget ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  }
  function open(next: Sheet | null, e?: MouseEvent<HTMLElement>) {
    if (busy) return
    remember(e)
    onSheet?.(next !== null)
    setSheet(next)
    setProblem('')
    setPin('')
    setQuantity(1)
  }
  function offer(item: FoodProduct) {
    setFood(item)
    setPet(id)
    open('eat')
  }
  function purchase(item: FoodProduct) {
    setFood(item)
    if (item.sku === 'apple') {
      remember()
      void commit({ kind: 'claim', sku: 'apple' })
    } else open('buy')
  }
  async function commit(command: ShopCommand) {
    if (busy || disabled) return
    setProblem('')
    try {
      const result = await coins.transact(command, pin)
      setReceipt(result)
      setPin('')
      onSheet?.(true)
      setSheet(command.kind === 'eat' ? 'meal' : 'receipt')
      if ((command.kind === 'exchange' || (command.kind === 'eat' && ['feast','banquet','cake','cream_cake'].includes(command.sku))) &&
          !state?.preferences.reduce && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) launchConfetti(24)
    } catch (cause) {
      setPin('')
      setProblem(cause instanceof Error ? cause.message : '请刷新后再试。')
    }
  }

  if (!owner || !data) return coins.error
    ? <Button variant="soft" onClick={() => void coins.refresh()}>重新读取 ROSIE 币</Button>
    : <span role="status"><Spinner /> 读取钱包…</span>

  const hungry = guests.filter(g => (state?.pets[g.id]?.satiety ?? 100) < 100)
  const feast = data.products.find(p => p.sku === 'feast')
  const bag = <FoodBag products={data.products} stock={data.stock} select={offer} disabled={disabled} />
  const history = <ShopHistory key={data.revision} owner={owner} initial={data.history} orders />
  const alerts = <>
    {problem && <p role="alert" className="text-sm font-bold text-red-800">{problem}</p>}
    {coins.notice && <p role="status" className="text-sm">{coins.notice}</p>}
    {(unknown || !!coins.error || !!model.error) && <Button variant="soft" disabled={busy}
      onClick={() => { setProblem(''); void coins.refresh(); void model.refresh() }}>
      {unknown ? '核对上次回执' : '重新同步钱包'}
    </Button>}
  </>
  const receiptFood = data.products.find(p => p.sku === receipt?.sku)
  const exchange = <Button variant="soft" color="amber" size={shop ? '3' : '2'}
    disabled={unavailable || !data.rules.exchange} onClick={e => open('exchange',e)}>
    {!data.rules.exchange ? '换币已关闭' : shop ? <><ArrowRightLeft aria-hidden size={17} />换币</> : '换 ROSIE 币'}
  </Button>
  const visit = <Button asChild variant="soft" color="violet"><Link href={shopHref}>灵宠小铺</Link></Button>
  const supplies = <>
    {elements.map(k => <strong key={k} aria-label={resources[k].label + wallet[k]}>
      {resources[k].icon} {model.loading || model.error ? '—' : wallet[k]}</strong>)}
    <strong>🍅 {state?.tomatoes ?? '—'}</strong>
  </>
  return <>
    {!compact && guests.length > 0 && <div className="mb-3 flex flex-wrap items-center gap-2">
      <strong>饱腹值</strong>
      {guests.map(g => <Badge key={g.id} color={(state?.pets[g.id]?.satiety ?? 100) < 40 ? 'orange' : 'teal'}>
        {g.nick} {state?.pets[g.id]?.satiety}%
      </Badge>)}
      {state?.holiday && <Badge>假期保护中</Badge>}
    </div>}
    {!compact && <StickerCard size="sm" tone={shop ? 'warning' : 'paper'} className="mb-4 grid gap-3">
      {shop ? <>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:px-2">
          <div className="flex min-w-min flex-1 items-center gap-2 text-amber-950">
            <ShopIcon name="coin" size={40} />
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
              <strong className={data.balance >= 100000
                ? 'font-nunito text-xl font-black tabular-nums sm:text-3xl'
                : 'font-nunito text-3xl font-black tabular-nums'}>{data.balance}</strong>
              <span className="text-sm font-bold whitespace-nowrap text-amber-900">ROSIE 币</span>
            </div>
          </div>
          {exchange}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-amber-200 pt-2 sm:px-2">
          <p className="text-sm font-bold text-amber-950">
            {remaining === null ? '本周已花' : '本周还能花'}{' '}
            <strong className="text-xl text-amber-800 tabular-nums">{remaining ?? data.weekly}</strong> 币
          </p>
          <Button variant="ghost" color="bronze" mx="2" disabled={busy} onClick={e => open('history', e)}>
            <span className="py-1.5 font-bold">订单与明细</span><ChevronRight aria-hidden size={16} />
          </Button>
        </div>
      </> : <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge size="3" color="amber">🪙 ROSIE 币 {data.balance}</Badge>
          {supplies}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {exchange}
          {visit}
          <Button variant="soft" color="teal" onClick={e => open('bag',e)}>食物背包</Button>
          <Button variant="ghost" onClick={e => open('history',e)}>明细</Button>
        </div>
      </div>}
      {data.rules.goal !== null && <div className="grid gap-1">
        <span className="text-sm">储蓄目标　{data.balance} / {data.rules.goal} 币 {data.balance >= data.rules.goal && '· 达成啦！'}</span>
        <Progress aria-label="储蓄进度" color="jade" value={Math.min(data.balance,data.rules.goal)} max={data.rules.goal} />
      </div>}
    </StickerCard>}
    {!shop && profile && <div className="mb-3 flex flex-wrap items-center gap-2">
      {!compact && <strong className="max-w-44 truncate">{nick}</strong>}
      <Button color="jade" variant="soft" onClick={e => open('bag',e)}>给它吃</Button>
      <Button color="pink" variant="soft" onClick={e => open('touch',e)}>摸摸它</Button>
      {compact && hungry.length > 0 && feast && (data.stock.feast ?? 0) > 0 &&
        <Button color="amber" disabled={disabled} onClick={e => {
          remember(e)
          setFood(feast)
          void commit({ kind: 'eat', sku: 'feast' })
        }}>一键喂养 · 用 1 份盛宴</Button>}
      {compact && visit}
    </div>}
    {shop && <div className="grid grid-cols-1 gap-4">
      <StickerCard size="none" elevation="sm" radius="md" role="group" aria-label="小铺栏目"
        className="@container grid grid-cols-3 items-center gap-1 p-1">
        {tabs.map(({ key, label }) => (
          <Button key={key} size="3" mx={tab === key ? '0' : '3'} radius="large" color={tab === key ? 'amber' : 'gray'}
            variant={tab === key ? 'solid' : 'ghost'} aria-pressed={tab === key} disabled={busy}
            onClick={() => { setTab(key); setProblem('') }}>
            <span className="inline-flex min-h-7 items-center gap-1 text-sm font-bold whitespace-nowrap">
              <span className="hidden @[20rem]:inline-flex"><ShopIcon name={key} /></span>
              {label}
            </span>
          </Button>
        ))}
      </StickerCard>
      {tab === 'food' && <FoodShop products={data.products} stock={data.stock} select={purchase}
        disabled={disabled} claimed={data.claimed} claiming={busy && !sheet && selected?.sku === 'apple'}
        free={data.rules.apple} shopping={data.rules.shopping} />}
      {tab === 'bag' && <>
        {profile && <Button color="pink" variant="soft" onClick={e => open('touch',e)}>摸摸{nick}</Button>}
        {bag}
      </>}
      {tab === 'wardrobe' && <Wardrobe model={model} coins={coins} initial={id} />}
      {tab !== 'wardrobe' && <p className="text-text-secondary text-center text-sm">每天消耗 20 点饱腹，最多补到 100。饥饿不扣经验。盛宴只需一份，所有伙伴一起吃。</p>}
      {!state && model.error && <Button onClick={() => void model.refresh()}>重新读取伙伴</Button>}
    </div>}
    {!sheet && alerts}
    <AppDialog presentation="bottom-drawer" centerBottomDrawerOnDesktop size="form"
      title={sheet === 'touch' ? '摸摸' + nick :
        sheet === 'receipt' && receipt?.kind === 'exchange' ? '换币成功' : sheet ? titles[sheet] : '我的背包'}
      open={sheet !== null} returnFocusRef={trigger} closeDisabled={busy}
      onOpenChange={next => { if (!next) open(null) }}>
      <div className="mx-auto grid w-full max-w-lg gap-4">
        {shop && sheet === 'exchange' && <p className="text-text-secondary text-sm">
          🍅 番茄 {state?.tomatoes ?? '—'} 颗，不能兑换 ROSIE 币。
        </p>}
        {sheet === 'exchange' && data.rules.exchange && <ExchangePanel
          key={[data.revision,...elements.map(k => wallet[k])].join('/')} balance={data.balance}
          wallet={wallet} enabled={data.rules} quote={quoteRosieExchange} busy={unavailable}
          confirm={amounts => void commit({ kind: 'exchange', amounts, expected: wallet, rateVersion: data.rateVersion })} />}
        {sheet === 'exchange' && !data.rules.exchange && <p>兑换已关闭，已持有的币会保留。</p>}
        {sheet === 'bag' && <>
          {bag}
          {shop ? <Button onClick={() => { open(null); setTab('food') }}>去小铺</Button> : visit}
        </>}
        {sheet === 'touch' && profile && (
          <PetTouch id={id} stage={stage} outfit={profile.outfit} nick={nick} reduce={state?.preferences.reduce} />
        )}
        {sheet === 'history' && <>
          <div className="grid gap-1 text-sm">
            <p>累计兑换 {data.earned} 币 · 实际消费 {data.spent} 币</p>
            {shop && <p>本周已花 {data.weekly} 币 · {data.rules.weekLimit === null ? '不限额' : '每周限额 ' + data.rules.weekLimit + ' 币'}</p>}
            {shop && !data.rules.exchange && <div className="flex flex-wrap gap-2">{supplies}</div>}
          </div>
          {history}
        </>}
        {sheet === 'buy' && food && <>
          <div className="grid justify-items-center gap-1">
            <FoodArt id={food.sku} /><strong>{food.title} · 每份 {food.price} 币</strong>
            <span>{flavors[food.sku].effect} · 经验不变</span>
          </div>
          <Quantity value={quantity} change={n => { setQuantity(n); setPin(''); setProblem('') }} />
          <StickerCard tone="warning" size="sm">
            <strong>总价 🪙 {cost}　库存 {stock} → {stock + quantity}</strong>
            <p>余额 {data.balance} 币{cost <= data.balance && ' → ' + (data.balance - cost) + ' 币'}</p>
            {remaining !== null && <p>本周还能花 {remaining} 币</p>}
          </StickerCard>
          {!food.active || !data.rules.shopping ? <p>此商品暂时无法购买。</p> :
            newPrice ? <Button onClick={() => { setFood(food); setPin(''); setProblem('') }}>
              商品已更新，重新核对每份 {food.price} 币
            </Button> : remaining !== null && cost > remaining ? <p role="alert">超出本周额度，请减少数量。</p> :
            cost > data.balance ? <>
              <p>还差 {cost - data.balance} 币，可以先去兑换。</p>{exchange}
            </> : <>
              {permission && <ParentPin admin={data.admin} value={pin} change={setPin} />}
              <Button size="3" color="amber" loading={busy}
                disabled={!quantity || disabled || !data.rules.shopping || (!!permission && !data.admin && pin.length !== 6)}
                onClick={() => void commit({ kind: 'buy', sku: food.sku, quantity, price: food.price, version: food.version })}>
                确认购买 · {cost} 币
              </Button>
            </>}
        </>}
        {sheet === 'receipt' && receipt && <>
          <StickerCard tone="warning" className="grid justify-items-center gap-2" role="status">
            {receiptFood ? <FoodArt id={receiptFood.sku} /> : <span className="text-5xl motion-safe:animate-bounce">🪙</span>}
            <strong className="text-xl">{receipt.title ? receipt.title + ' × ' + receipt.quantity : '收到 ' + receipt.delta + ' 枚 ROSIE 币'}</strong>
            <p>余额 {receipt.before} → {receipt.after} 币</p>
            {receipt.stock !== null && <p>背包还有 {receipt.stock} 份</p>}
          </StickerCard>
          {receiptFood && guests.length > 0 && <Button size="3" color="teal" onClick={() => offer(receiptFood)}>现在喂食</Button>}
          {shop ? <Button variant="soft" onClick={() => { open(null); setTab('food') }}>继续逛逛</Button> : visit}
          {receiptFood && !guests.length && <Button asChild><Link href="/spirit-pets">去领养伙伴</Link></Button>}
        </>}
        {sheet === 'eat' && food && <>
          <div className="grid justify-items-center gap-1"><FoodArt id={food.sku} />
            <strong>{food.title} × 1 · {stock ? '喂食后剩 ' + (stock - 1) + ' 份' : '已用完'}</strong>
            <span>{flavors[food.sku].effect} · 不增加经验</span>
          </div>
          {guest ? <>
            <div className="flex flex-wrap justify-center gap-2">
              {guests.map(g => groupMeal
                ? <SpiritAvatar key={g.id} id={g.id} stage={g.stage} size={52} />
                : <Button key={g.id} variant={guest.id === g.id ? 'solid' : 'soft'} size="4" color="teal"
                  aria-pressed={guest.id === g.id} disabled={busy} onClick={() => setPet(g.id)}>
                  <SpiritAvatar id={g.id} stage={g.stage} size={36} />{g.nick} · {state?.pets[g.id]?.satiety}%
                </Button>)}
            </div>
            <Button size="3" disabled={!stock || disabled} loading={busy} onClick={() =>
              void commit({ kind: 'eat', sku: food.sku, pet: groupMeal ? undefined : guest.id })}>
              {groupMeal ? '一键喂养全部伙伴' : '喂给' + guest.nick}
            </Button>
          </> : <Button asChild><Link href="/spirit-pets">先去领养一位伙伴</Link></Button>}
        </>}
        {sheet === 'meal' && receipt && receiptFood && <>
          <FoodInteraction reduce={state?.preferences.reduce} key={receipt.id} guests={guests.filter(g => receipt.pets.includes(g.id))} food={receiptFood.sku} />
          <div className="flex flex-wrap justify-center gap-2">
            {guests.filter(g => receipt.pets.includes(g.id)).map(g => <Badge key={g.id} color="jade">
              {g.nick} · 饱腹 {state?.pets[g.id]?.satiety}
            </Badge>)}
          </div>
          <p className="text-center">{receipt.title}剩余 {receipt.stock} 份 · 经验不变</p>
          <Button onClick={() => open('bag')}>返回背包</Button>
        </>}
        {alerts}
      </div>
    </AppDialog>
  </>
}
