'use client'

import { useState } from 'react'
import { shopHistory, type ShopReceipt } from '@rosie/rewards'
import { Badge, Button } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'
import { elements, resources, spirits } from '@rosie/spirit-pets'

const labels = {
  exchange: '元素换币', buy: '购买', claim: '免费领取', eat: '喂食', grant: '家长补发', refund: '退款', settings: '家长设置',
}
const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
})

export function ShopHistory({ owner, initial, refund, orders = false }: {
  owner: string; initial: ShopReceipt[]; refund?: (entry: ShopReceipt) => void; orders?: boolean
}) {
  const [filter, setFilter] = useState('')
  const [rows, setRows] = useState(initial)
  const [more, setMore] = useState(initial.length === 25)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  async function load(key: string, append = false) {
    if (loading) return
    setLoading(true)
    setError(false)
    try {
      const page = await shopHistory(owner, key, append ? rows.at(-1)?.revision : undefined)
      setFilter(key)
      setMore(page.length === 25)
      setRows(append ? rows.concat(page) : page)
    } catch { setError(true) }
    finally { setLoading(false) }
  }

  return <div className="grid min-w-0 gap-3">
    <div className="flex flex-wrap gap-2">
      {['', ...Object.keys(labels)].map(k => <Button key={k} size="2" disabled={loading}
        aria-pressed={filter === k} variant={filter === k ? 'solid' : 'soft'} onClick={() => void load(k)}>
        {k ? labels[k as ShopReceipt['kind']] : '全部'}
      </Button>)}
    </div>
    {orders && <p className="text-text-secondary text-sm">购买记录带有订单号，最近的记录排在前面。</p>}
    {!rows.length && <p>还没有这类记录。</p>}
    {rows.map(row => <StickerCard key={row.id} size="sm" className="grid gap-1 text-sm wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{labels[row.kind]} {row.title} {row.quantity !== 0 && '× ' + Math.abs(row.quantity)}</strong>
        {!!row.delta && <Badge color={row.delta > 0 ? 'jade' : 'orange'} size="2">
          🪙 {row.delta > 0 && '+'}{row.delta}
        </Badge>}
      </div>
      {row.amounts && <div className="flex flex-wrap gap-3">{elements.map(k => row.amounts?.[k] ?
        <span key={k}>{resources[k].icon} {row.original?.[k]} → {(row.original?.[k] ?? 0) - row.amounts[k]}</span> : null)}</div>}
      {row.pets.length > 0 && <p>伙伴　{row.pets.map(id => spirits.find(s => s.id === id)?.name).join('、')}</p>}
      {row.kind === 'buy' && <p>成交单价　{Math.abs(row.delta) / row.quantity} 币</p>}
      {!!row.delta && <p>币余额　{row.before} → {row.after}</p>}
      {row.stock !== null && <p>库存　{row.stock - row.quantity} → {row.stock}</p>}
      {row.reason && <p>原因　{row.reason}</p>}
      {row.rules && <p>换币{row.rules.exchange ? '开启' : '关闭'} · 购物{row.rules.shopping ? '开启' : '关闭'}{row.rules.clothes !== undefined && (row.rules.clothes ? ' · 灵宝开启' : ' · 灵宝关闭')} · 周限额 {row.rules.weekLimit ?? '不限'}</p>}
      <time className="text-text-secondary text-xs">{format.format(new Date(row.at))} · 北京时间</time>
      <p className="text-text-secondary text-xs">{row.orderId ? '关联订单' : '操作编号'}　{row.orderId ?? row.id}</p>
      {row.refundable && refund && <Button variant="soft" color="orange" onClick={() => refund(row)}>整单退回 · {Math.abs(row.delta)} 币</Button>}
    </StickerCard>)}
    {more && <Button loading={loading} variant="soft" onClick={() => void load(filter, true)}>更早的记录</Button>}
    {error && <p role="alert">读取明细失败，请重新选择。</p>}
  </div>
}
