import { WheelHistory, WheelItems, type WheelCatalogView } from './WheelCatalog'

export function WheelHeader() {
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
        <button className="mode-btn active" data-wheel-part="btn-mode-reward" data-target-mode="reward" type="button">
          <span>🎁</span><span>幸运奖励转盘</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="mode-btn" data-wheel-part="btn-mode-punishment" data-target-mode="punishment" type="button">
          <span>😜</span><span>欢乐惩罚转盘</span>
        </button>
      </div>


      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <div className="top-actions"><button className="pill-toggle" data-wheel-part="btn-home" type="button" aria-label="返回首页">⌂</button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="pill-toggle on" data-wheel-part="btn-sound" type="button" title="开启/关闭酷炫音效">
          <span data-wheel-part="sound-icon">🔊</span><span data-wheel-part="sound-text">音效开</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="pill-toggle" data-wheel-part="btn-voice" type="button" title="语音读出抽中结果">
          <span>🗣️</span><span>语音播报</span>
        </button>
      </div>
    </header>
  )
}

export function WheelWorkshop({ catalog }: { catalog: WheelCatalogView | null }) {
  return (
    <aside className="panel-card">
      <div className="panel-tabs">
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="tab-btn active" data-wheel-part="tab-edit" type="button" aria-pressed="true">
          <span>🎨 转盘工坊</span>
          <span className="badge-count" data-wheel-part="active-slice-badge">8</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="tab-btn" data-wheel-part="tab-history" type="button" aria-pressed="false">
          <span>🏆 战绩小本本</span>
          <span className="badge-count" data-wheel-part="history-count-badge">0</span>
        </button>
      </div>

      <div data-wheel-part="view-edit" style={{ display: "flex", flexDirection: "column", gap: "13px" }}>
        <form className="add-box" data-wheel-part="add-item-form" noValidate>
          <div className="add-box-title">
            <span data-wheel-part="add-box-heading">✨ 添加新奖励到转盘</span>
            <span style={{ fontSize: "12px", color: "var(--text-muted)" }} data-wheel-part="add-tip">添加后立即上盘</span>
          </div>

          <div className="add-input-row">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="emoji-trigger" data-wheel-part="btn-emoji-pick" type="button" title="更换可爱图标">🎁</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <input
              className="text-input"
              data-wheel-part="input-item-name"
              type="text"
              maxLength={100} aria-label="奖惩名称"
              autoComplete="off"
              placeholder="输入奖励，例如：吃一个冰淇淋..."
            />
          </div>

          <div className="add-options-row">
            <div className="weight-pills">
              <span className="weight-label">中奖占比:</span>
              {/* native-ok: 转盘复刻保留原控件样式。 */}
              <button className="w-pill active" data-weight="1" type="button">1x 标准</button>
              {/* native-ok: 转盘复刻保留原控件样式。 */}
              <button className="w-pill" data-weight="2" type="button">2x 翻倍</button>
              {/* native-ok: 转盘复刻保留原控件样式。 */}
              <button className="w-pill" data-weight="3" type="button">3x 超大</button>
            </div>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-add-submit" type="submit">
              <span>➕</span><span>添加到转盘</span>
            </button>
          </div>

          <div className="emoji-popover" data-wheel-part="emoji-popover">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px", fontWeight: "900", color: "var(--text-sub)" }}>
              <span>挑选一个超酷的表情图标 👇</span>
              {/* native-ok: 转盘复刻保留原控件样式。 */}
              <button type="button" data-wheel-part="btn-close-emoji" style={{ border: "none", background: "none", color: "var(--text-sub)", fontWeight: "900", cursor: "pointer" }}>✕ 关闭</button>
            </div>
            <div className="emoji-grid" data-wheel-part="emoji-grid"></div>
          </div>
        </form>

        <div className="presets-section">
          <div className="presets-header">
            <span data-wheel-part="presets-title">💡 趣味灵感一键加（点一下就进转盘）</span>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-refresh-presets" type="button">🎲 换一批</button>
          </div>
          <div className="preset-chips" data-wheel-part="preset-chips"></div>
        </div>

        <div className="list-toolbar">
          <div className="list-stats" data-wheel-part="list-stats">当前转盘共 8 个有效格</div>
          <div className="mini-tools">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-shuffle" type="button" title="打乱转盘格子排列顺序">🔀 洗牌</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-enable-all" type="button" title="恢复所有已停用的格子">👀 全亮</button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="mini-btn" data-wheel-part="btn-reset-default" type="button" title="恢复成默认趣味列表">♻️ 恢复默认</button>
          </div>
        </div>

        <div className="items-list"><WheelItems view={catalog} /></div>
      </div>

      <div data-wheel-part="view-history" className="hidden" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div className="history-stats-grid">
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-spins">0</div>
            <div className="stat-lbl">🎡 累计转盘次数</div>
          </div>
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-rewards">0</div>
            <div className="stat-lbl">🎁 抽中奖励数</div>
          </div>
          <div className="stat-box">
            <div className="stat-num" data-wheel-part="stat-total-punishments">0</div>
            <div className="stat-lbl">😜 完成惩罚数</div>
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: "800", color: "var(--text-sub)" }}>点击右侧印章可打卡“已兑现 / 已完成”！</span>
          {/* native-ok: 转盘复刻保留原控件样式。 */}
          <button className="mini-btn" data-wheel-part="btn-clear-history" type="button">🧹 清空记录</button>
        </div>

        <div className="history-list"><WheelHistory view={catalog} /></div>
      </div>
    </aside>
  )
}
