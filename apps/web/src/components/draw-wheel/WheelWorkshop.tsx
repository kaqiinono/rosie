import { memo, useRef, useState } from 'react'
import type { WheelSession, WheelView } from './wheelSession'
import { EMOJI_CHOICES, KEYWORD_EMOJIS, PRESET_POOL } from './presets'
import { WheelHistory, WheelItems, type WheelCatalogView } from './WheelCatalog'

type Preferences = WheelView['preferences']

export function WheelHeader({ preferences, session, onHome }: {
  preferences: Preferences; session: WheelSession; onHome?: () => void
}) {
  return (
    <header className="top-bar">
      <div className="brand">
        <div className="brand-logo" data-wheel-part="brand-logo">🎡</div>
        <div>
          <div className="brand-title">
            <span data-wheel-part="app-title-text">星愿奇趣大转盘</span>
          </div>
          <div className="brand-sub" data-wheel-part="app-subtitle-text">点一点转盘，看看今天的幸运惊喜！</div>
        </div>
      </div>

      <div className="mode-switcher" role="group" aria-label="转盘模式切换">
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.mode === 'reward' ? 'mode-btn active' : 'mode-btn'} data-wheel-part="btn-mode-reward"
          aria-pressed={preferences.mode === 'reward'} onClick={() => session.switchMode('reward')} data-target-mode="reward" type="button">
          <span>🎁</span><span>幸运奖励转盘</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.mode === 'punishment' ? 'mode-btn active' : 'mode-btn'} data-wheel-part="btn-mode-punishment"
          aria-pressed={preferences.mode === 'punishment'} onClick={() => session.switchMode('punishment')} data-target-mode="punishment" type="button">
          <span>😜</span><span>欢乐惩罚转盘</span>
        </button>
      </div>


      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <div className="top-actions"><button className="pill-toggle" data-wheel-part="btn-home" onClick={onHome} type="button" aria-label="返回首页">⌂</button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.soundOn ? 'pill-toggle on' : 'pill-toggle'} data-wheel-part="btn-sound"
          aria-pressed={preferences.soundOn} onClick={() => void session.toggle('soundOn')} type="button" title="开启/关闭酷炫音效">
          <span data-wheel-part="sound-icon">{preferences.soundOn ? '🔊' : '🔇'}</span><span data-wheel-part="sound-text">{preferences.soundOn ? '音效开' : '音效关'}</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.voiceOn ? 'pill-toggle on' : 'pill-toggle'} data-wheel-part="btn-voice"
          aria-pressed={preferences.voiceOn} onClick={() => void session.toggle('voiceOn')} type="button" title="语音读出抽中结果">
          <span>🗣️</span><span>语音播报</span>
        </button>
      </div>
    </header>
  )
}

type WorkshopProps = { mode: Preferences['mode']; catalog: WheelCatalogView; session: WheelSession }

export const WheelWorkshop = memo(function WheelWorkshop({ mode, catalog, session }: WorkshopProps) {
  const reward = mode === 'reward'
  const [history, setHistory] = useState(false)
  const [weight, setWeight] = useState(1)
  const [icon, setIcon] = useState<{ mode: Preferences['mode']; emoji: string } | null>(null)
  const emoji = icon?.mode === mode ? icon.emoji : reward ? '🎁' : '😜'
  const [picker, setPicker] = useState(false)
  const [offset, setOffset] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const pool = PRESET_POOL[mode]
  const count = catalog.entries.filter(item => item.enabled && !item.reserved).length
  function changeTab(showHistory: boolean) {
    setHistory(showHistory)
    setPicker(false)
    session.pop(540)
  }
  function closePicker() {
    setPicker(false)
    trigger.current?.focus()
  }
  return (
    <aside className="panel-card">
      <div className="panel-tabs">
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={history ? 'tab-btn' : 'tab-btn active'} data-wheel-part="tab-edit" type="button" aria-pressed={!history} onClick={() => changeTab(false)}>
          <span>🎨 转盘工坊</span>
          <span className="badge-count" data-wheel-part="active-slice-badge">{count}</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={history ? 'tab-btn active' : 'tab-btn'} data-wheel-part="tab-history" type="button" aria-pressed={history} onClick={() => changeTab(true)}>
          <span>🏆 战绩小本本</span>
          <span className="badge-count" data-wheel-part="history-count-badge">{catalog.history.length}</span>
        </button>
      </div>

      <div data-wheel-part="view-edit" className={history ? 'hidden' : undefined} style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
        <form className="add-box" data-wheel-part="add-item-form" noValidate
          onKeyDown={event => {
            if (event.key === 'Escape' && picker) { event.stopPropagation(); closePicker() }
          }}
          onSubmit={async event => {
            event.preventDefault()
            const field = input.current
            if (!field) return
            if (await session.add(field.value, emoji, weight)) {
              field.value = ''
              session.setAdding(false)
              setIcon(null)
              setPicker(false)
            }
            field.focus()
          }}>
          <div className="add-box-title">
            <span data-wheel-part="add-box-heading">{reward ? '✨ 添加新奖励到转盘' : '😈 添加新惩罚到转盘'}</span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }} data-wheel-part="add-tip">添加后立即上盘</span>
          </div>

          <div className="add-input-row">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="emoji-trigger" data-wheel-part="btn-emoji-pick" type="button" title="更换可爱图标" ref={trigger} aria-expanded={picker} onClick={() => setPicker(!picker)}>{emoji}</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <input
              className="text-input"
              data-wheel-part="input-item-name"
              type="text"
              maxLength={100} aria-label="奖惩名称"
              autoComplete="off"
              ref={input}
              placeholder={reward ? '输入奖励，例如：吃一个冰淇淋...' : '输入惩罚，例如：学小青蛙跳5下...'}
              onChange={event => {
                const value = event.target.value.toLowerCase()
                session.setAdding(Boolean(value))
                const rule = KEYWORD_EMOJIS.find(rule => rule.keys.some(key => value.includes(key)))
                if (rule) setIcon({ mode, emoji: rule.emoji })
              }}
            />
          </div>

          <div className="add-options-row">
            <div className="weight-pills">
              <span className="weight-label">中奖占比:</span>
              {['1x 标准', '2x 翻倍', '3x 超大'].map((label, i) => (
                // native-ok: 转盘复刻保留原控件样式。
                <button key={label} className={weight === i + 1 ? 'w-pill active' : 'w-pill'} type="button"
                  aria-pressed={weight === i + 1} onClick={() => {
                    setWeight(i + 1)
                    session.pop(520 + (i + 1) * 60)
                  }}>{label}</button>
              ))}
            </div>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-add-submit" type="submit">
              <span>➕</span><span>添加到转盘</span>
            </button>
          </div>

          <div className={picker ? 'emoji-popover open' : 'emoji-popover'} data-wheel-part="emoji-popover">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", fontWeight: "900", color: "var(--text-sub)" }}>
              <span>挑选一个超酷的表情图标 👇</span>
              {/* native-ok: 转盘复刻保留原控件样式。 */}
              <button type="button" data-wheel-part="btn-close-emoji" onClick={closePicker} style={{ border: "none", background: "none", color: "var(--text-sub)", fontWeight: "900", cursor: "pointer" }}>✕ 关闭</button>
            </div>
            <div className="emoji-grid" data-wheel-part="emoji-grid">
              {EMOJI_CHOICES[mode].map((choice, index) => (
                // native-ok: 转盘复刻保留原控件样式。
                <button key={index} className="emoji-opt" type="button" onClick={() => {
                  setIcon({ mode, emoji: choice })
                  session.pop(700)
                  closePicker()
                }}>{choice}</button>
              ))}
            </div>
          </div>
        </form>

        <div className="presets-section">
          <div className="presets-header">
            <span data-wheel-part="presets-title">💡 {reward ? '趣味奖励' : '爆笑惩罚'}灵感（点一下就进转盘）</span>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-refresh-presets" onClick={() => { setOffset(offset + 6); session.pop(600) }} type="button">🎲 换一批</button>
          </div>
          <div className="preset-chips" data-wheel-part="preset-chips">
            {Array.from({ length: 6 }, (_, i) => {
              const item = pool[(offset + i) % pool.length]
              // native-ok: 转盘复刻保留原控件样式。
              return <button className="preset-chip" key={i} type="button" onClick={() => void session.add(item.text, item.emoji)}>
                {item.emoji} {item.text} +
              </button>
            })}
          </div>
        </div>

        <div className="list-toolbar">
          <div className="list-stats" data-wheel-part="list-stats">当前转盘共 {count} 个有效格（总计 {catalog.entries.length} 项）</div>
          <div className="mini-tools">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-shuffle" onClick={session.shuffle} type="button" title="打乱转盘格子排列顺序">🔀 洗牌</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-enable-all" onClick={session.enableAll} type="button" title="恢复所有已停用的格子">👀 全亮</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-reset-default" onClick={session.reset} type="button" title="恢复成默认趣味列表">♻️ 恢复默认</button>
          </div>
        </div>

        <div className="items-list"><WheelItems view={catalog} /></div>
      </div>

      <div data-wheel-part="view-history" className={history ? undefined : 'hidden'} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div className="history-stats-grid">
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-spins">{catalog.history.length}</div>
            <div className="stat-lbl">🎡 累计转盘次数</div>
          </div>
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-rewards">{catalog.history.filter(item => item.mode === 'reward').length}</div>
            <div className="stat-lbl">🎁 抽中奖励数</div>
          </div>
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-punishments">{catalog.history.filter(item => item.mode === 'punishment' && item.done).length}</div>
            <div className="stat-lbl">😜 完成惩罚数</div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: "800", color: "var(--text-sub)" }}>点击右侧印章可打卡“已兑现 / 已完成”！</span>
          {/* native-ok: 转盘复刻保留原控件样式。 */}
          <button className="mini-btn" data-wheel-part="btn-clear-history" onClick={session.clearHistory} type="button">🧹 清空记录</button>
        </div>

        <div className="history-list"><WheelHistory view={catalog} /></div>
      </div>
    </aside>
  )
})
