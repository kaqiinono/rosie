import { useCallback, useEffect, useRef, useState } from 'react'
import { PRESETS, SAMPLE_TASKS } from './catalog'
import { createTimerAudio } from './timerAudio'
import { advanceClock, finishClock, initialTimer, resetClock, unlockBadges, type Completion, type Mode } from './timerEngine'
import { computeCurrentRemainingMs, todayKey, uid } from './timerState'
import { useFocusReceipt } from './useFocusReceipt'
import type { TomatoState } from './timerTypes'
import type { TomatoHomework } from './useTomatoHomework'

export type TimerProps = {
  homework?: TomatoHomework
  preview?: boolean
  initialState?: unknown
  onSave?: (state: TomatoState) => void
}

type Tab = 'timer' | 'rewards' | 'stats'
type Modal = 'settings' | 'sound' | 'add-coupon' | null
type Toast = { id: string; icon: string; message: string }
type Action = () => void
type Settings = TomatoState['settings']
type SwitchKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings]
const limits = {
  focusMinutes: [1, 90], shortBreakMinutes: [1, 30], longBreakMinutes: [5, 45], longBreakInterval: [2, 6],
}

function notify(title: string, body: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  try { new Notification(title, { body }) } catch { /* Some browsers only support service worker notifications. */ }
}

export function useTomatoTimer({ initialState, preview = false, onSave, homework }: TimerProps) {
  const homeworkStatus = homework?.active ? homework.active.pausedAt ? 'paused' : 'running' : null
  const audioStatus = useRef(homeworkStatus)
  const [state, setState] = useState(() => initialTimer(initialState, preview))
  // Deadline, visibility and input events can arrive before React commits the next render.
  const latest = useRef(state)
  const audio = useRef<ReturnType<typeof createTimerAudio> | null>(null)
  const [tab, setTab] = useState<Tab>('timer')
  const [modal, setModal] = useState<Modal>(null)
  const [guard, setGuard] = useState<{ message: string; action: Action } | null>(null)
  const [parent, setParent] = useState<{ a: number; b: number; action: Action } | null>(null)
  const [completion, setCompletion] = useState<Completion | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [burst, setBurst] = useState<{ count: number } | null>(null)
  const [starPop, setStarPop] = useState(0)
  const toastTimers = useRef(new Set<number>())

  useEffect(() => {
    const timers = toastTimers.current
    const sound = createTimerAudio(() => audioStatus.current
      ? { ...latest.current, timer: { ...latest.current.timer, mode: 'focus', status: audioStatus.current } }
      : latest.current)
    audio.current = sound
    sound.syncAmbient()
    return () => {
      audio.current = null
      sound.dispose()
      timers.forEach(id => window.clearTimeout(id))
      timers.clear()
    }
  }, [])

  useEffect(() => {
    audioStatus.current = homeworkStatus
    audio.current?.syncAmbient()
  }, [homeworkStatus])

  const toast = useCallback((icon: string, message: string) => {
    const id = uid('toast')
    setToasts(items => [...items, { id, icon, message }])
    const timeout = window.setTimeout(() => {
      toastTimers.current.delete(timeout)
      setToasts(items => items.filter(item => item.id !== id))
    }, 3460)
    toastTimers.current.add(timeout)
  }, [])

  const { transition, notice: focusNotice, flush: retryFocus } = useFocusReceipt(preview)
  const commit = useCallback((next: TomatoState, finished = false, restoring = false) => {
    if (!restoring) transition(latest.current.timer, next.timer, finished)
    latest.current = next
    setState(next)
    if (!preview) onSave?.(next)
    audio.current?.syncAmbient()
  }, [onSave, preview, transition])

  function edit(change: (draft: TomatoState) => void) {
    const draft = structuredClone(latest.current)
    change(draft)
    commit(draft)
  }

  function pop(pitch: number) {
    audio.current?.playPop(pitch)
  }

  const start = useCallback((draft: TomatoState) => {
    const { timer } = draft
    if (timer.remainingMs <= 0) resetClock(draft)
    timer.status = 'running'
    timer.endTimestamp = Date.now() + Math.max(1000, timer.remainingMs)
    commit(draft)
    audio.current?.playStartSound()
    if (timer.mode === 'focus') audio.current?.speak('开始专注啦，小番茄和你一起加油！')
  }, [commit])

  const advance = useCallback((autoStart: boolean) => {
    setCompletion(null)
    const draft = structuredClone(latest.current)
    advanceClock(draft)
    if (autoStart) start(draft)
    else commit(draft)
  }, [commit, start])

  // Only a completed session is saved. Clock frames never enqueue writes.
  const deadline = state.timer.endTimestamp
  useEffect(() => {
    if (deadline === null) return
    if (homeworkStatus && deadline > Date.now()) {
      // An assignment started on another screen owns the clock until it is settled or stopped.
      const pause = window.setTimeout(() => {
        if (latest.current.timer.endTimestamp !== deadline) return
        const draft = structuredClone(latest.current)
        draft.timer.remainingMs = Math.max(1, computeCurrentRemainingMs(draft.timer))
        draft.timer.status = 'paused'
        draft.timer.endTimestamp = null
        commit(draft)
      }, 0)
      return () => window.clearTimeout(pause)
    }
    let timeout: number
    function checkDeadline() {
      window.clearTimeout(timeout)
      const current = latest.current
      if (current.timer.status !== 'running' || current.timer.endTimestamp !== deadline) return
      const ms = computeCurrentRemainingMs(current.timer)
      if (ms > 0) {
        timeout = window.setTimeout(checkDeadline, Math.min(ms, 60000))
        return
      }
      const draft = structuredClone(current)
      const result = finishClock(draft, preview, new Date())
      commit(draft, result.focus)
      setGuard(null)
      setBurst({ count: result.focus ? 90 : 45 })
      audio.current?.playChime()
      if (preview) {
        if (result.focus) toast('🍅', '小番茄熟透啦！休息一下吧。')
        else toast('🌱', '休息结束，准备开始新一轮专注吧。')
        return
      }
      setCompletion(result)
      if (result.focus) {
        audio.current?.speak(`太棒啦！你收获了一颗小番茄，获得 ${result.stars} 颗小星星！`)
        notify('🍅 小番茄成熟啦！', `完成 ${result.minutes} 分钟【${result.title}】，收获小番茄 +${result.stars}⭐`)
      } else {
        audio.current?.speak('休息时间结束啦，准备好开始新一轮专注了吗？')
        notify('🌱 休息结束', '精神满满，回来继续种植小番茄吧！')
      }
    }
    timeout = window.setTimeout(checkDeadline, Math.max(0, Math.min(deadline - Date.now(), 60000)))
    document.addEventListener('visibilitychange', checkDeadline)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', checkDeadline)
    }
  }, [deadline, commit, preview, toast, homeworkStatus])

  useEffect(() => {
    if (homeworkStatus || !completion?.focus || !state.settings.autoStartBreak) return
    const timeout = window.setTimeout(() => advance(true), 2200)
    return () => window.clearTimeout(timeout)
  }, [advance, completion, state.settings.autoStartBreak, homeworkStatus])

  function toggle() {
    const draft = structuredClone(latest.current)
    const { timer } = draft
    if (timer.status !== 'running') return start(draft)
    timer.remainingMs = computeCurrentRemainingMs(timer)
    if (timer.remainingMs <= 0) return
    timer.status = 'paused'
    timer.endTimestamp = null
    commit(draft)
    pop(420)
  }

  function guarded(message: string, action: Action) {
    const { timer, settings } = latest.current
    if (settings.strictGuard && timer.mode === 'focus' && timer.status === 'running') setGuard({ message, action })
    else action()
  }

  function reset(short = false) {
    if (preview) return
    if (latest.current.timer.totalMs + 5 * 60000 > 95 * 60000) {
      toast('🍅', '单轮最长 95 分钟，下一轮再继续吧。')
      return
    }
    guarded(short ? '确定要重置当前专注时间吗？' : '确定要重置当前专注时间吗？小番茄就得重新种啦~', () => {
      edit(resetClock)
      pop(380)
    })
  }

  function skip() {
    if (preview) return
    pop(460)
    guarded('跳过这一轮不会收获番茄哦，确定要跳到下一阶段吗？', () => advance(false))
  }

  function extend() {
    if (preview) return
    edit(({ timer }) => {
      const now = Date.now()
      const remaining = computeCurrentRemainingMs(timer, now)
      timer.remainingMs = Math.min(95 * 60000, remaining + 5 * 60000)
      timer.totalMs += timer.remainingMs - remaining
      if (timer.status === 'running') timer.endTimestamp = now + timer.remainingMs
    })
    pop(640)
    toast('➕', '已延长 5 分钟，继续加油哦！')
  }

  function selectMode(mode: Mode) {
    if (mode === state.timer.mode) return
    pop(500)
    guarded('现在切换模式会重置当前正在生长的小番茄哦，确定要切换吗？', () => edit(draft => resetClock(draft, mode)))
  }

  function selectPreset(preset: typeof PRESETS[number]) {
    pop(600)
    guarded('切换时长预设会重新开始当前倒计时，确定要切换吗？', () => {
      edit(draft => {
        draft.settings.focusMinutes = preset.focus
        draft.settings.shortBreakMinutes = preset.shortBreak
        draft.settings.longBreakMinutes = preset.longBreak
        draft.timer.activePresetId = preset.id
        resetClock(draft)
      })
      toast('⏱️', `已切换为「${preset.label}」`)
    })
  }

  function addTask(title: string, icon: string, est: number) {
    edit(({ tasks, timer }) => {
      const id = uid('task')
      tasks.unshift({ id, title, icon, est, completed: false, doneTomatoes: 0 })
      timer.activeTaskId = id
    })
    pop(680)
  }

  function changeTask(id: string, action: 'select' | 'toggle' | 'delete') {
    const draft = structuredClone(latest.current)
    const task = draft.tasks.find(t => t.id === id)
    if (!task) return
    if (action === 'select') {
      if (task.completed) return
      draft.timer.activeTaskId = id
      pop(620)
    } else if (action === 'delete') {
      draft.tasks = draft.tasks.filter(t => t.id !== id)
      pop(360)
    } else {
      task.completed = !task.completed
      if (task.completed) {
        draft.totalTasksDone++
        draft.stars += 2
        setBurst({ count: 32 })
        setStarPop(n => n + 1)
        audio.current?.playChime('marimba')
        toast('🎉', `完成「${task.title}」！奖励 +2 ⭐`)
        unlockBadges(draft).forEach(b => toast(b.icon, `解锁新勋章：${b.name}！`))
      } else pop(420)
    }
    if (draft.timer.activeTaskId === id && (task.completed || action === 'delete')) {
      draft.timer.activeTaskId = draft.tasks.find(t => !t.completed)?.id ?? null
    }
    commit(draft)
  }

  function samples() {
    pop(640)
    edit(({ tasks, timer }) => {
      for (const sample of SAMPLE_TASKS) {
        if (!tasks.some(t => t.title === sample.title)) {
          tasks.push({ ...sample, id: uid('task'), doneTomatoes: 0, completed: false })
        }
      }
      timer.activeTaskId ??= tasks.find(t => !t.completed)?.id ?? null
    })
    toast('✨', '已添加放学后推荐学习小计划！')
  }

  function clearDone() {
    pop(420)
    edit(draft => { draft.tasks = draft.tasks.filter(t => !t.completed) })
  }

  function ambient(id: string) {
    edit(({ ambientActive }) => { ambientActive[id] = !ambientActive[id] })
    pop(580)
    const { settings, ambientActive, timer } = latest.current
    if (ambientActive[id] && settings.ambientFocusOnly && timer.status !== 'running') {
      toast('🎧', '已选中白噪音！开始专注计时就会轻轻响起哦~')
    }
  }

  function requireParent(action: Action) {
    if (!state.settings.parentLock) return action()
    setParent({ a: 4 + Math.floor(Math.random() * 6), b: 3 + Math.floor(Math.random() * 7), action })
  }

  function verify(answer: number) {
    if (!parent) return
    if (answer !== parent.a * parent.b) {
      pop(260)
      toast('🤔', '答案好像不对哦，请爸爸妈妈再算一下~')
      return
    }
    pop(700)
    setParent(null)
    parent.action()
  }

  function addCoupon(title: string, icon: string, cost: number) {
    edit(({ coupons }) => {
      coupons.unshift({ id: uid('cp'), icon, title, cost: Math.max(5, Math.min(200, cost || 20)) })
    })
    setModal(null)
    pop(680)
    toast('🎟️', `已创建新心愿券「${title}」`)
  }

  function redeem(id: string) {
    const draft = structuredClone(latest.current)
    const coupon = draft.coupons.find(c => c.id === id)
    if (!coupon) return
    if (draft.stars < coupon.cost) {
      pop(300)
      toast('⭐', `还需要 ${coupon.cost - draft.stars} 颗星星才能兑换「${coupon.title}」哦~`)
      return
    }
    draft.stars -= coupon.cost
    draft.redeemedCoupons.unshift({
      ...coupon, id: uid('rc'), redeemedAt: new Date().toLocaleDateString('zh-CN'), fulfilled: false,
    })
    commit(draft)
    audio.current?.playChime('twinkle')
    setBurst({ count: 55 })
    setStarPop(n => n + 1)
    toast(coupon.icon, `成功兑换心愿券：${coupon.title}！快给爸爸妈妈看吧~`)
  }

  function deleteCoupon(id: string) {
    requireParent(() => edit(draft => { draft.coupons = draft.coupons.filter(c => c.id !== id) }))
  }

  function fulfill(id: string) {
    requireParent(() => {
      edit(({ redeemedCoupons }) => {
        const item = redeemedCoupons.find(c => c.id === id)
        if (item) item.fulfilled = true
      })
      pop(680)
      toast('💖', '爸爸妈妈已兑现心愿啦！')
    })
  }

  function step(key: keyof typeof limits, delta: number) {
    const [min, max] = limits[key]
    edit(draft => {
      draft.settings[key] = Math.max(min, Math.min(max, draft.settings[key] + delta))
      if (draft.timer.status === 'idle') resetClock(draft)
    })
    pop(delta > 0 ? 620 : 480)
  }

  function switchSetting(key: SwitchKey) {
    edit(({ settings }) => { settings[key] = !settings[key] })
    pop(latest.current.settings[key] ? 640 : 440)
  }

  async function requestNotification() {
    let enabled = false
    try {
      enabled = !preview && 'Notification' in window && await Notification.requestPermission() === 'granted'
    } catch { /* System notifications unavailable. */ }
    if (audio.current) toast('📣', enabled ? '系统提醒已开启！' : '未授予系统通知权限')
  }

  function resetData() {
    requireParent(() => {
      commit(initialTimer({}, preview))
      setModal(null)
      toast('🧹', '已恢复初始设置与数据！')
    })
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(latest.current, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `小番茄乐园备份_${todayKey()}.json`
    link.click()
    URL.revokeObjectURL(url)
    toast('💾', '成长日记备份已导出！')
  }

  async function importData(file: File) {
    try {
      const data = JSON.parse(await file.text())
      if (!audio.current) return
      if (!data?.settings || !data?.timer) throw new Error('invalid')
      setCompletion(null)
      setGuard(null)
      const restored = initialTimer(data, preview)
      delete restored.timer.focusRound
      transition(latest.current.timer, { ...restored.timer, status: 'idle' }, false)
      commit(restored, false, true)
      toast('📥', '成长记录已成功恢复！')
    } catch {
      if (audio.current) toast('⚠️', '备份文件格式不正确哦~')
    }
  }

  function close() {
    pop(440)
    if (completion) setCompletion(null)
    else if (guard) setGuard(null)
    else if (parent) setParent(null)
    else setModal(null)
  }

  return {
    state, preview, tab, modal, guard, parent, completion, focusNotice, retryFocus, burst, starPop, toasts, toast, pop, homework,
    chime() { audio.current?.playChime() },
    toggle, reset, skip, extend, selectMode, selectPreset, addTask, changeTask, samples, clearDone,
    ambient, addCoupon, redeem, deleteCoupon, fulfill, verify, step, switchSetting,
    requestNotification, resetData, exportData, importData, close,
    navigate(next: Tab) { pop(540); setTab(next) },
    open(next: 'settings' | 'sound') { pop(560); setModal(next) },
    newCoupon() { pop(560); requireParent(() => setModal('add-coupon')) },
    confirmGuard() { setGuard(null); guard?.action() },
    nextRound() { advance(true) },
    mute() { pop(380); edit(draft => { draft.ambientActive = {} }) },
    volume(value: number) { edit(({ settings }) => { settings.ambientMasterVol = value }) },
    setChime(value: Settings['chimeStyle']) { edit(({ settings }) => { settings.chimeStyle = value }) },
    testChime() { audio.current?.playChime() },
  }
}

export type TomatoController = ReturnType<typeof useTomatoTimer>
