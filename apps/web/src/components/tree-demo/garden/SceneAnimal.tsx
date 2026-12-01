import { useEffect, useState, type ReactNode } from 'react'
import DecorationArt from './DecorationArt'
import styles from './SceneDecorations.module.css'

export function AnimalButton({ label, onActivate, children, top = 0 }: {
  label: string
  onActivate: () => void
  children: ReactNode
  top?: number
}) {
  return (
    <g role="button" tabIndex={0} aria-label={label} className={styles.animalButton}
      onClick={onActivate}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        if (!event.repeat) onActivate()
      }}>
      <title>{label}</title>
      <rect x="0" y={top} width="72" height={72 - top} rx="8" fill="transparent"
        aria-hidden="true" pointerEvents="all" className={styles.animalHit} />
      <g aria-hidden="true" pointerEvents="none">{children}</g>
    </g>
  )
}

type Animal = 'rabbit' | 'squirrel' | 'hedgehog'

const actions = {
  rabbit: '让白耳小兔跳三下',
  squirrel: '让抱栗小松鼠小跑一段',
  hedgehog: '让栗子小刺猬走一段',
} satisfies Record<Animal, string>

export default function SceneAnimal({ id }: { id: Animal }) {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const reset = () => { if (motion.matches) setPlaying(false) }
    motion.addEventListener('change', reset)
    return () => motion.removeEventListener('change', reset)
  }, [])

  function activate() {
    if (playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setPlaying(true)
  }

  return (
    <AnimalButton label={actions[id]} onActivate={activate}>
      <g className={playing ? styles.playing : undefined}>
        {id === 'rabbit' && (
          <ellipse cx="36" cy="66" rx="22" ry="3.5" fill="#435f30" opacity="0.27" className={styles.rabbitShadow} />
        )}
        <g className={styles.animalArt} onAnimationEnd={event => {
          if (event.currentTarget === event.target) setPlaying(false)
        }}>
          <DecorationArt id={id} />
        </g>
      </g>
    </AnimalButton>
  )
}
