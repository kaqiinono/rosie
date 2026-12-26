'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useRosieWallet, type FoodCode, type RosieWallet, type ShopReceipt } from '@rosie/rewards'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, Spinner, TextField } from '@rosie/ui/themes'
import { elements, FoodArt, resources } from '@rosie/spirit-pets'
import { ParentPin, Quantity } from './ShopControls'
import { ChallengeSettings } from './ChallengeSettings'
import { CompanionSettings } from './CompanionSettings'
import { ShopHistory } from './ShopHistory'

type Dialog = 'settings' | 'grant' | 'refund'
const labels = { settings: '保存消费规则', grant: '补发食物', refund: '整单退款' }
const switches = { exchange: '允许兑换 ROSIE 币', shopping: '允许购物', holiday: '假期保护（暂停灵力和饱腹消耗）', clothes: '允许购买灵宝', apple: '每天免费领一个苹果' }
const limits = { weekLimit: '每周购物上限', threshold: '单笔达到多少币需确认', goal: '储蓄目标' }

export function ShopSettings() {
  const model = useRosieWallet()
  const { data, owner, error, unknown, refresh, notice } = model
  const [message, setMessage] = useState('')
  return <PageShell title="灵宠设置" backHref="/setting" tone="mint"
    actions={<Button asChild variant="soft"><Link href="/spirit-pets/shop">进入小铺</Link></Button>}>
    <div className="mx-auto grid max-w-3xl gap-4 pb-8">
      {owner && <CompanionSettings key={owner} owner={owner} />}
      {owner && <ChallengeSettings key={owner} owner={owner} />}
      {(message || notice) && <p role="status">{message || notice}</p>}
      {error || unknown ? <Button onClick={() => void refresh()}>同步钱包并核对回执</Button>
        : data && owner ? <SettingsForm key={owner + '/' + data.revision} owner={owner} model={model}
          wallet={data} onSaved={setMessage} /> : <Spinner />}
    </div>
  </PageShell>
}

function SettingsForm({ owner, model, wallet, onSaved }: {
  owner: string; model: ReturnType<typeof useRosieWallet>; wallet: RosieWallet; onSaved: (value: string) => void
}) {
  const [rules, setRules] = useState(wallet.rules)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [sku, setSku] = useState<FoodCode>('apple')
  const [quantity, setQuantity] = useState(1)
  const [order, setOrder] = useState<ShopReceipt>()
  const [reason, setReason] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const trigger = useRef<HTMLElement>(null)
  const invalid = [rules.weekLimit, rules.threshold, rules.goal].some(value => value !== null && (value < 1 || value > 1000000))
  function open(kind: Dialog, selected?: ShopReceipt) {
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setOrder(selected)
    setDialog(kind)
    setError('')
    setPin('')
    setReason(kind === 'settings' ? '调整灵宠消费规则' : '')
    onSaved('')
  }
  async function save() {
    if (!dialog || model.busy || (dialog === 'refund' && !order)) return
    setError('')
    try {
      const receipt = await model.transact(dialog === 'settings' ? { kind: 'settings', rules, reason }
        : dialog === 'grant' ? { kind: 'grant', sku, quantity, reason }
        : { kind: 'refund', orderId: order!.id, reason }, pin)
      onSaved(dialog === 'settings' ? '规则已保存。' : dialog === 'grant'
        ? '已补发' + receipt.title + ' × ' + receipt.quantity : '已退回 ' + receipt.delta + ' 币。')
      setDialog(null)
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败，请重试。') }
    finally { setPin('') }
  }
  return <>
    <StickerCard tone="warning" className="flex flex-wrap items-center justify-between gap-2">
      <strong>🪙 ROSIE 币　{wallet.balance}</strong>
      <Badge size="3">本周已消费 {wallet.weekly} 币</Badge>
      <Button variant="soft" onClick={() => open('grant')}>补发食物</Button>
    </StickerCard>
    <StickerCard className="grid gap-4">
      <h2 className="text-xl font-bold">换币和购物</h2>
      {(Object.keys(switches) as (keyof typeof switches)[]).map(key =>
        <label key={key} className="flex items-center gap-2">
          <Checkbox size="3" checked={rules[key]} onCheckedChange={v => setRules({ ...rules, [key]: v === true })} />
          {switches[key]}
        </label>)}
      <div className="flex flex-wrap gap-4">
        {elements.map(key => <label key={key} className="flex items-center gap-1">
          <Checkbox disabled={!rules.exchange} checked={rules[key]} onCheckedChange={v => setRules({ ...rules, [key]: v === true })} />
          {resources[key].icon} {resources[key].label}
        </label>)}
      </div>
      <p className="text-text-secondary text-sm">关闭购物后，已有食物和灵宝仍可使用。免费苹果单独控制。</p>
      {(Object.keys(limits) as (keyof typeof limits)[]).map(key => <label key={key} className="flex flex-wrap items-center justify-between gap-2">
        {limits[key]}
        <TextField.Root size="3" className="w-36" inputMode="numeric" value={rules[key] ?? ''}
          placeholder="不设置" onChange={e => {
            const raw = e.target.value
            if (/^\d{0,7}$/.test(raw)) setRules({ ...rules, [key]: raw ? Number(raw) : null })
          }} />
      </label>)}
      <p className="text-text-secondary text-sm">单位为币，留空关闭对应限制或目标。按北京时间周一至周日统计，换币和喂食不占购物额度。</p>
      {invalid && <p role="alert">请输入 1 至 1000000 的整数，或留空。</p>}
      <Button size="3" disabled={invalid || model.busy} onClick={() => open('settings')}>保存设置</Button>
    </StickerCard>
    <StickerCard className="grid gap-3">
      <h2 className="text-xl font-bold">消费明细与订单</h2>
      <p className="text-text-secondary text-sm">先使用最早入库的食物。仅可整单退回未使用的付费订单，灵宝首次装备后不可退回，退回后恢复原购买周的额度。</p>
      <ShopHistory owner={owner} initial={wallet.history} refund={row => open('refund', row)} />
    </StickerCard>
    <AppDialog title={dialog ? labels[dialog] : '家长确认'} presentation="bottom-drawer" centerBottomDrawerOnDesktop
      size="form" returnFocusRef={trigger} open={!!dialog} closeDisabled={model.busy}
      onOpenChange={v => { if (!v && !model.busy) { setDialog(null); setPin('') } }}>
      <div className="grid gap-4">
        {dialog === 'grant' && <>
          <div className="flex flex-wrap gap-2">
            {wallet.products.map(p => <Button key={p.sku} size="3" variant={sku === p.sku ? 'solid' : 'soft'}
              aria-pressed={sku === p.sku} onClick={() => { setSku(p.sku); setPin('') }}>
              <FoodArt id={p.sku} size={32} />{p.title}
            </Button>)}
          </div>
          <Quantity value={quantity} change={n => { setQuantity(n); setPin('') }} />
          <p>库存 {wallet.stock[sku] ?? 0} → {(wallet.stock[sku] ?? 0) + quantity} 份，不扣币。</p>
        </>}
        {dialog === 'refund' && order && <p>收回{order.title} × {order.quantity}，余额 {wallet.balance} → {wallet.balance - order.delta} 币。</p>}
        {dialog === 'settings' && <p>换币{rules.exchange ? '开启' : '关闭'} · 假期保护{rules.holiday ? '开启' : '关闭'} · 购物{rules.shopping ? '开启' : '关闭'} · 每周限额 {rules.weekLimit ?? '不限'} · 确认门槛 {rules.threshold ?? '关闭'}</p>}
        <TextField.Root aria-label="操作原因" placeholder="请填写操作原因" maxLength={120} size="3" value={reason} onChange={e => setReason(e.target.value)} />
        <ParentPin admin={wallet.admin} value={pin} change={setPin} />
        {error && <p role="alert">{error}</p>}
        <Button size="3" loading={model.busy} disabled={!reason.trim() || model.busy ||
          (!wallet.admin && pin.length !== 6) || (dialog === 'grant' && !quantity)} onClick={() => void save()}>
          {dialog && labels[dialog]}
        </Button>
      </div>
    </AppDialog>
  </>
}
