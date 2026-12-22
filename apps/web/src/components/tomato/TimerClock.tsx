import { useEffect, useState } from 'react'
import { TomatoButton } from './TomatoControls'
import { TomatoMascot } from './TomatoMascot'
import { computeCurrentRemainingMs, formatClock } from './timerState'
import type { TomatoState } from './timerTypes'
import type { TomatoController } from './useTomatoTimer'

type Clock = TomatoState['timer']
const circumference = 2 * Math.PI * 122
const lines = ['嘻嘻，痒痒的！一起加油吧~', '你认真的样子超级闪耀！✨', '再坚持一下下，小番茄就快熟啦！', '累了的话记得休息时多眨眨眼睛哦~']

export function playLabel(timer: Clock) {
  if (timer.status === 'running') return '⏸️ 暂停一下'
  if (timer.status === 'paused') return '▶️ 继续加油'
  return timer.mode === 'focus' ? '▶️ 开始专注' : '▶️ 开始休息'
}

function useClock(timer: Clock) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (timer.status !== 'running') return
    const id = window.setInterval(() => tick(n => n + 1), 200)
    return () => window.clearInterval(id)
  }, [timer.status])
  const remaining = computeCurrentRemainingMs(timer)
  const progress = Math.min(1, Math.max(0, 1 - remaining / Math.max(1000, timer.totalMs)))
  const focus = timer.mode === 'focus'
  const running = timer.status === 'running'
  const paused = timer.status === 'paused'
  const expr: 'paused' | 'break' | 'focus' | 'idle' = paused ? 'paused' : !focus ? 'break' : running ? 'focus' : 'idle'
  let speech = '元气小番茄准备好陪你一起成长啦！'
  if (timer.mode === 'shortBreak') speech = '课间休息时间！看看远处，伸伸懒腰吧~'
  else if (timer.mode === 'longBreak') speech = '哇！完成一整轮啦，快去好好大放松一下！'
  else if (paused) speech = '先歇一口气，准备好再点继续吧~'
  else if (running) speech = progress > 0.75 ? '快要成熟啦！最后几分钟坚持住~' : '专心致志的时候，小番茄在慢慢变红哦~'
  return { progress, focus, running, expr, speech, clock: formatClock(remaining / 1000) } as const
}

export function FocusClock({ timer }: { timer: TomatoController }) {
  return <ClockFace timer={timer} {...useClock(timer.state.timer)} />
}

export function ClockFace({ timer, progress, focus, running, expr, speech, clock }:
  { timer: TomatoController } & ReturnType<typeof useClock>) {
  const [message, setMessage] = useState<string>()
  useEffect(() => {
    if (!message) return
    const timeout = window.setTimeout(() => setMessage(undefined), 2500)
    return () => window.clearTimeout(timeout)
  }, [message])
  function surprise() {
    timer.pop(720)
    setMessage(lines[Math.floor(Math.random() * lines.length)])
  }
  const stage = progress >= 0.95 ? 4 : progress >= 0.7 ? 3 : progress >= 0.45 ? 2 : progress >= 0.2 ? 1 : 0
  function stageClass(index: number) {
    return 'growth-step' + (index <= stage ? ' reached' : '') + (index === stage && running ? ' current' : '')
  }
  return <>
    {/* Circular Ring + Animated SVG Buddy */}
    <div className="hero-stage">
      <svg className="ring-svg" viewBox="0 0 280 280" aria-hidden="true">
        <circle className="ring-track" cx="140" cy="140" r="122" />
        <circle className="ring-progress" id="ring-progress" style={{ strokeDasharray: circumference, strokeDashoffset: circumference * (1 - progress) }} cx="140" cy="140" r="122" />
      </svg>
      <div className="mascot-wrap" id="mascot-stage" title="点点我会有惊喜哦！" onClick={surprise}><TomatoMascot expr={expr} /></div>
    </div>

    <div className="mascot-speech" id="mascot-speech">{message ?? speech}</div>
    <div className="countdown-text" id="countdown-display" role="timer">{clock}</div>

    {/* 5-Stage Tomato Sprout Growth Indicator */}
    <div className="growth-bar" id="growth-bar" style={{ display: focus ? 'block' : 'none' }}>
      <div className="growth-stages">
        <div className={stageClass(0)} data-stage="0"><span className="emoji">🌱</span><span>小种子</span></div>
        <div className={stageClass(1)} data-stage="1"><span className="emoji">🌿</span><span>冒新芽</span></div>
        <div className={stageClass(2)} data-stage="2"><span className="emoji">🌼</span><span>开小花</span></div>
        <div className={stageClass(3)} data-stage="3"><span className="emoji">🍏</span><span>青番茄</span></div>
        <div className={stageClass(4)} data-stage="4"><span className="emoji">🍅</span><span>熟透啦</span></div>
      </div>
      <div className="growth-track"><div className="growth-fill" id="growth-fill" style={{ width: (progress * 100).toFixed(1) + '%' }}></div></div>
    </div>
  </>
}

export function ZenClock({ timer, toggleZen }: { timer: TomatoController; toggleZen: () => void }) {
  const { clock, expr, speech, focus } = useClock(timer.state.timer)
  const active = timer.state.tasks.find(task => task.id === timer.state.timer.activeTaskId && !task.completed)
  return (
    <div className="zen-overlay open" id="zen-overlay" role="dialog" aria-modal="true" aria-label="沉浸专注大屏">
      <TomatoButton className="btn-toy zen-exit-btn" id="btn-exit-zen" onClick={toggleZen}>✖️ 退出大屏</TomatoButton>
      <div className="active-task-pill has-task" id="zen-task-pill" style={{"marginBottom": "18px"}}>{active ? `正在挑战：${active.icon} ${active.title}` : focus ? '🍅 沉浸专注中' : '🌱 快乐休息中'}</div>
      <div id="zen-mascot-slot" style={{"width": "210px", "height": "210px", "display": "grid", "placeItems": "center"}}><TomatoMascot expr={expr} size={204} /></div>
      <div className="zen-countdown" id="zen-countdown" role="timer">{clock}</div>
      <div className="mascot-speech" id="zen-speech" style={{"marginBottom": "20px"}}>{speech}</div>
      <div className="controls-row">
        <TomatoButton className="btn-toy btn-primary btn-main-start" id="btn-zen-start-pause" onClick={timer.toggle}>{playLabel(timer.state.timer)}</TomatoButton>
        <TomatoButton className="btn-toy" id="btn-zen-reset" onClick={() => timer.reset(true)} data-full-timer-control="">🔄 重置</TomatoButton>
      </div>
    </div>
  )
}
