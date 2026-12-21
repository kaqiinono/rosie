import { AMBIENT_CHANNELS } from './catalog'
import { TomatoButton } from './TomatoControls'
import type { TomatoController } from './useTomatoTimer'

export function StickerPicker({ icons, value, onChange }: {
  icons: string[]
  value: string
  onChange: (icon: string) => void
}) {
  return icons.map(icon => (
    <TomatoButton key={icon} className={value === icon ? 'sticker-btn selected' : 'sticker-btn'}
      aria-pressed={value === icon} onClick={() => onChange(icon)}>{icon}</TomatoButton>
  ))
}

export function AmbientChannels({ timer, studio = false }: { timer: TomatoController; studio?: boolean }) {
  return AMBIENT_CHANNELS.map(({ id, emoji, name, desc }) => {
    const on = Boolean(timer.state.ambientActive[id])
    const toggle = () => timer.ambient(id)
    if (!studio) return (
      <TomatoButton key={id} className={on ? 'ambient-chip playing' : 'ambient-chip'} aria-pressed={on} onClick={toggle}>
        <span className="amb-emoji">{emoji}</span>
        <span>{name}</span>
      </TomatoButton>
    )
    return (
      <div key={id} className="coupon-card" style={on ? {
        borderStyle: 'solid', borderColor: 'var(--secondary)', background: 'var(--secondary-soft)',
      } : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 26 }}>{emoji}</span>
          <div>
            <div style={{ fontWeight: 900 }}>{name}</div>
            <div className="text-sub" style={{ fontSize: 12 }}>{desc}</div>
          </div>
        </div>
        <TomatoButton className={on ? 'btn-toy btn-sm btn-green' : 'btn-toy btn-sm'} aria-pressed={on} onClick={toggle}>
          {on ? '🔊 播放中' : '开启'}
        </TomatoButton>
      </div>
    )
  })
}
