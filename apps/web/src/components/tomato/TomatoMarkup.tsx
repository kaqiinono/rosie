import { useRef, useState } from 'react'
import { PRESETS, TASK_STICKERS, WELLNESS_TIPS } from './catalog'
import { FocusClock, playLabel } from './TimerClock'
import { HomeworkFocus, HomeworkList } from './TomatoHomework'
import { TomatoButton, TomatoInput } from './TomatoControls'
import { AmbientChannels, StickerPicker } from './TomatoPickers'
import { Badges, CouponShop, FocusHistory, RedeemedCoupons, TaskList, WeeklyChart } from './TomatoLists'
import { badgeProgress } from './timerEngine'
import { getBadgeMetrics, todayKey } from './timerState'
import { useFocusHistory } from './useFocusHistory'
import { shift } from '@/lib/time-tree/types'
import type { TomatoController } from './useTomatoTimer'

type Props = { timer: TomatoController }

export function TimerHeader({ timer }: Props) {
  return <>
    <header className="top-header">
      <div className="brand">
        <div className="brand-badge" id="brand-icon">🍅</div>
        <div>
          <div className="brand-title">小番茄乐园</div>
          <div className="brand-sub">专心成长 · 快乐收获每一天</div>
        </div>
      </div>

      <nav className="nav-pills" aria-label="主功能切换">
        <TomatoButton className={timer.tab === 'timer' ? 'nav-pill active' : 'nav-pill'} onClick={() => timer.navigate('timer')}>⏱️ 专注计时</TomatoButton>
        <TomatoButton className={timer.tab === 'rewards' ? 'nav-pill active' : 'nav-pill'} onClick={() => timer.navigate('rewards')}>🎁 奖励屋</TomatoButton>
        <TomatoButton className={timer.tab === 'stats' ? 'nav-pill active' : 'nav-pill'} onClick={() => timer.navigate('stats')}>📊 成长日记</TomatoButton>
      </nav>

      <div className="header-actions">
        <div key={timer.starPop} className={timer.starPop ? 'stat-pill stars pop' : 'stat-pill stars'} id="header-stars" title="我的专注星星">⭐ <span id="star-count">{timer.state.stars}</span></div>
        <div className="stat-pill tomatoes" id="header-today-tomatoes" title="今日收获番茄（作业和自定义专注）">🍅 <span id="today-tomato-count">{(timer.state.dailyStats[todayKey()]?.tomatoes ?? 0) + (timer.homework?.earned ?? 0)}</span></div>
        <TomatoButton className="btn-toy btn-sm" id="btn-open-sound" onClick={() => timer.open('sound')} title="白噪音工坊">🎵 音效</TomatoButton>
        <TomatoButton className="btn-toy btn-sm" id="btn-open-settings" onClick={() => timer.open('settings')} title="番茄钟设置">⚙️ 设置</TomatoButton>
      </div>
    </header>
  </>
}

export function FocusPanel({ timer, toggleZen, zen }: Props & { toggleZen: () => void; zen: boolean }) {
  const { homework } = timer
  const { settings, timer: clock, tasks } = timer.state
  const active = tasks.find(t => t.id === clock.activeTaskId && !t.completed)
  const [tip, setTip] = useState(0)
  const [icon, setIcon] = useState(TASK_STICKERS[0])
  const [estimate, setEstimate] = useState(1)
  const input = useRef<HTMLInputElement>(null)
  return <>
    <main id="view-timer" className={timer.tab === 'timer' ? 'view-panel active' : 'view-panel'}>
      <div className="timer-grid">
        {/* Left: Primary Timer Stage */}
        {homework?.active ? <HomeworkFocus key={homework.active.id} model={homework} step={homework.active}
          timer={timer} zen={zen} toggleZen={toggleZen} /> : <section className="card timer-card">
          <div className="mode-switcher" role="tablist" aria-label="计时模式">
            <TomatoButton className={clock.mode === 'focus' ? 'mode-btn active' : 'mode-btn'} onClick={() => timer.selectMode('focus')}>🍅 专注学习</TomatoButton>
            <TomatoButton className={clock.mode === 'shortBreak' ? 'mode-btn active' : 'mode-btn'} onClick={() => timer.selectMode('shortBreak')}>🌱 短暂休息</TomatoButton>
            <TomatoButton className={clock.mode === 'longBreak' ? 'mode-btn active' : 'mode-btn'} onClick={() => timer.selectMode('longBreak')}>🌈 大大休息</TomatoButton>
          </div>

          <div className="presets-strip" id="presets-strip">
            {PRESETS.map(preset => {
              const selected = settings.focusMinutes === preset.focus && settings.shortBreakMinutes === preset.shortBreak
              return <TomatoButton key={preset.id} className={selected ? 'preset-chip active' : 'preset-chip'}
                onClick={() => timer.selectPreset(preset)}>{preset.label}</TomatoButton>
            })}
            <TomatoButton className="preset-chip" id="btn-preset-custom" onClick={() => timer.open('settings')}>
              🎨 自定义({settings.focusMinutes}分)
            </TomatoButton>
          </div>

          <div className={active ? 'active-task-pill has-task' : 'active-task-pill'} id="active-task-banner">
            <span>📌</span>
            <span className="active-task-text" id="active-task-label">{active ? `正在做：${active.icon} ${active.title} (${active.doneTomatoes}/${active.est} 🍅)` : '点击今日作业，或直接开始专注吧~'}</span>
          </div>

          <FocusClock timer={timer} />

          {/* Cycle Round Dots */}
          <div className="cycle-row">
            <span id="cycle-label">第 {clock.roundIndex} / {settings.longBreakInterval} 轮</span>
            <div className="cycle-dots" id="cycle-dots">
              {Array.from({ length: settings.longBreakInterval }, (_, i) => {
                const done = i + 1 < clock.roundIndex
                const current = i + 1 === clock.roundIndex
                return <span key={i} className={done ? 'cycle-dot done' : current ? 'cycle-dot current' : 'cycle-dot'}>
                  {done ? '🍅' : current ? '🌱' : '○'}
                </span>
              })}
            </div>
          </div>

          {/* Main Controls */}
          <div className="controls-row">
            <TomatoButton className="btn-toy btn-primary btn-main-start" id="btn-start-pause" onClick={timer.toggle}>{playLabel(clock)}</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-reset" onClick={() => timer.reset()} data-full-timer-control="" title="重新开始 (R)">🔄 重置</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-plus-5" onClick={timer.extend} data-full-timer-control="" title="加 5 分钟">➕ 5分</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-skip" onClick={timer.skip} data-full-timer-control="" title="跳到下一阶段 (S)">⏭️ 跳过</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-zen" onClick={toggleZen} title="进入沉浸全屏模式 (F)">🖥️ 全屏</TomatoButton>
          </div>

          {/* Break Wellness Tip (shown during breaks) */}
          <div className="wellness-box" id="wellness-box" style={{ display: timer.preview || clock.mode === 'focus' ? 'none' : 'flex' }}>
            <div className="wellness-left">
              <div className="breath-orb" aria-hidden="true"></div>
              <div>
                <div style={{"fontSize": "12px", "opacity": "0.85"}}>🧘 课间护眼与伸展小贴士</div>
                <div id="wellness-tip-text">{WELLNESS_TIPS[tip]}</div>
              </div>
            </div>
            <TomatoButton className="btn-toy btn-sm" id="btn-next-tip" onClick={() => { timer.pop(580); setTip((tip + 1) % WELLNESS_TIPS.length) }}>换一条 ✨</TomatoButton>
          </div>
        </section>}

        {/* Right: Tasks + Ambient Sound Shortcut */}
        <div className="side-stack">
          {homework && <HomeworkList model={homework} timer={timer} />}
          <section className="card panel-card">
            <div className="panel-header">
              <div className="panel-title">📝 自定义任务</div>
              <div style={{"display": "flex", "gap": "6px"}}>
                <TomatoButton className="btn-toy btn-sm" id="btn-load-sample-tasks" onClick={timer.samples}>✨ 推荐计划</TomatoButton>
                <TomatoButton className="btn-toy btn-sm" id="btn-clear-done-tasks" onClick={timer.clearDone}>🧹 清理已完成</TomatoButton>
              </div>
            </div>

            <form className="task-form" id="task-form" onSubmit={event => {
              event.preventDefault()
              const field = input.current
              if (!field) return
              if (!field.value.trim()) {
                timer.toast('💡', '先写上小任务的名字再添加哦~')
                field.focus()
                return
              }
              timer.addTask(field.value.trim(), icon, estimate)
              field.value = ''
            }}>
              <div className="task-input-row">
                <TomatoInput className="input-cute" id="task-input" ref={input} type="text" maxLength={40} placeholder="写下想完成的小目标（如：写数学作业）" />
                <TomatoButton type="submit" className="btn-toy btn-primary btn-sm" style={{"whiteSpace": "nowrap"}}>添加</TomatoButton>
              </div>
              <div className="task-meta-row">
                <div className="sticker-picker" id="sticker-picker" aria-label="选择任务图标">
                  <StickerPicker icons={TASK_STICKERS} value={icon} onChange={value => { timer.pop(600); setIcon(value) }} />
                </div>
                <div className="est-picker">
                  <span>预计：</span>
                  {[1, 2, 3, 4].map(n => <TomatoButton key={n} className={estimate === n ? 'est-btn selected' : 'est-btn'}
                    onClick={() => { timer.pop(580); setEstimate(n) }}>{n}🍅</TomatoButton>)}
                </div>
              </div>
            </form>

            <div className="task-list" id="task-list"><TaskList model={{ tasks, activeTaskId: homework?.active ? null : clock.activeTaskId }} onChange={timer.changeTask} /></div>
          </section>

          {/* Cozy Ambient Sound Quick Bar */}
          <section className="card panel-card">
            <div className="panel-header">
              <div className="panel-title">🎧 专注白噪音伴侣</div>
              <TomatoButton className="btn-toy btn-sm" id="btn-mute-all-ambient" onClick={timer.mute}>🔇 全部静音</TomatoButton>
            </div>
            <div className="ambient-quick-grid" id="ambient-quick-grid"><AmbientChannels timer={timer} /></div>
            <div className="volume-row">
              <span>🔊 音量</span>
              <TomatoInput type="range" id="ambient-master-vol" min="0" max="100" value={settings.ambientMasterVol} onChange={event => timer.volume(event.target.valueAsNumber)} style={{"flex": "1"}} />
              <span id="ambient-vol-val">{settings.ambientMasterVol}%</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  </>
}

export function RewardsPanel({ timer }: Props) {
  const { state } = timer
  const rewards = {
    unlocked: state.unlockedBadges, badges: badgeProgress(state),
    coupons: state.coupons, redeemed: state.redeemedCoupons,
  }
  return <>
    <section id="view-rewards" className="view-panel active">
      <div className="section-grid-2">
        {/* Left: Achievement Badges */}
        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">🏅 成长荣誉小勋章</div>
            <span className="text-sub" id="badge-unlocked-count">已解锁 {rewards.unlocked.length} / {rewards.badges.length}</span>
          </div>
          <div className="badge-grid" id="badge-grid"><Badges model={rewards} /></div>
        </div>

        {/* Right: Parent-Kid Wish Coupons */}
        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">🎟️ 亲子心愿兑换屋</div>
            <TomatoButton className="btn-toy btn-sm" id="btn-add-coupon" onClick={timer.newCoupon}>➕ 添加心愿 (家长)</TomatoButton>
          </div>
          <p className="text-sub" style={{"marginBottom": "12px"}}>每完成 1 次专注可获得 5⭐，完成小任务额外 +2⭐！攒够星星就可以向爸爸妈妈兑换心愿券啦~</p>

          <div className="coupon-list" id="coupon-shop-list"><CouponShop model={rewards} timer={timer} /></div>

          <div className="divider"></div>
          <div className="panel-header" style={{"marginBottom": "8px"}}>
            <div className="panel-title" style={{"fontSize": "15.5px"}}>✨ 已兑换的心愿券</div>
            <span className="text-sub">给爸爸妈妈看即可兑现</span>
          </div>
          <div className="coupon-list" id="redeemed-coupon-list"><RedeemedCoupons model={rewards} onFulfill={timer.fulfill} /></div>
        </div>
      </div>
    </section>
  </>
}

export function StatsPanel({ timer }: Props) {
  const focus = useFocusHistory(timer)
  const fileInput = useRef<HTMLInputElement>(null)
  const { state } = timer
  const dateKey = timer.homework?.api.tree?.today ?? todayKey()
  const today = state.dailyStats[dateKey]
  const metrics = getBadgeMetrics(state)
  const diary = timer.homework?.diary
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = shift(dateKey, index - 6)
    return {
      label: index === 6 ? '今天' : `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`,
      minutes: (state.dailyStats[date]?.minutes ?? 0) + (diary?.trend[index]?.minutes ?? 0),
    }
  })
  const stats = { days, history: focus.history }
  return <>
    <section id="view-stats" className="view-panel active">
      <div className="metrics-4">
        <div className="metric-box">
          <div className="metric-emoji">🍅</div>
          <div>
            <div className="metric-val" id="stat-today-tomatoes">{(today?.tomatoes ?? 0) + (timer.homework?.earned ?? 0)}</div>
            <div className="metric-lbl">今日收获番茄</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "var(--secondary-soft)"}}>⏱️</div>
          <div>
            <div className="metric-val" id="stat-today-minutes">{(today?.minutes ?? 0) + (diary?.today.minutes ?? 0)} 分</div>
            <div className="metric-lbl">今日专注时长</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "var(--star-soft)"}}>🔥</div>
          <div>
            <div className="metric-val" id="stat-streak">{focus.loading || focus.error ? '—' : `${focus.streak} 天`}</div>
            <div className="metric-lbl">连续打卡天数</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "#ede9fe"}}>🌟</div>
          <div>
            <div className="metric-val" id="stat-total-tomatoes">{timer.preview ? metrics.totalTomatoes : diary?.earned ?? '—'}</div>
            <div className="metric-lbl">{timer.preview ? '累计总番茄数' : '钱包累计到账'}</div>
            {!timer.preview && <div className="text-sub">自由专注共 {metrics.totalTomatoes} 轮</div>}
          </div>
        </div>
      </div>

      <div className="section-grid-2">
        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">📈 最近 7 天专注曲线</div>
            <span className="text-sub">单位：专注分钟数</span>
          </div>
          <div className="chart-wrap" id="weekly-chart"><WeeklyChart model={stats} /></div>
        </div>

        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">📖 专注足迹记录</div>
            <div style={{"display": "flex", "gap": "6px", "flexWrap": "wrap"}}>
              <TomatoButton className="btn-toy btn-sm" id="btn-export-data" onClick={timer.exportData}>💾 导出备份</TomatoButton>
              <TomatoButton className="btn-toy btn-sm" id="btn-import-data" onClick={() => fileInput.current?.click()}>📥 导入备份</TomatoButton>
              <TomatoInput type="file" ref={fileInput} onChange={event => {
                const file = event.target.files?.[0]
                if (file) void timer.importData(file)
                event.target.value = ''
              }} id="import-file-input" accept=".json" style={{"display": "none"}} />
            </div>
          </div>
          {focus.loading && <p role="status">正在同步作业足迹…</p>}
          {focus.error && <p role="alert">作业足迹未同步完整，暂时无法计算连续天数。
            <TomatoButton className="btn-toy btn-sm" onClick={focus.retry}>重试</TomatoButton>
          </p>}
          <div className="history-list" id="history-list">
            {(!focus.loading && !focus.error || stats.history.length > 0) && <FocusHistory model={stats} />}
          </div>
        </div>
      </div>
    </section>
  </>
}
