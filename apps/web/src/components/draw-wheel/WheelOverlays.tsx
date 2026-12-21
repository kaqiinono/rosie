import { useEffect, useId, useRef } from 'react'
import type { WheelSession, WheelView } from './wheelSession'

export function WheelResult({ result, busy, session }: {
  result: NonNullable<WheelView['result']>; busy: boolean; session: WheelSession
}) {
  const titleId = useId()
  const first = useRef<HTMLButtonElement>(null)
  const last = useRef<HTMLButtonElement>(null)
  const { receipt, description, noRepeat } = result
  const reward = receipt.mode === 'reward'
  useEffect(() => { first.current?.focus() }, [])
  return (
    <div className="modal-backdrop open"
      onClick={event => { if (event.target === event.currentTarget) session.closeResult() }}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.stopPropagation(); session.closeResult() }
        if (event.key !== 'Tab') return
        if (event.shiftKey && event.target === first.current) { event.preventDefault(); last.current?.focus() }
        if (!event.shiftKey && event.target === last.current) { event.preventDefault(); first.current?.focus() }
      }} data-wheel-part="result-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
      <div className="result-card">
        <div className="sunburst-bg"></div>
        <div className="result-inner">
          <div className="result-pill" data-wheel-part="modal-badge">{reward ? '🎁 幸运奖励大爆发！' : '😜 欢乐挑战降临！'}</div>
          <div className="result-emoji-big" data-wheel-part="modal-emoji">{receipt.emoji}</div>
          <div className="result-title" id={titleId} data-wheel-part="modal-title">{receipt.text}</div>
          <div className="result-desc" data-wheel-part="modal-desc">{description}</div>
          <div className="result-meta" data-wheel-part="modal-meta">抽中概率 {receipt.pct}% · 已记入战绩小本本{noRepeat ? ' · 已自动移出本轮转盘' : ''}</div>
          <div className="result-actions">
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-secondary" ref={first} disabled={busy} onClick={session.stampResult} data-wheel-part="modal-btn-done" type="button">
              <span>🌟</span><span data-wheel-part="modal-btn-done-text">{reward ? '收下并打卡！' : '我已完成挑战！'}</span>
            </button>
            {/* native-ok: 转盘复刻保留原控件样式。 */}
            <button className="btn-arcade" ref={last} disabled={busy} onClick={session.again} data-wheel-part="modal-btn-again" type="button" style={{ padding: "11px 16px", fontSize: "15px" }}>
              <span>🔄</span><span>再转一次！</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WheelToast({ toast }: Pick<WheelView, 'toast'>) {
  return (
    <div className={toast ? 'toast-box show' : 'toast-box'} data-wheel-part="toast-box" role="status" aria-live="polite">
      <span data-wheel-part="toast-icon">{toast?.icon}</span>
      <span data-wheel-part="toast-text">{toast?.text}</span>
    </div>
  )
}

export function WheelStatus({ busy, error, onReload }: Pick<WheelView, 'busy' | 'error'> & { onReload?: () => void }) {
  return <>
    <div className="save-indicator" data-wheel-part="save-indicator" role="status" hidden={!busy}>{busy}</div>
    <div className="recovery-bar" data-wheel-part="recovery" role="alert" hidden={!error}>
      <span data-wheel-part="recovery-text">{error}</span>
      {/* native-ok: 转盘复刻保留原控件样式。 */}
      <button type="button" data-wheel-part="reload" disabled={Boolean(busy)} onClick={onReload} className="btn-secondary">重新读取</button>
    </div>
  </>
}
