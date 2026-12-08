export function WheelStage({ compact }: { compact: boolean }) {
  return (
    <section className="stage-card">
      <div hidden={compact} className="mascot-row">
        <div className="mascot-avatar" data-wheel-part="mascot-avatar" role="button" tabIndex={0} aria-label="吉祥物打招呼" title="点我打招呼！"></div>
        <div className="speech-bubble" data-wheel-part="mascot-speech" aria-live="polite">
          欢迎来到幸运奖励乐园！点击转盘就能抽奖啦，长按还能蓄力发射哦！✨
        </div>
      </div>

      <div className="wheel-stage" data-wheel-part="wheel-stage" role="button" tabIndex={0} aria-label="转动幸运转盘" title="点击转盘抽奖！长按蓄力超高速旋转！">
        <div className="wheel-halo"></div>
        <canvas data-wheel-part="wheel-canvas"></canvas>
        <div className="wheel-center-btn" data-wheel-part="wheel-center-btn">
          <span className="cap-emoji" data-wheel-part="cap-emoji">🎁</span>
          <span className="cap-label" data-wheel-part="cap-label">点我抽奖</span>
        </div>
      </div>

      <div hidden={compact} className="power-bar-wrap">
        <div className="power-header">
          <span data-wheel-part="power-status-text">⚡ 蓄力发射槽（直接点转盘即可开转，按住可蓄力加速）</span>
          <span data-wheel-part="power-pct">0%</span>
        </div>
        <div className="power-track">
          <div className="power-fill" data-wheel-part="power-fill"></div>
        </div>
      </div>

      <div hidden={compact} className="spin-controls">
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="btn-arcade" data-wheel-part="btn-main-spin" type="button">
          <span>🚀</span><span data-wheel-part="btn-main-spin-text">立即转动抽奖！</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="btn-secondary" data-wheel-part="btn-mystery-toggle" type="button" title="隐藏转盘内容，变成神秘盲盒转盘">
          <span>🙈</span><span>盲盒模式</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="btn-secondary" data-wheel-part="btn-norepeat-toggle" type="button" title="抽中后自动从本轮转盘移出，避免重复">
          <span>🎯</span><span>抽后移出</span>
        </button>
      </div>
    </section>
  )
}
