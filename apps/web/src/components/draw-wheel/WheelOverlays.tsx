export function WheelResult({ titleId }: { titleId: string }) {
  return (
    <div className="modal-backdrop" data-wheel-part="result-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
      <div className="result-card">
        <div className="sunburst-bg"></div>
        <div className="result-inner">
          <div className="result-pill" data-wheel-part="modal-badge">🎁 幸运大奖降临！</div>
          <div className="result-emoji-big" data-wheel-part="modal-emoji">🍦</div>
          <div className="result-title" id={titleId} data-wheel-part="modal-title">吃一个美味冰淇淋</div>
          <div className="result-desc" data-wheel-part="modal-desc">太棒啦！快去找爸爸妈妈兑现你的超级奖励吧！</div>
          <div className="result-meta" data-wheel-part="modal-meta">中奖概率 12.5% · 已自动记录到战绩小本本</div>
          <div className="result-actions">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-secondary" data-wheel-part="modal-btn-done" type="button">
              <span>🌟</span><span data-wheel-part="modal-btn-done-text">收下并打卡！</span>
            </button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-arcade" data-wheel-part="modal-btn-again" type="button" style={{ padding: "11px 16px", fontSize: "15px" }}>
              <span>🔄</span><span>再转一次！</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WheelToast() {
  return (
    <div className="toast-box" data-wheel-part="toast-box" role="status" aria-live="polite">
      <span data-wheel-part="toast-icon">✨</span>
      <span data-wheel-part="toast-text">提示内容</span>
    </div>
  )
}

export function WheelStatus() {
  return <>
    <div className="save-indicator" data-wheel-part="save-indicator" role="status" hidden>正在保存…</div>
    <div className="recovery-bar" data-wheel-part="recovery" role="alert" hidden>
      <span data-wheel-part="recovery-text" />
      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <button type="button" data-wheel-part="reload" className="btn-secondary">重新读取</button>
    </div>
  </>
}
