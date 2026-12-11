import Image from 'next/image'
import { createPortal, preload } from 'react-dom'
import { CompletionSeal } from './BoardGrid'

const mascot = '/home-stickers/rosie-star.webp'

export default function CompletionBursts({ bursts, onFinish }) {
  preload(mascot, { as: 'image' })
  if (!bursts.length) return null

  return createPortal(<div className="homework-board pointer-events-none fixed inset-0 z-[65]" aria-hidden="true">
    {bursts.map(({ id, x, y }) => <div key={id} className="board-completion-burst absolute" style={{ left: x, top: y }}
      onAnimationEnd={event => { if (event.target === event.currentTarget) onFinish(id) }}>
      <CompletionSeal done />
      <span className="board-burst-star board-burst-star-first">✦</span>
      <span className="board-burst-star board-burst-star-second">✦</span>
      <Image className="board-burst-rosie" src={mascot} alt="" width={26} height={26} unoptimized loading="eager" />
    </div>)}
  </div>, document.body)
}
