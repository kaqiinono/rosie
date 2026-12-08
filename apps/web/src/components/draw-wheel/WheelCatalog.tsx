'use client'

import { useEffect, useRef } from 'react'
import type { WorkshopSnapshot } from '@rosie/rewards'

type Entry = WorkshopSnapshot['entries'][number]
type HistoryEntry = WorkshopSnapshot['history'][number] & { time: string; treeReserved?: boolean }

export interface WheelCatalogView {
  entries: Entry[]
  history: HistoryEntry[]
  editingId: string | null
  editDraft: string
  changeEntry: (item: Entry, change: 'color' | 'emoji' | 'weight' | 'enabled') => void
  beginEdit: (item: Entry) => void
  changeDraft: (value: string) => void
  submitEdit: (item: Entry, value: string) => void
  cancelEdit: () => void
  deleteEntry: (item: Entry) => void
  stampHistory: (entry: HistoryEntry, x: number, y: number) => void
}

function EditName({ view, item }: { view: WheelCatalogView; item: Entry }) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])

  return (
    <form className="edit-row-form" noValidate onSubmit={event => {
      event.preventDefault()
      const field = input.current
      if (!field) return
      if (!field.value.trim()) field.focus()
      else view.submitEdit(item, field.value.trim())
    }}>
      <span style={{ fontSize: 20 }}>{item.emoji}</span>
      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <input ref={input} className="edit-input" type="text" maxLength={100} aria-label="修改名称"
        defaultValue={view.editDraft} onChange={event => view.changeDraft(event.target.value)} />
      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <button className="icon-btn" type="submit" aria-label="保存">✅</button>
      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <button className="icon-btn" type="button" aria-label="取消" onClick={view.cancelEdit}>✕</button>
    </form>
  )
}

export function WheelItems({ view }: { view: WheelCatalogView | null }) {
  if (!view) return null
  if (!view.entries.length)
    return <div className="empty-box">列表空空如也～<br />在上方添加一个，或点击“恢复默认”！</div>

  const totalWeight = view.entries.reduce((sum, item) => item.enabled && !item.reserved ? sum + item.weight : sum, 0)

  return view.entries.map(item => {
    const active = item.enabled && !item.reserved
    const probability = active && totalWeight ? (100 * item.weight / totalWeight).toFixed(1) : '0.0'
    return (
      <div key={item.id} className={active ? 'item-row' : 'item-row disabled'}>
        {view.editingId === item.id ? <EditName view={view} item={item} /> : <>
          {/* native-ok: 转盘复刻保留原控件样式。 */}
          <button type="button" className="item-color-dot" aria-label="更换格子颜色" title="点击换一个格子颜色"
            disabled={item.reserved} style={{ backgroundColor: item.color }} onClick={() => view.changeEntry(item, 'color')} />
          {/* native-ok: 转盘复刻保留原控件样式。 */}
          <button type="button" className="item-emoji emoji-cycle" aria-label="更换条目表情" title="更换表情"
            disabled={item.reserved} onClick={() => view.changeEntry(item, 'emoji')}>{item.emoji}</button>
          <div className="item-info">
            <div className="item-name" title={item.text}>{item.text}</div>
            <div className="item-meta">
              <span>概率 {probability}%</span><span>·</span><span>权重 {item.weight}x</span>
              {item.reserved ? <span>· 已预留</span> : !item.enabled ? <span>· 已停用</span> : null}
            </div>
          </div>
          <div className="item-actions">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button type="button" className="icon-btn" title="切换权重" aria-label="切换权重" disabled={item.reserved}
              onClick={() => view.changeEntry(item, 'weight')}>{item.weight}x</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button type="button" className="icon-btn" title={item.enabled ? '暂时移出转盘' : '重新启用'}
              aria-label={item.enabled ? '停用' : '启用'} disabled={item.reserved}
              onClick={() => view.changeEntry(item, 'enabled')}>{item.enabled ? '👁️' : '🙈'}</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button type="button" className="icon-btn" aria-label="修改名称" title="修改名称" disabled={item.reserved}
              onClick={() => view.beginEdit(item)}>✏️</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button type="button" className="icon-btn danger" aria-label="删除条目" title="删除" disabled={item.reserved}
              onClick={() => view.deleteEntry(item)}>🗑️</button>
          </div>
        </>}
      </div>
    )
  })
}

export function WheelHistory({ view }: { view: WheelCatalogView | null }) {
  if (!view) return null
  if (!view.history.length)
    return <div className="empty-box">还没有抽奖记录哦～<br />快去转动幸运大转盘吧！🎡</div>

  return view.history.map(entry => {
    const reward = entry.mode === 'reward'
    const label = entry.treeReserved ? '🌳 去生命树领取'
      : entry.done ? reward ? '🌟 已兑现' : '✅ 已完成' : reward ? '⬜ 待兑现' : '⬜ 待挑战'
    return (
      <div key={entry.id} className={entry.done ? 'history-item done' : 'history-item'}>
        <div style={{ fontSize: 26 }}>{entry.emoji}</div>
        <div className="item-info">
          <div className="item-name">{entry.text}</div>
          <div className="item-meta">
            <span className={`history-badge ${entry.mode}`}>{reward ? '奖励' : '惩罚'}</span><span>{entry.time}</span>
            <span>· 概率 {entry.pct > 0 ? `${entry.pct}%` : '未记录'}</span>
          </div>
        </div>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button type="button" className={entry.done ? 'stamp-btn stamped' : 'stamp-btn'}
          aria-pressed={entry.done} disabled={entry.treeReserved} onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect()
            view.stampHistory(entry, rect.left + rect.width / 2, rect.top)
          }}>{label}</button>
      </div>
    )
  })
}
