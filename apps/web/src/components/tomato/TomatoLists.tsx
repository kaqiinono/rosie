import type { TomatoController } from './useTomatoTimer'
import type { TomatoState } from './timerTypes'
import type { FocusEntry } from './focusStats'
import { TomatoButton } from './TomatoControls'

export type TomatoTaskList = { tasks: TomatoState['tasks']; activeTaskId: string | null }
export type TomatoRewardList = {
  unlocked: string[]
  badges: { id: string; icon: string; name: string; description: string; progress: number; target: number }[]
  coupons: TomatoState['coupons']
  redeemed: TomatoState['redeemedCoupons']
}
export type TomatoStatsList = {
  days: { label: string; minutes: number }[]
  history: FocusEntry[]
}

export function TaskList({ model, onChange }: { model: TomatoTaskList; onChange: TomatoController['changeTask'] }) {
  if (!model.tasks.length) return <div className="empty-box">还没有小任务哦！<br />在上面添加一个，或点「✨ 推荐计划」快速开始吧~</div>

  return model.tasks.map(task => {
    const active = model.activeTaskId === task.id && !task.completed
    const slots = Math.min(30, Math.max(task.est, task.doneTomatoes))
    const tomatoes = Math.min(slots, task.doneTomatoes)

    return <div key={task.id} className={`task-item ${active ? 'active-task' : ''} ${task.completed ? 'completed' : ''}`} data-task-id={task.id} onClick={() => onChange(task.id, 'select')}>
      <TomatoButton className="task-check" onClick={e => { e.stopPropagation(); onChange(task.id, 'toggle') }} title="标记完成">{task.completed ? '✓' : ''}</TomatoButton>
      <span className="task-icon">{task.icon}</span>
      <div className="task-body">
        <div className="task-name">{task.title}</div>
        <div className="task-tomato-slots">
          {'🍅'.repeat(tomatoes)}{'⚪'.repeat(slots - tomatoes)} <span>({task.doneTomatoes}/{task.est})</span>
          {active && <strong style={{ color: 'var(--accent-dark)', marginLeft: 4 }}>· 专注中</strong>}
        </div>
      </div>
      <div className="task-actions">
        <TomatoButton className="icon-mini-btn" onClick={e => { e.stopPropagation(); onChange(task.id, 'delete') }} title="删除任务">🗑️</TomatoButton>
      </div>
    </div>
  })
}

export function Badges({ model }: { model: TomatoRewardList }) {
  return model.badges.map(badge => {
    const unlocked = model.unlocked.includes(badge.id)
    return <div key={badge.id} className={`badge-card ${unlocked ? 'unlocked' : ''}`}>
      <div className="badge-icon-wrap">{badge.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14.5, fontWeight: 900 }}>{badge.name} {unlocked ? '✅' : ''}</div>
        <div className="text-sub" style={{ fontSize: 11.5 }}>{badge.description}</div>
        <div className="badge-progress"><div style={{ width: `${Math.round(badge.progress / badge.target * 100)}%` }} /></div>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-sub)', marginTop: 3 }}>{badge.progress} / {badge.target}</div>
      </div>
    </div>
  })
}

export function CouponShop({ model, timer }: { model: TomatoRewardList; timer: Pick<TomatoController, 'redeem' | 'deleteCoupon'> }) {
  if (!model.coupons.length) return <div className="empty-box">暂无心愿券，点右上角「添加心愿」创建一个吧~</div>

  return model.coupons.map(coupon => <div key={coupon.id} className="coupon-card">
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 28 }}>{coupon.icon}</span>
      <div>
        <div style={{ fontWeight: 900, fontSize: 14.5 }}>{coupon.title}</div>
        <div className="text-sub" style={{ fontSize: 12 }}>需要 ⭐ {coupon.cost} 颗星星</div>
      </div>
    </div>
    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <TomatoButton className="btn-toy btn-sm btn-star" onClick={() => timer.redeem(coupon.id)}>兑换 ✨</TomatoButton>
      <TomatoButton className="icon-mini-btn" onClick={() => timer.deleteCoupon(coupon.id)} title="删除">🗑️</TomatoButton>
    </div>
  </div>)
}

export function RedeemedCoupons({ model, onFulfill }: { model: TomatoRewardList; onFulfill: TomatoController['fulfill'] }) {
  if (!model.redeemed.length) return <div className="empty-box">还没有兑换过心愿券哦，加油攒星星吧！⭐</div>

  return model.redeemed.map(coupon => <div key={coupon.id} className="coupon-card redeemed-ticket" style={coupon.fulfilled ? { opacity: 0.65 } : undefined}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 26 }}>{coupon.icon}</span>
      <div>
        <div style={{ fontWeight: 900, fontSize: 14 }}>{coupon.title} {coupon.fulfilled ? '✅ 已兑现' : '🎫 待兑现'}</div>
        <div className="text-sub" style={{ fontSize: 11.5 }}>兑换时间：{coupon.redeemedAt} · 花费 {coupon.cost}⭐</div>
      </div>
    </div>
    {!coupon.fulfilled && <TomatoButton className="btn-toy btn-sm btn-green" onClick={() => onFulfill(coupon.id)}>家长确认已兑现</TomatoButton>}
  </div>)
}

export function WeeklyChart({ model }: { model: TomatoStatsList }) {
  const maximum = Math.max(30, ...model.days.map(day => day.minutes))
  const width = 500
  const height = 210
  const chartHeight = 150
  const barWidth = 36

  return <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', maxWidth: 540, height: 'auto', display: 'block', margin: '0 auto' }}>
    {model.days.map((day, index) => {
      const barHeight = Math.max(6, Math.round(day.minutes / maximum * chartHeight))
      const x = index * width / 7 + (width / 7 - barWidth) / 2
      const y = 176 - barHeight
      const today = index === 6

      return <g key={day.label}>
        <rect x={x} y="26" width={barWidth} height={chartHeight} rx="12" fill="var(--surface-tint)" />
        <rect x={x} y={y} width={barWidth} height={barHeight} rx="12" fill={today ? 'var(--accent)' : '#FF9F89'} />
        <text x={x + barWidth / 2} y={y - 7} textAnchor="middle" fontSize="11.5" fontWeight="800" fill="var(--text-main)">{day.minutes > 0 ? day.minutes + 'm' : ''}</text>
        <text x={x + barWidth / 2} y={height - 12} textAnchor="middle" fontSize="12" fontWeight="800" fill={today ? 'var(--accent-dark)' : 'var(--text-sub)'}>{day.label}</text>
      </g>
    })}
  </svg>
}

export function FocusHistory({ model }: { model: TomatoStatsList }) {
  if (!model.history.length) return <div className="empty-box">还没有完成的专注记录哦，快去完成第 1 颗小番茄吧！🍅</div>

  return model.history.map(entry => <div key={entry.id} className="history-row">
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
      <span style={{ fontSize: 20 }}>{'tomatoes' in entry ? '📚' : entry.varietyEmoji || '🍅'}</span>
      <div>
        <div className="wrap-anywhere" style={{ fontWeight: 900 }}>{entry.taskTitle}</div>
        <div className="text-sub">{entry.timeLabel} · {entry.minutes === null ? '未计时' : `专注 ${entry.minutes} 分钟`}</div>
      </div>
    </div>
    <span className="shrink-0 whitespace-nowrap font-bold">
      {'tomatoes' in entry ? `+${entry.tomatoes} 🍅` : `+${entry.starsEarned} ⭐`}
    </span>
  </div>)
}
