import { useRef, type RefObject } from 'react'
import { WheelMascot } from './WheelMascot'
import type { WheelView, WheelSession } from './wheelSession'

type Props = {
  compact: boolean
  stage: RefObject<HTMLDivElement | null>
  canvas: RefObject<HTMLCanvasElement | null>
  view: WheelView
  session: WheelSession | null
}

export function WheelStage({ compact, stage, canvas, view, session }: Props) {
  const { preferences, power, mood } = view
  const reward = preferences.mode === 'reward'
  const pointer = useRef<number | null>(null)
  function release(id: number, cancelled: boolean) {
    if (pointer.current !== id) return
    pointer.current = null
    session?.finishCharge(cancelled)
  }
  const status = !power ? '⚡ 蓄力发射槽（直接点转盘即可开转，按住可蓄力加速）'
    : power < 45 ? '🔥 能量充能中...' : power < 85 ? '🌪️ 超级旋风蓄力！' : '💥 宇宙极速满格！！松手起飞！'
  return (
    <section className="stage-card">
      <div hidden={compact} className="mascot-row">
        <div className={mood === 'idle' ? 'mascot-avatar' : 'mascot-avatar bounce'} data-wheel-part="mascot-avatar" role="button" tabIndex={0} aria-label="吉祥物打招呼" title="点我打招呼！"
          onClick={() => session?.greet()} onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); session?.greet() }
          }}>
          {!compact && <WheelMascot mood={mood} reward={reward} />}
        </div>
        <div className="speech-bubble" data-wheel-part="mascot-speech" aria-live="polite">
          {view.speech}
        </div>
      </div>

      <div ref={stage} className={power ? 'wheel-stage charging' : view.flipping ? 'wheel-stage flip-switch' : 'wheel-stage'}
        onAnimationEnd={event => {
          if (event.target === event.currentTarget && view.flipping) session?.finishFlip()
        }}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          event.preventDefault()
          pointer.current = event.pointerId
          session?.startCharge(event.pointerId)
        }}
        onPointerUp={event => release(event.pointerId, false)}
        onPointerCancel={event => release(event.pointerId, true)}
        onLostPointerCapture={event => release(event.pointerId, true)}
        onKeyDown={event => {
          if (event.code === 'Space' || event.code === 'Enter') {
            event.preventDefault()
            if (!event.repeat) void session?.launch(0.2)
          }
        }}
        data-wheel-part="wheel-stage" role="button" tabIndex={0} aria-label="转动幸运转盘" title="点击转盘抽奖！长按蓄力超高速旋转！">
        <div className="wheel-halo"></div>
        <canvas ref={canvas} data-wheel-part="wheel-canvas"></canvas>
        <div className={view.spinning ? 'wheel-center-btn spinning' : 'wheel-center-btn'} data-wheel-part="wheel-center-btn">
          <span className="cap-emoji" data-wheel-part="cap-emoji">{reward ? '🎁' : '😜'}</span>
          <span className="cap-label" data-wheel-part="cap-label">点我抽奖</span>
        </div>
      </div>

      <div hidden={compact} className="power-bar-wrap">
        <div className="power-header">
          <span data-wheel-part="power-status-text">{status}</span>
          <span data-wheel-part="power-pct">{power}%</span>
        </div>
        <div className="power-track">
          <div className="power-fill" style={{ width: power + '%' }} data-wheel-part="power-fill"></div>
        </div>
      </div>

      <div hidden={compact} className="spin-controls">
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className="btn-arcade" data-wheel-part="btn-main-spin" onClick={() => void session?.launch()} type="button">
          <span>🚀</span><span data-wheel-part="btn-main-spin-text">{reward ? '立即抽取奖励！' : '立即抽取惩罚！'}</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.mysteryMode ? 'btn-secondary active-flag' : 'btn-secondary'} data-wheel-part="btn-mystery-toggle"
          aria-pressed={preferences.mysteryMode} onClick={() => void session?.toggle('mysteryMode')} type="button" title="隐藏转盘内容，变成神秘盲盒转盘">
          <span>🙈</span><span>盲盒模式</span>
        </button>
        {/* native-ok: 转盘复刻保留原控件样式。 */}
        <button className={preferences.noRepeatMode ? 'btn-secondary active-flag' : 'btn-secondary'} data-wheel-part="btn-norepeat-toggle"
          aria-pressed={preferences.noRepeatMode} onClick={() => void session?.toggle('noRepeatMode')} type="button" title="抽中后自动从本轮转盘移出，避免重复">
          <span>🎯</span><span>抽后移出</span>
        </button>
      </div>
    </section>
  )
}
