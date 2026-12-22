import { useEffect, useRef, useState } from 'react'
import { homeworkTomatoProgress } from '@/lib/time-tree/rewards'
import type { WorkStep } from '@/lib/time-tree/types'
import { useScreenWakeLock } from '../time-tree/useScreenWakeLock'
import { ClockFace } from './TimerClock'
import { formatClock } from './timerState'
import { TomatoButton } from './TomatoControls'
import type { TomatoHomework } from './useTomatoHomework'
import type { TomatoController } from './useTomatoTimer'

const icons = { english: '📖', math: '📐', chinese: '✍️', life: '🌱' }

export function HomeworkList({ model, timer }: { model: TomatoHomework; timer: TomatoController }) {
  const { active, items, loading, api, message } = model
  const customRunning = timer.state.timer.status === 'running' && !active
  return <section className="card panel-card" aria-label="今日作业">
    <div className="panel-header">
      <h2 className="panel-title">📚 今日作业</h2>
      <span className="homework-caption">作业消消乐 · 今日收获 {model.earned} 🍅</span>
    </div>
    {message && <div role="alert">{message} <TomatoButton className="btn-toy btn-sm" disabled={api.busy} onClick={model.retry}>重试</TomatoButton></div>}
    {loading ? <p role="status">正在同步作业…</p> : !items.length
      ? !message && <p>今天没有待计时的作业啦！</p>
      : <>
        {customRunning && <p role="status">先暂停当前计时，再开始作业吧。</p>}
        <div className="task-list">
          {items.map(({ step, label, minutes, rounds }) => {
            const current = active?.id === step.id
            return <TomatoButton key={step.id}
              className={current ? 'task-item homework-item active-task' : 'task-item homework-item'}
              disabled={api.busy || customRunning || (!!active && !current)}
              onClick={() => current ? model.select(step.id) : model.start(step)}>
              <span className="task-icon" aria-hidden="true">{icons[step.subject]}</span>
              <span className="task-body">
                <span className="task-name">{step.name}</span>
                <span className="task-tomato-slots">{label ? '今日剩余' : '预计'} {minutes} 分钟 · {rounds} 🍅</span>
                {label && <span className="task-tomato-slots">{label}</span>}
              </span>
              <span className="homework-caption">{current ? step.pausedAt ? '已暂停' : '计时中' : '▶ 开始'}</span>
            </TomatoButton>
          })}
        </div>
      </>}
  </section>
}

export function HomeworkFocus({ model, step, timer, zen, toggleZen }: {
  model: TomatoHomework; step: WorkStep; timer: TomatoController; zen: boolean; toggleZen: () => void
}) {
  const { api } = model
  const [localNow, setNow] = useState(Date.now)
  const paused = !!step.pausedAt
  const stage = useRef<HTMLElement>(null)
  const starting = api.startingStepId === step.id
  useEffect(() => {
    if (starting) stage.current?.focus()
  }, [starting])
  const now = localNow + api.clockOffsetMs
  const progress = homeworkTomatoProgress(step, now)
  const { completed, round, rounds, percent, seconds } = progress
  const overtime = completed === rounds
  const deadline = Date.parse(step.start!) + step.minutes * 60_000 - (step.flowers?.elapsedMs ?? 0) - api.clockOffsetMs
  useScreenWakeLock(paused ? null : deadline)
  useEffect(() => {
    if (paused) return
    const interval = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(interval)
  }, [paused])
  const previous = useRef(completed)
  useEffect(() => {
    if (completed > previous.current && !paused) timer.chime()
    previous.current = completed
  }, [completed, paused, timer])

  function showDetail() {
    if (zen) toggleZen()
    model.select(step.id)
  }
  const speech = paused ? '计时已暂停，准备好就继续吧！' : overtime
    ? '预计时间到啦！做完可确认，没做完会继续计时。' : progress.justRipened ? '一颗番茄熟啦！' : '专心做作业，小番茄陪着你！'
  return <section ref={stage} tabIndex={-1} className={zen ? 'zen-overlay open' : 'card timer-card'} aria-label="作业番茄计时">
    <div className="active-task-pill has-task">
      <span aria-hidden="true">{icons[step.subject]}</span>
      <span className="active-task-text">{step.name}</span>
    </div>
    <ClockFace timer={timer} progress={percent / 100} focus running={!paused}
      expr={paused ? 'paused' : 'focus'} speech={speech}
      clock={overtime ? '+' + formatClock(progress.overtimeSeconds) : formatClock(seconds)} />
    <div className="cycle-row" role="status">
      {paused ? '已暂停' : overtime ? '继续计时中' : `第 ${round} / ${rounds} 轮`} · 整份预计 {step.minutes} 分钟
    </div>
    <div className="controls-row">
      <TomatoButton className="btn-toy btn-primary" disabled={api.busy} onClick={model.toggle}>
        {paused ? '▶ 继续计时' : '⏸ 暂停'}
      </TomatoButton>
      <TomatoButton className="btn-toy" disabled={api.busy} onClick={showDetail}>
        {overtime ? '确认完成' : '作业详情 / 完成'}
      </TomatoButton>
      <TomatoButton className="btn-toy" onClick={toggleZen}>{zen ? '退出全屏' : '全屏'}</TomatoButton>
    </div>
    {api.message && <p role="alert">{api.message}</p>}
  </section>
}
