import { TomatoButton, TomatoInput, TomatoSelect } from './TomatoControls'
import { Badges, CouponShop, FocusHistory, RedeemedCoupons, TaskList, WeeklyChart,
  type TomatoRewardList, type TomatoStatsList, type TomatoTaskList } from './TomatoLists'

export function TomatoDecorations() {
  return <>
    <canvas id="confetti-canvas"></canvas>

    {/* Soft Background Atmosphere */}
    <div className="sky-decor" aria-hidden="true">
      <div className="cloud cloud-1"></div>
      <div className="cloud cloud-2"></div>
      <div className="cloud cloud-3"></div>
    </div>
    <div className="dot-pattern" aria-hidden="true"></div>
    <div className="toast-stack" id="toast-stack" aria-live="polite"></div>
  </>
}

export function TimerHeader() {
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
        <TomatoButton className="nav-pill active" data-tab="timer">⏱️ 专注计时</TomatoButton>
        <TomatoButton className="nav-pill" data-tab="rewards">🎁 奖励屋</TomatoButton>
        <TomatoButton className="nav-pill" data-tab="stats">📊 成长日记</TomatoButton>
      </nav>

      <div className="header-actions">
        <div className="stat-pill stars" id="header-stars" title="我的专注星星">⭐ <span id="star-count">0</span></div>
        <div className="stat-pill tomatoes" id="header-today-tomatoes" title="今日收获番茄">🍅 <span id="today-tomato-count">0</span></div>
        <TomatoButton className="btn-toy btn-sm" id="btn-open-sound" title="白噪音工坊">🎵 音效</TomatoButton>
        <TomatoButton className="btn-toy btn-sm" id="btn-open-settings" title="番茄钟设置">⚙️ 设置</TomatoButton>
      </div>
    </header>
  </>
}

export function FocusPanel({ tasks }: { tasks?: TomatoTaskList }) {
  return <>
    <main id="view-timer" className="view-panel active">
      <div className="timer-grid">
        {/* Left: Primary Timer Stage */}
        <section className="card timer-card">
          <div className="mode-switcher" role="tablist" aria-label="计时模式">
            <TomatoButton className="mode-btn active" data-mode="focus">🍅 专注学习</TomatoButton>
            <TomatoButton className="mode-btn" data-mode="shortBreak">🌱 短暂休息</TomatoButton>
            <TomatoButton className="mode-btn" data-mode="longBreak">🌈 大大休息</TomatoButton>
          </div>

          <div className="presets-strip" id="presets-strip"></div>

          <div className="active-task-pill" id="active-task-banner">
            <span>📌</span>
            <span className="active-task-text" id="active-task-label">点击右侧选一个小任务，或直接开始专注吧~</span>
          </div>

          {/* Circular Ring + Animated SVG Buddy */}
          <div className="hero-stage">
            <svg className="ring-svg" viewBox="0 0 280 280" aria-hidden="true">
              <circle className="ring-track" cx="140" cy="140" r="122" />
              <circle className="ring-progress" id="ring-progress" cx="140" cy="140" r="122" />
            </svg>
            <div className="mascot-wrap" id="mascot-stage" title="点点我会有惊喜哦！"></div>
          </div>

          <div className="mascot-speech" id="mascot-speech">咕噜小番茄准备好陪你出发啦！</div>
          <div className="countdown-text" id="countdown-display" role="timer">25:00</div>

          {/* 5-Stage Tomato Sprout Growth Indicator */}
          <div className="growth-bar" id="growth-bar">
            <div className="growth-stages">
              <div className="growth-step" data-stage="0"><span className="emoji">🌱</span><span>小种子</span></div>
              <div className="growth-step" data-stage="1"><span className="emoji">🌿</span><span>冒新芽</span></div>
              <div className="growth-step" data-stage="2"><span className="emoji">🌼</span><span>开小花</span></div>
              <div className="growth-step" data-stage="3"><span className="emoji">🍏</span><span>青番茄</span></div>
              <div className="growth-step" data-stage="4"><span className="emoji">🍅</span><span>熟透啦</span></div>
            </div>
            <div className="growth-track"><div className="growth-fill" id="growth-fill"></div></div>
          </div>

          {/* Cycle Round Dots */}
          <div className="cycle-row">
            <span id="cycle-label">第 1 / 4 轮</span>
            <div className="cycle-dots" id="cycle-dots"></div>
          </div>

          {/* Main Controls */}
          <div className="controls-row">
            <TomatoButton className="btn-toy btn-primary btn-main-start" id="btn-start-pause">▶️ 开始专注</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-reset" data-full-timer-control="" title="重新开始 (R)">🔄 重置</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-plus-5" data-full-timer-control="" title="加 5 分钟">➕ 5分</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-skip" data-full-timer-control="" title="跳到下一阶段 (S)">⏭️ 跳过</TomatoButton>
            <TomatoButton className="btn-toy" id="btn-zen" title="进入沉浸全屏模式 (F)">🖥️ 全屏</TomatoButton>
          </div>

          {/* Break Wellness Tip (shown during breaks) */}
          <div className="wellness-box" id="wellness-box" style={{"display": "none"}}>
            <div className="wellness-left">
              <div className="breath-orb" aria-hidden="true"></div>
              <div>
                <div style={{"fontSize": "12px", "opacity": "0.85"}}>🧘 课间护眼与伸展小贴士</div>
                <div id="wellness-tip-text">看看窗外远处的树叶 20 秒，让小眼睛休息一下~</div>
              </div>
            </div>
            <TomatoButton className="btn-toy btn-sm" id="btn-next-tip">换一条 ✨</TomatoButton>
          </div>
        </section>

        {/* Right: Tasks + Ambient Sound Shortcut */}
        <div className="side-stack">
          <section className="card panel-card">
            <div className="panel-header">
              <div className="panel-title">📝 今日小任务清单</div>
              <div style={{"display": "flex", "gap": "6px"}}>
                <TomatoButton className="btn-toy btn-sm" id="btn-load-sample-tasks">✨ 推荐计划</TomatoButton>
                <TomatoButton className="btn-toy btn-sm" id="btn-clear-done-tasks">🧹 清理已完成</TomatoButton>
              </div>
            </div>

            <form className="task-form" id="task-form">
              <div className="task-input-row">
                <TomatoInput className="input-cute" id="task-input" type="text" maxLength={40} placeholder="写下想完成的小目标（如：写数学作业）" />
                <TomatoButton type="submit" className="btn-toy btn-primary btn-sm" style={{"whiteSpace": "nowrap"}}>添加</TomatoButton>
              </div>
              <div className="task-meta-row">
                <div className="sticker-picker" id="sticker-picker" aria-label="选择任务图标"></div>
                <div className="est-picker">
                  <span>预计：</span>
                  <TomatoButton type="button" className="est-btn selected" data-est="1">1🍅</TomatoButton>
                  <TomatoButton type="button" className="est-btn" data-est="2">2🍅</TomatoButton>
                  <TomatoButton type="button" className="est-btn" data-est="3">3🍅</TomatoButton>
                  <TomatoButton type="button" className="est-btn" data-est="4">4🍅</TomatoButton>
                </div>
              </div>
            </form>

            <div className="task-list" id="task-list"><TaskList model={tasks} /></div>
          </section>

          {/* Cozy Ambient Sound Quick Bar */}
          <section className="card panel-card">
            <div className="panel-header">
              <div className="panel-title">🎧 专注白噪音伴侣</div>
              <TomatoButton className="btn-toy btn-sm" id="btn-mute-all-ambient">🔇 全部静音</TomatoButton>
            </div>
            <div className="ambient-quick-grid" id="ambient-quick-grid"></div>
            <div className="volume-row">
              <span>🔊 音量</span>
              <TomatoInput type="range" id="ambient-master-vol" min="0" max="100" defaultValue="45" style={{"flex": "1"}} />
              <span id="ambient-vol-val">45%</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  </>
}

export function RewardsPanel({ rewards }: { rewards?: TomatoRewardList }) {
  return <>
    <section id="view-rewards" className="view-panel">
      <div className="section-grid-2">
        {/* Left: Achievement Badges */}
        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">🏅 成长荣誉小勋章</div>
            <span className="text-sub" id="badge-unlocked-count">已解锁 0 / 8</span>
          </div>
          <div className="badge-grid" id="badge-grid"><Badges model={rewards} /></div>
        </div>

        {/* Right: Parent-Kid Wish Coupons */}
        <div className="card panel-card">
          <div className="panel-header">
            <div className="panel-title">🎟️ 亲子心愿兑换屋</div>
            <TomatoButton className="btn-toy btn-sm" id="btn-add-coupon">➕ 添加心愿 (家长)</TomatoButton>
          </div>
          <p className="text-sub" style={{"marginBottom": "12px"}}>每完成 1 次专注可获得 5⭐，完成小任务额外 +2⭐！攒够星星就可以向爸爸妈妈兑换心愿券啦~</p>

          <div className="coupon-list" id="coupon-shop-list"><CouponShop model={rewards} /></div>

          <div className="divider"></div>
          <div className="panel-header" style={{"marginBottom": "8px"}}>
            <div className="panel-title" style={{"fontSize": "15.5px"}}>✨ 已兑换的心愿券</div>
            <span className="text-sub">给爸爸妈妈看即可兑现</span>
          </div>
          <div className="coupon-list" id="redeemed-coupon-list"><RedeemedCoupons model={rewards} /></div>
        </div>
      </div>
    </section>
  </>
}

export function StatsPanel({ stats }: { stats?: TomatoStatsList }) {
  return <>
    <section id="view-stats" className="view-panel">
      <div className="metrics-4">
        <div className="metric-box">
          <div className="metric-emoji">🍅</div>
          <div>
            <div className="metric-val" id="stat-today-tomatoes">0</div>
            <div className="metric-lbl">今日收获番茄</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "var(--secondary-soft)"}}>⏱️</div>
          <div>
            <div className="metric-val" id="stat-today-minutes">0 分</div>
            <div className="metric-lbl">今日专注时长</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "var(--star-soft)"}}>🔥</div>
          <div>
            <div className="metric-val" id="stat-streak">0 天</div>
            <div className="metric-lbl">连续打卡天数</div>
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-emoji" style={{"background": "#ede9fe"}}>🌟</div>
          <div>
            <div className="metric-val" id="stat-total-tomatoes">0</div>
            <div className="metric-lbl">累计总番茄数</div>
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
              <TomatoButton className="btn-toy btn-sm" id="btn-export-data">💾 导出备份</TomatoButton>
              <TomatoButton className="btn-toy btn-sm" id="btn-import-data">📥 导入备份</TomatoButton>
              <TomatoInput type="file" id="import-file-input" accept=".json" style={{"display": "none"}} />
            </div>
          </div>
          <div className="history-list" id="history-list"><FocusHistory model={stats} /></div>
        </div>
      </div>
    </section>
  </>
}

export function TimerOverlays() {
  return <>
    {/* ZEN FULLSCREEN OVERLAY */}
    <div className="zen-overlay" id="zen-overlay" role="dialog" aria-modal="true" aria-label="沉浸专注大屏">
      <TomatoButton className="btn-toy zen-exit-btn" id="btn-exit-zen">✖️ 退出大屏</TomatoButton>
      <div className="active-task-pill has-task" id="zen-task-pill" style={{"marginBottom": "18px"}}>🍅 正在专注</div>
      <div id="zen-mascot-slot" style={{"width": "210px", "height": "210px", "display": "grid", "placeItems": "center"}}></div>
      <div className="zen-countdown" id="zen-countdown" role="timer">25:00</div>
      <div className="mascot-speech" id="zen-speech" style={{"marginBottom": "20px"}}>安静专注中，小番茄正在努力长大~</div>
      <div className="controls-row">
        <TomatoButton className="btn-toy btn-primary btn-main-start" id="btn-zen-start-pause">⏸️ 暂停一下</TomatoButton>
        <TomatoButton className="btn-toy" id="btn-zen-reset" data-full-timer-control="">🔄 重置</TomatoButton>
      </div>
    </div>

    {/* SETTINGS MODAL */}
    <div className="modal-backdrop" id="modal-settings">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="番茄钟设置">
        <div className="modal-header">
          <div className="modal-title">⚙️ 小番茄设置中心</div>
          <TomatoButton className="btn-toy btn-sm" data-close-modal="modal-settings">关闭</TomatoButton>
        </div>

        <div className="setting-row">
          <span>🍅 专注时长（分钟）</span>
          <div className="stepper">
            <TomatoButton type="button" data-step="focusMinutes" data-delta="-1">−</TomatoButton>
            <span id="set-focusMinutes">25</span>
            <TomatoButton type="button" data-step="focusMinutes" data-delta="1">+</TomatoButton>
          </div>
        </div>
        <div className="setting-row">
          <span>🌱 短暂休息（分钟）</span>
          <div className="stepper">
            <TomatoButton type="button" data-step="shortBreakMinutes" data-delta="-1">−</TomatoButton>
            <span id="set-shortBreakMinutes">5</span>
            <TomatoButton type="button" data-step="shortBreakMinutes" data-delta="1">+</TomatoButton>
          </div>
        </div>
        <div className="setting-row">
          <span>🌈 大大休息（分钟）</span>
          <div className="stepper">
            <TomatoButton type="button" data-step="longBreakMinutes" data-delta="-1">−</TomatoButton>
            <span id="set-longBreakMinutes">15</span>
            <TomatoButton type="button" data-step="longBreakMinutes" data-delta="1">+</TomatoButton>
          </div>
        </div>
        <div className="setting-row">
          <span>🔁 几轮后开启大大休息</span>
          <div className="stepper">
            <TomatoButton type="button" data-step="longBreakInterval" data-delta="-1">−</TomatoButton>
            <span id="set-longBreakInterval">4</span>
            <TomatoButton type="button" data-step="longBreakInterval" data-delta="1">+</TomatoButton>
          </div>
        </div>

        <div className="setting-row">
          <span>🔔 完成提示铃声</span>
          <div style={{"display": "flex", "gap": "6px", "alignItems": "center"}}>
            <TomatoSelect id="set-chime-style" className="input-cute" style={{"padding": "6px 10px", "width": "auto"}}>
              <option value="marimba">🎵 木琴叮咚</option>
              <option value="musicbox">🎼 梦幻八音盒</option>
              <option value="twinkle">⭐ 小星星旋律</option>
              <option value="bell">🔔 温柔风铃</option>
            </TomatoSelect>
            <TomatoButton className="btn-toy btn-sm" id="btn-test-chime">试听</TomatoButton>
          </div>
        </div>

        <div className="setting-row">
          <span>🗣️ 可爱语音加油播报</span>
          <TomatoButton className="switch" id="toggle-voice" role="switch" aria-checked="true"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>🔊 按键啵啵音效</span>
          <TomatoButton className="switch" id="toggle-ui-sound" role="switch" aria-checked="true"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>🎧 休息时自动暂停白噪音</span>
          <TomatoButton className="switch" id="toggle-ambient-focus-only" role="switch" aria-checked="true"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>⏭️ 专注结束自动进入休息</span>
          <TomatoButton className="switch" id="toggle-auto-break" role="switch" aria-checked="false"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>🛡️ 守护模式（提前停止需确认）</span>
          <TomatoButton className="switch" id="toggle-strict-guard" role="switch" aria-checked="true"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>🔒 家长数学小锁（添加奖励/重置时验证）</span>
          <TomatoButton className="switch" id="toggle-parent-lock" role="switch" aria-checked="true"></TomatoButton>
        </div>
        <div className="setting-row">
          <span>📣 桌面系统提醒权限</span>
          <TomatoButton className="btn-toy btn-sm" id="btn-request-notif">开启提醒</TomatoButton>
        </div>
        <div className="setting-row">
          <span style={{"color": "#c53030"}}>🗑️ 清空全部本地数据</span>
          <TomatoButton className="btn-toy btn-sm" id="btn-reset-all-data" style={{"color": "#c53030"}}>重置数据</TomatoButton>
        </div>
      </div>
    </div>

    {/* SOUND STUDIO MODAL */}
    <div className="modal-backdrop" id="modal-sound">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="白噪音调音台">
        <div className="modal-header">
          <div className="modal-title">🎵 专注白噪音小工坊</div>
          <TomatoButton className="btn-toy btn-sm" data-close-modal="modal-sound">关闭</TomatoButton>
        </div>
        <p className="text-sub" style={{"marginBottom": "14px"}}>可以同时混搭多种大自然声音哦！比如「窗边小雨 + 暖暖壁炉」超级助眠又专注~</p>
        <div id="sound-studio-list" style={{"display": "flex", "flexDirection": "column", "gap": "10px"}}></div>
      </div>
    </div>

    {/* CELEBRATION MODAL */}
    <div className="modal-backdrop" id="modal-celebration">
      <div className="modal-card" style={{"textAlign": "center"}} role="dialog" aria-modal="true" aria-label="完成庆祝">
        <div id="celeb-mascot" style={{"width": "150px", "height": "150px", "margin": "0 auto"}}></div>
        <h2 id="celeb-title" style={{"fontSize": "24px", "fontWeight": "900", "margin": "6px 0"}}>太棒啦！收获小番茄！</h2>
        <p id="celeb-subtitle" className="text-sub" style={{"fontSize": "15px", "marginBottom": "14px"}}></p>
        <div id="celeb-rewards-box" style={{"background": "var(--surface-soft)", "border": "2px solid var(--border-soft)", "borderRadius": "20px", "padding": "14px", "marginBottom": "16px"}}></div>
        <div className="controls-row">
          <TomatoButton className="btn-toy btn-green btn-main-start" id="btn-celeb-next">🌱 开始休息吧</TomatoButton>
          <TomatoButton className="btn-toy" data-close-modal="modal-celebration">留在这里</TomatoButton>
        </div>
      </div>
    </div>

    {/* EARLY STOP GUARD MODAL */}
    <div className="modal-backdrop" id="modal-guard">
      <div className="modal-card" style={{"maxWidth": "420px", "textAlign": "center"}} role="dialog" aria-modal="true" aria-label="确认提前结束">
        <div style={{"fontSize": "48px", "marginBottom": "6px"}}>🍅💦</div>
        <h3 style={{"fontSize": "20px", "fontWeight": "900", "marginBottom": "8px"}}>小番茄还在努力长大呢！</h3>
        <p className="text-sub" id="guard-msg" style={{"marginBottom": "18px"}}>现在重置或跳过的话，这颗正在生长的小番茄就不会计入收获哦~ 确定要继续吗？</p>
        <div className="controls-row">
          <TomatoButton className="btn-toy btn-primary" data-close-modal="modal-guard">继续专注 💪</TomatoButton>
          <TomatoButton className="btn-toy" id="btn-guard-confirm">确定放弃</TomatoButton>
        </div>
      </div>
    </div>

    {/* PARENT MATH GATE & ADD COUPON MODAL */}
    <div className="modal-backdrop" id="modal-parent-gate">
      <div className="modal-card" style={{"maxWidth": "420px"}} role="dialog" aria-modal="true" aria-label="家长验证">
        <div className="modal-header">
          <div className="modal-title">🔒 家长小验证</div>
          <TomatoButton className="btn-toy btn-sm" data-close-modal="modal-parent-gate">取消</TomatoButton>
        </div>
        <p className="text-sub" style={{"marginBottom": "12px"}}>请爸爸妈妈算出下面这道题，就能进入管理啦：</p>
        <div style={{"fontSize": "26px", "fontWeight": "900", "textAlign": "center", "padding": "14px", "background": "var(--surface-soft)", "borderRadius": "18px", "marginBottom": "12px"}} id="parent-math-question">8 × 7 = ?</div>
        <div style={{"display": "flex", "gap": "8px"}}>
          <TomatoInput type="number" className="input-cute" id="parent-math-answer" placeholder="输入答案" />
          <TomatoButton className="btn-toy btn-primary" id="btn-parent-verify">确认</TomatoButton>
        </div>
      </div>
    </div>

    {/* ADD COUPON MODAL */}
    <div className="modal-backdrop" id="modal-add-coupon">
      <div className="modal-card" style={{"maxWidth": "440px"}} role="dialog" aria-modal="true" aria-label="新增亲子心愿">
        <div className="modal-header">
          <div className="modal-title">🎁 添加亲子心愿券</div>
          <TomatoButton className="btn-toy btn-sm" data-close-modal="modal-add-coupon">关闭</TomatoButton>
        </div>
        <form id="coupon-form" style={{"display": "flex", "flexDirection": "column", "gap": "12px"}}>
          <div>
            <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>选择可爱图标</label>
            <div className="sticker-picker" id="coupon-icon-picker"></div>
          </div>
          <div>
            <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>心愿内容</label>
            <TomatoInput type="text" className="input-cute" id="coupon-title-input" maxLength={32} placeholder="例如：周末去动物园玩！" required />
          </div>
          <div>
            <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>需要星星数量（⭐）</label>
            <TomatoInput type="number" className="input-cute" id="coupon-cost-input" min="5" max="200" defaultValue="20" required />
          </div>
          <TomatoButton type="submit" className="btn-toy btn-star">✨ 创建心愿券</TomatoButton>
        </form>
      </div>
    </div>
  </>
}

