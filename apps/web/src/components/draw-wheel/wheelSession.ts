import type { WorkshopCommand, WorkshopResponse, WorkshopSnapshot } from '@rosie/rewards'
import type { DrawWheelProps } from './DrawWheel'
import type { WheelCatalogView } from './WheelCatalog'
import { REWARD_PALETTE, PUNISHMENT_PALETTE, EMOJI_CHOICES } from './presets'
import { createWheelAudio } from './wheelAudio'
import { createWheelCanvas } from './wheelCanvas'

type Preferences = WorkshopSnapshot['preferences']
type Receipt = NonNullable<WorkshopResponse['result']>
type Mood = 'idle' | 'spin' | 'win'

export interface WheelView {
  preferences: Preferences
  catalog: WheelCatalogView | null
  busy: string
  error: string
  power: number
  spinning: boolean
  flipping: boolean
  speech: string
  mood: Mood
  toast: { icon: string; text: string } | null
  result: { receipt: Receipt; description: string; noRepeat: boolean } | null
}

const welcome = (mode: Preferences['mode']) => mode === 'reward'
  ? '欢迎来到幸运奖励乐园！点击转盘就能抽奖，长按还能蓄力发射哦！✨'
  : '欢迎来到捣蛋冒险转盘！纯属娱乐，快看看谁会中搞笑挑战吧！👾'

export const initialView: WheelView = {
  preferences: { mode: 'reward', soundOn: true, voiceOn: false, mysteryMode: false, noRepeatMode: false },
  catalog: null, busy: '', error: '', power: 0, spinning: false, flipping: false,
  speech: welcome('reward'), mood: 'idle', toast: null, result: null,
}

function getRandomCheer(mode: Preferences['mode']) {
  const list = mode === "reward"
    ? [
        "太棒啦！快把这个好消息分享给爸爸妈妈，马上兑现吧！",
        "手气爆棚！今天你就是最幸运的小冠军！",
        "哇哦！梦想成真的时刻到啦，开心转圈圈！"
      ]
    : [
        "哈哈别害羞！大方表演出来，大家都会为你鼓掌哦！",
        "勇敢的小勇士从不认输，快开始你的搞笑大挑战吧！",
        "这局太有节目效果了！准备好迎接全场的笑声了吗？"
      ];
  return list[Math.floor(Math.random() * list.length)];
}

type Surface = {
  root: HTMLDivElement
  wheelStage: HTMLDivElement
  wheelCanvas: HTMLCanvasElement
  confettiCanvas: HTMLCanvasElement
}

export function createWheelSession(surface: Surface, props: Required<DrawWheelProps>, publish: (value: WheelView) => void) {
  const { root, wheelStage, wheelCanvas, confettiCanvas } = surface
  const { request, confirmAction } = props
  const tree = props.variant === 'tree'
  const wheelCtx = wheelCanvas.getContext('2d')
  const confettiCtx = confettiCanvas.getContext('2d')
  if (!wheelCtx || !confettiCtx) {
    props.onError('当前浏览器无法绘制转盘。')
    return null
  }
  const lifetime = new AbortController()
  const { signal } = lifetime
  let view = initialView
  let snapshot: WorkshopSnapshot | null = null
  let active: WorkshopSnapshot['entries'] = []
  let spin: { receipt: Receipt; snapshot: WorkshopSnapshot } | null = null
  let editingId: string | null = null
  let editDraft = ''
  let adding = false
  let toastTimeout: number | undefined
  let greetingTimeout: number | undefined
  const audio = createWheelAudio(() => view.preferences)

  function update(changes: Partial<WheelView>) {
    if (signal.aborted) return
    view = { ...view, ...changes }
    publish(view)
  }

  function toast(icon: string, text: string) {
    if (signal.aborted) return
    update({ toast: { icon, text } })
    window.clearTimeout(toastTimeout)
    toastTimeout = window.setTimeout(() => update({ toast: null }), 2600)
  }

  const palette = () => view.preferences.mode === 'reward' ? REWARD_PALETTE : PUNISHMENT_PALETTE
  const canvas = createWheelCanvas({
    ...surface, wheelCtx, confettiCtx, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)'),
    getPreferences: () => view.preferences, getPalette: palette, playTickSound: audio.playTickSound,
    // Freeze the server's draw layout until the player dismisses the result.
    getActiveItems: () => spin?.receipt.items ?? active,
    updateCharge(power: number) {
      audio.startChargeHum()
      audio.updateChargeHum(power)
      const percent = Math.round(power * 100)
      if (tree || view.power === percent) return
      update({ power: percent, mood: 'spin', speech: power > 0.65
        ? '哇哦！宇宙超级能量蓄满啦！快松手发射！！🚀' : '正在蓄力中…按得越久转得越飞快哦！⚡' })
    },
    onApproach() { update({ speech: '屏住呼吸……马上就要停下来啦！👀', mood: 'spin' }) },
    onFinish: finishSpin,
  })

  function fail(error: unknown) {
    spin = null
    update({ busy: '', result: null, spinning: false, power: 0, mood: 'idle',
      error: error instanceof Error ? error.message : '操作未完成，请重新读取。' })
  }

  function applySnapshot(next: WorkshopSnapshot) {
    const changed = view.preferences.mode !== next.preferences.mode
    const { mode } = next.preferences
    snapshot = next
    const entries = next.entries.filter(item => item.kind === (mode === 'reward' ? 'reward' : 'penalty'))
    active = entries.filter(item => item.enabled && !item.reserved)
    if (changed) editingId = null
    const history = next.history.map(entry => ({
      ...entry, time: new Date(entry.createdAt).toLocaleString('zh-CN', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
      }),
    }))
    const catalog: WheelCatalogView = {
      entries, history, editingId, editDraft,
      beginEdit(item) { setEditing(item.id, item.text) },
      changeDraft(value) { editDraft = value },
      cancelEdit() { setEditing(null) },
      async submitEdit(item, text) {
        if (await mutate('edit', { id: item.id, text })) {
          setEditing(null)
          audio.playPopSound(680)
        }
      },
      async deleteEntry(item) {
        if (await confirmAction('delete', item.text) && await mutate('delete', { id: item.id })) {
          toast('🗑️', `已删除「${item.text}」`)
        }
      },
      changeEntry(item, change) {
        const colors = palette()
        const emojis = EMOJI_CHOICES[mode]
        const values = {
          color: colors[(colors.indexOf(item.color) + 1) % colors.length],
          emoji: emojis[(emojis.indexOf(item.emoji) + 1) % emojis.length],
          weight: item.weight % 3 + 1,
          enabled: !item.enabled,
        }
        void mutate('edit', { id: item.id, [change]: values[change] })
      },
      async stampHistory(entry, x, y) {
        if (!await mutate('stamp', { id: entry.id, done: !entry.done })) return
        if (!entry.done) {
          audio.playWinFanfare('reward')
          canvas.launchConfetti(x, y, 35)
        }
        toast('🏅', entry.done ? '已撤销打卡' : '打卡成功！')
      },
    }
    update({ preferences: next.preferences, catalog, error: '',
      ...(changed ? { mood: 'idle' as const, speech: welcome(mode), flipping: !tree } : {}) })
    if (changed && !tree) audio.playModeSwitchSound(mode)
  }

  function setEditing(id: string | null, draft = '') {
    editingId = id
    editDraft = draft
    if (view.catalog) update({ catalog: { ...view.catalog, editingId, editDraft } })
  }

  function idle() {
    return !signal.aborted && !!snapshot && !view.busy && canvas.getState() === 'idle'
  }

  async function refresh() {
    if (!idle() || view.result) return
    update({ busy: '正在读取奖池…' })
    try {
      const response = await request({ action: 'read', refresh: true })
      if (!signal.aborted) applySnapshot(response.snapshot)
    } catch (error) { fail(error) }
    finally { update({ busy: '' }) }
  }

  async function mutate(action: WorkshopCommand['action'], payload: WorkshopCommand['payload'] = {}) {
    if (!idle() || !snapshot) return false
    if (view.error) {
      toast('⚠️', '请先重新读取奖池，确认上次操作结果。')
      return false
    }
    update({ busy: action === 'draw' ? '正在抽取…' : '正在保存…' })
    try {
      const response = await request({
        action, kind: view.preferences.mode === 'reward' ? 'reward' : 'penalty',
        revision: snapshot.revision, operation: crypto.randomUUID(), payload,
      })
      if (signal.aborted) return false
      if (action === 'draw') {
        if (!response.result) throw new Error('抽取已记录，请重新读取战绩。')
        spin = { receipt: response.result, snapshot: response.snapshot }
      } else {
        applySnapshot(response.snapshot)
        update({ busy: '' })
      }
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }

  async function launch(power = 0.25) {
    if (!idle() || view.error || view.result) return
    if (!active.length) return toast('⚠️', '当前没有可抽取的格子，请添加或启用条目。')
    audio.ensureAudio()
    if (!await mutate('draw') || !spin || signal.aborted) return
    try {
      if (!canvas.startSpin(spin.receipt.entryId, power)) throw new Error('抽取已记录，请重新读取战绩。')
      update({ spinning: true, busy: '转盘旋转中…', mood: 'spin', speech: view.preferences.mode === 'reward'
        ? '呼呼呼！大奖正在飞速转动中，会停在哪一格呢？🎉' : '哇哈哈！捣蛋转盘起飞啦！😜' })
      audio.playLaunchWhoosh(power)
    } catch (error) {
      if (tree) props.onSpinFinished(spin.receipt.id)
      fail(error)
    }
  }

  function finishSpin() {
    if (!spin || signal.aborted) return
    const { receipt, snapshot: after } = spin
    const noRepeat = view.preferences.noRepeatMode
    const reward = receipt.mode === 'reward'
    applySnapshot(after)
    update({ spinning: false, busy: '', mood: 'win',
      speech: reward ? `哇塞！！恭喜抽中【${receipt.emoji} ${receipt.text}】！🌟` : `哈哈哈！！抽中【${receipt.emoji} ${receipt.text}】！勇敢挑战吧！😜`,
      result: tree ? null : { receipt, description: getRandomCheer(receipt.mode), noRepeat },
    })
    audio.playWinFanfare(receipt.mode)
    const rect = wheelStage.getBoundingClientRect()
    canvas.launchConfetti(rect.left + rect.width / 2, rect.top + rect.height / 2, 130)
    audio.speakText(`${reward ? '恭喜抽中奖励' : '抽中趣味惩罚'}：${receipt.text}`)
    if (tree) {
      spin = null
      props.onSpinFinished(receipt.id)
    }
  }

  function closeResult() {
    if (!idle()) return
    spin = null
    update({ result: null })
  }

  function finishCharge(cancelled = false) {
    if (canvas.getState() !== 'charging') return
    audio.stopChargeHum()
    const power = canvas.finishCharge()
    update({ power: 0, mood: 'idle', speech: welcome(view.preferences.mode) })
    if (!cancelled) void launch(power)
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(canvas.resize) : null
  observer?.observe(wheelStage)
  observer?.observe(root)
  window.addEventListener('resize', canvas.resize, { signal })
  window.addEventListener('blur', () => finishCharge(true), { signal })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      finishCharge(true)
      audio.cancelSpeech()
    } else if (!editingId && !adding) void refresh()
  }, { signal })
  window.addEventListener('pagehide', () => { finishCharge(true); audio.closeAudio() }, { signal })

  async function start() {
    // Skip the discarded Strict Mode mount before requesting a draw.
    await Promise.resolve()
    if (signal.aborted) return
    try {
      const response = await request({ action: 'read' })
      if (signal.aborted) return
      applySnapshot(response.snapshot)
      canvas.resize()
      props.onReady(response.snapshot)
      canvas.start()
      if (tree && response.startSpin) void launch(0)
    } catch (error) {
      if (!signal.aborted) props.onError(error instanceof Error ? error.message : '读取奖池失败。')
    }
  }
  void start()

  return {
    launch, finishCharge, closeResult, refresh, pop: audio.playPopSound,
    finishFlip() { update({ flipping: false }) },
    dispose() {
      lifetime.abort()
      observer?.disconnect()
      window.clearTimeout(toastTimeout)
      window.clearTimeout(greetingTimeout)
      canvas.stop()
      audio.closeAudio()
    },
    startCharge(pointerId: number) {
      if (!idle() || view.error || view.result) return
      audio.ensureAudio()
      if (view.flipping) update({ flipping: false })
      wheelStage.setPointerCapture(pointerId)
      canvas.startCharge()
    },
    greet() {
      audio.playPopSound(640)
      const lines = view.preferences.mode === 'reward'
      ? ['点转盘就能转起来！按住不放还可以蓄力超级加速哦！🚀', '今天你想抽到什么超级大奖呢？快把喜欢的加进去吧！🍦', '打开盲盒模式，转完再揭晓！🙈']
      : ['安全又爆笑的趣味挑战，大家一起来玩吧！😜', '担心重复？打开抽后移出试试看！🎯', '完成挑战后，别忘了去战绩小本本盖章打卡哦！✅'];
      update({ speech: lines[Math.floor(Math.random() * lines.length)], mood: 'win' })
      window.clearTimeout(greetingTimeout)
      greetingTimeout = window.setTimeout(() => {
        if (view.mood === 'win' && !view.result) update({ mood: 'idle' })
      }, 1200)
    },
    async stampResult() {
      if (view.result && await mutate('stamp', { id: view.result.receipt.id, done: true })) {
        closeResult()
        toast('🏅', '打卡成功！已盖上闪亮印章！')
      }
    },
    again() { closeResult(); void launch() },
    switchMode(mode: Preferences['mode']) {
      if (view.preferences.mode !== mode) void mutate('preferences', { mode })
    },
    async toggle(key: Exclude<keyof Preferences, 'mode'>) {
      if (key === 'soundOn' && !view.preferences.soundOn) audio.ensureAudio(true)
      if (!await mutate('preferences', { [key]: !view.preferences[key] })) return
      audio.playPopSound(660)
      if (key === 'voiceOn') {
        if (view.preferences.voiceOn) audio.speakText('语音播报已开启')
        else audio.cancelSpeech()
      }
      toast('✨', view.preferences[key] ? '已开启' : '已关闭')
    },
    setAdding(value: boolean) { adding = value },
    async add(name: string, emoji: string, weight = 1) {
      const text = name.trim()
      if (!text) { toast('✏️', '请先输入内容。'); return false }
      const colors = palette()
      const color = colors[(view.catalog?.entries.length ?? 0) % colors.length]
      if (!await mutate('add', { text, emoji, weight, color })) return false
      audio.playPopSound(780)
      toast('🎉', `已添加「${text}」`)
      return true
    },
    async shuffle() {
      if (await mutate('shuffle')) toast('🔀', '转盘格子已重新洗牌！')
    },
    async enableAll() {
      if (await mutate('enableAll')) toast('👀', '可用条目已全部点亮！')
    },
    async reset() {
      if (await confirmAction('reset') && await mutate('reset')) {
        setEditing(null)
        toast('♻️', '已恢复默认趣味列表！')
      }
    },
    async clearHistory() {
      if (snapshot?.history.length && await confirmAction('clearHistory') && await mutate('clearHistory')) {
        toast('🧹', '战绩记录已清空')
      }
    },
  }
}

export type WheelSession = NonNullable<ReturnType<typeof createWheelSession>>
