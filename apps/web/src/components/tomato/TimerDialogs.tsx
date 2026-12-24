import Link from 'next/link'
import { useState } from 'react'
import { FocusCompanion } from '../spirit-pets/LearningPartner'
import { COUPON_ICONS } from './catalog'
import { TomatoButton, TomatoInput, TomatoSelect } from './TomatoControls'
import { TomatoMascot } from './TomatoMascot'
import { AmbientChannels, StickerPicker } from './TomatoPickers'
import type { TomatoController } from './useTomatoTimer'

type Props = { timer: TomatoController }
const durations = [
  ['focusMinutes', '🍅 专注时长（分钟）'],
  ['shortBreakMinutes', '🌱 短暂休息（分钟）'],
  ['longBreakMinutes', '🌈 大大休息（分钟）'],
  ['longBreakInterval', '🔁 几轮后开启大大休息'],
] as const

const switches = [
  ['voiceEnabled', '🗣️ 可爱语音加油播报'],
  ['uiSoundEnabled', '🔊 按键啵啵音效'],
  ['ambientFocusOnly', '🎧 休息时自动暂停白噪音'],
  ['autoStartBreak', '⏭️ 专注结束自动进入休息'],
  ['strictGuard', '🛡️ 守护模式（提前停止需确认）'],
  ['parentLock', '🔒 家长数学小锁（添加奖励/重置时验证）'],
] as const

function Settings({ timer }: Props) {
  const { settings } = timer.state
  return (
    <div className="modal-card" role="dialog" aria-modal="true" aria-label="番茄钟设置">
      <div className="modal-header">
        <div className="modal-title">⚙️ 小番茄设置中心</div>
        <TomatoButton className="btn-toy btn-sm" onClick={timer.close}>关闭</TomatoButton>
      </div>

      {durations.map(([key, label]) => (
        <div key={key} className="setting-row">
          <span>{label}</span>
          <div className="stepper">
            <TomatoButton onClick={() => timer.step(key, -1)}>−</TomatoButton>
            <span id={`set-${key}`}>{settings[key]}</span>
            <TomatoButton onClick={() => timer.step(key, 1)}>+</TomatoButton>
          </div>
        </div>
      ))}

      <div className="setting-row">
        <span>🔔 完成提示铃声</span>
        <div style={{"display": "flex", "gap": "6px", "alignItems": "center"}}>
          <TomatoSelect value={settings.chimeStyle} onChange={event => timer.setChime(event.target.value as typeof settings.chimeStyle)}
            id="set-chime-style" className="input-cute" style={{"padding": "6px 10px", "width": "auto"}}>
            <option value="marimba">🎵 木琴叮咚</option>
            <option value="musicbox">🎼 梦幻八音盒</option>
            <option value="twinkle">⭐ 小星星旋律</option>
            <option value="bell">🔔 温柔风铃</option>
          </TomatoSelect>
          <TomatoButton className="btn-toy btn-sm" id="btn-test-chime" onClick={timer.testChime}>试听</TomatoButton>
        </div>
      </div>

      {switches.map(([key, label]) => (
        <div key={key} className="setting-row">
          <span>{label}</span>
          <TomatoButton className={settings[key] ? 'switch on' : 'switch'} role="switch"
            aria-label={label} aria-checked={settings[key]} onClick={() => timer.switchSetting(key)} />
        </div>
      ))}
      <div className="setting-row">
        <span>📣 桌面系统提醒权限</span>
        <TomatoButton className="btn-toy btn-sm" id="btn-request-notif" onClick={timer.requestNotification}>开启提醒</TomatoButton>
      </div>
      <div className="setting-row">
        <span style={{"color": "#c53030"}}>🗑️ 清空全部本地数据</span>
        <TomatoButton className="btn-toy btn-sm" id="btn-reset-all-data" onClick={timer.resetData} style={{"color": "#c53030"}}>重置数据</TomatoButton>
      </div>
    </div>
  )
}

function SoundStudio({ timer }: Props) {
  return (
    <div className="modal-card" role="dialog" aria-modal="true" aria-label="白噪音调音台">
      <div className="modal-header">
        <div className="modal-title">🎵 专注白噪音小工坊</div>
        <TomatoButton className="btn-toy btn-sm" onClick={timer.close}>关闭</TomatoButton>
      </div>
      <p className="text-sub" style={{"marginBottom": "14px"}}>可以同时混搭多种大自然声音哦！比如「窗边小雨 + 暖暖壁炉」超级助眠又专注~</p>
      <div id="sound-studio-list" style={{"display": "flex", "flexDirection": "column", "gap": "10px"}}><AmbientChannels timer={timer} studio /></div>
    </div>
  )
}

function Celebration({ timer }: Props) {
  const result = timer.completion
  if (!result) return null
  const long = timer.state.timer.roundIndex >= timer.state.settings.longBreakInterval
  return (
    <div className="modal-card" style={{"textAlign": "center"}} role="dialog" aria-modal="true" aria-label="完成庆祝">
      <div id="celeb-mascot" style={{"width": "150px", "height": "150px", "margin": "0 auto"}}>
        <TomatoMascot expr={result.focus ? 'celebrate' : 'idle'} size={148} />
      </div>
      <h2 id="celeb-title" style={{"fontSize": "24px", "fontWeight": "900", "margin": "6px 0"}}>{result.focus ? '🎉 太棒啦！小番茄熟透啦！' : '🌱 休息充能完成！'}</h2>
      <p id="celeb-subtitle" className="text-sub" style={{"fontSize": "15px", "marginBottom": "14px"}}>
        {result.focus ? `你专心完成了 ${result.minutes} 分钟的「${result.title}」` : '身体和眼睛都好好休息过啦~'}
      </p>
      <div id="celeb-rewards-box" style={{"background": "var(--surface-soft)", "border": "2px solid var(--border-soft)", "borderRadius": "20px", "padding": "14px", "marginBottom": "16px"}}>
        {result.focus ? <>
          {!timer.preview && <FocusCompanion />}
          <div style={{ fontSize: 17, fontWeight: 900, marginBottom: 4 }}>{timer.focusNotice || '本轮专注已完成'}</div>
          {!timer.preview && <Link href="/spirit-pets?pet=jiuweihu" onClick={timer.close}>去投喂墨墨</Link>}
          <div style={{ fontSize: 16, fontWeight: 900, color: '#b7791f' }}>⭐ 获得奖励 +{result.stars} 颗小星星</div>
          {result.badges.length > 0 && <div style={{
            marginTop: 10, paddingTop: 10, borderTop: '1.5px dashed var(--border-soft)', fontWeight: 900, color: '#b7791f',
          }}>🏅 解锁新勋章：{result.badges.join('、')}</div>}
        </> : <div style={{ fontSize: 15, fontWeight: 800 }}>准备好了就点击下方按钮，继续挑战下一颗小番茄吧！</div>}
      </div>
      <div className="controls-row">
        <TomatoButton className="btn-toy btn-green btn-main-start" id="btn-celeb-next" onClick={timer.nextRound}>
          {!result.focus ? '🍅 开始专注学习' : long ? '🌈 开启大大休息' : '🌱 开启短暂休息'}
        </TomatoButton>
        <TomatoButton className="btn-toy" onClick={timer.close}>留在这里</TomatoButton>
      </div>
    </div>
  )
}

function Guard({ timer }: Props) {
  return (
    <div className="modal-card" style={{"maxWidth": "420px", "textAlign": "center"}} role="dialog" aria-modal="true" aria-label="确认提前结束">
      <div style={{"fontSize": "48px", "marginBottom": "6px"}}>🍅💦</div>
      <h3 style={{"fontSize": "20px", "fontWeight": "900", "marginBottom": "8px"}}>小番茄还在努力长大呢！</h3>
      <p className="text-sub" id="guard-msg" style={{"marginBottom": "18px"}}>{timer.guard?.message}</p>
      <div className="controls-row">
        <TomatoButton className="btn-toy btn-primary" onClick={timer.close}>继续专注 💪</TomatoButton>
        <TomatoButton className="btn-toy" id="btn-guard-confirm" onClick={timer.confirmGuard}>确定放弃</TomatoButton>
      </div>
    </div>
  )
}

function ParentGate({ timer }: Props) {
  return (
    <div className="modal-card" style={{"maxWidth": "420px"}} role="dialog" aria-modal="true" aria-label="家长验证">
      <div className="modal-header">
        <div className="modal-title">🔒 家长小验证</div>
        <TomatoButton className="btn-toy btn-sm" onClick={timer.close}>取消</TomatoButton>
      </div>
      <p className="text-sub" style={{"marginBottom": "12px"}}>请爸爸妈妈算出下面这道题，就能进入管理啦：</p>
      <div style={{"fontSize": "26px", "fontWeight": "900", "textAlign": "center", "padding": "14px", "background": "var(--surface-soft)", "borderRadius": "18px", "marginBottom": "12px"}} id="parent-math-question">{timer.parent?.a} × {timer.parent?.b} = ?</div>
      <form style={{ display: 'flex', gap: 8 }} onSubmit={event => {
        event.preventDefault()
        timer.verify(Number(new FormData(event.currentTarget).get('answer')))
      }}>
        <TomatoInput type="number" className="input-cute" id="parent-math-answer" name="answer" autoFocus placeholder="输入答案" />
        <TomatoButton className="btn-toy btn-primary" type="submit" id="btn-parent-verify">确认</TomatoButton>
      </form>
    </div>
  )
}

function AddCoupon({ timer }: Props) {
  const [icon, setIcon] = useState(COUPON_ICONS[0])
  return (
    <div className="modal-card" style={{"maxWidth": "440px"}} role="dialog" aria-modal="true" aria-label="新增亲子心愿">
      <div className="modal-header">
        <div className="modal-title">🎁 添加亲子心愿券</div>
        <TomatoButton className="btn-toy btn-sm" onClick={timer.close}>关闭</TomatoButton>
      </div>
      <form id="coupon-form" onSubmit={event => {
        event.preventDefault()
        const fields = new FormData(event.currentTarget)
        const title = String(fields.get('title') ?? '').trim()
        if (title) timer.addCoupon(title, icon, Number(fields.get('cost')))
      }} style={{"display": "flex", "flexDirection": "column", "gap": "12px"}}>
        <div>
          <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>选择可爱图标</label>
          <div className="sticker-picker" id="coupon-icon-picker">
            <StickerPicker icons={COUPON_ICONS} value={icon} onChange={setIcon} />
          </div>
        </div>
        <div>
          <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>心愿内容</label>
          <TomatoInput type="text" className="input-cute" id="coupon-title-input" name="title" maxLength={32} placeholder="例如：周末去动物园玩！" required />
        </div>
        <div>
          <label className="text-sub" style={{"display": "block", "marginBottom": "5px"}}>需要星星数量（⭐）</label>
          <TomatoInput type="number" className="input-cute" id="coupon-cost-input" name="cost" min="5" max="200" defaultValue="20" required />
        </div>
        <TomatoButton type="submit" className="btn-toy btn-star">✨ 创建心愿券</TomatoButton>
      </form>
    </div>
  )
}

const dialogs = {
  settings: Settings, sound: SoundStudio, celebration: Celebration,
  guard: Guard, 'parent-gate': ParentGate, 'add-coupon': AddCoupon,
}

export function TimerDialogs({ timer }: Props) {
  const name = timer.completion ? 'celebration' : timer.guard ? 'guard' : timer.parent ? 'parent-gate' : timer.modal
  if (!name) return null
  const Dialog = dialogs[name]
  return (
    <div className="modal-backdrop open" id={`modal-${name}`} onClick={event => {
      if (event.target === event.currentTarget) timer.close()
    }}>
      <Dialog timer={timer} />
    </div>
  )
}
