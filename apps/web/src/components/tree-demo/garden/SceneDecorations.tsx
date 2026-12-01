import DecorationArt from './DecorationArt'
import SceneAnimal from './SceneAnimal'
import SnailCrawl from './SnailCrawl'
import { decorationOffers, decorationPlacements, type DecorationCollection, type DecorationId, type DecorationPlacement } from '@/lib/time-tree/decorations'
import styles from './SceneDecorations.module.css'

const anchors = {
  trunk: 'translate(326 468) scale(1.24)',
  'left-root': 'translate(192 502) scale(1.06)',
  'right-root': 'translate(396 500) scale(1.1)',
} as const satisfies Record<DecorationPlacement, string>

const spreadAnchors = {
  trunk: 'translate(336 454) scale(1.16)',
  'left-root': 'translate(104 500) scale(0.94)',
  'right-root': 'translate(486 500) scale(0.94)',
} as const satisfies Record<DecorationPlacement, string>

const animalMotion = {
  rabbit: styles.rabbit,
  squirrel: styles.squirrel,
  hedgehog: styles.hedgehog,
}

export type DisplayedDecorations = Partial<Record<DecorationPlacement, DecorationId>>

export function visibleSceneDecorations(collection: DecorationCollection | undefined, now: number): DisplayedDecorations {
  const displayed: DisplayedDecorations = {}
  for (const offer of decorationOffers) {
    const owned = collection?.[offer.id]
    if (owned?.shown && owned.expiresAt > now) displayed[offer.placement] = offer.id
  }
  return displayed
}

export default function SceneDecorations({ displayed, night, spread = false }: {
  displayed: DisplayedDecorations
  night: boolean
  spread?: boolean
}) {
  return decorationPlacements.map(({ id: placement }) => {
    const decoration = displayed[placement]
    if (!decoration) return null
    if (spread && decoration === 'snail') {
      return <g key={decoration} transform={spreadAnchors[placement]}><SnailCrawl /></g>
    }
    const animal = spread && (decoration === 'rabbit' || decoration === 'squirrel' || decoration === 'hedgehog')
      ? decoration : null
    const direction = placement === 'left-root' ? styles.toLeft : styles.toRight
    return (
      <g key={decoration} transform={(spread ? spreadAnchors : anchors)[placement]}
        aria-hidden={animal ? undefined : true} className={animal ? `${animalMotion[animal]} ${direction}` : undefined}>
        {/* Measure the full route once while the visible animal moves inside it. */}
        {spread && (animal ? (
          <rect data-tree-obstacle="decoration" width="72" height="72" fill="transparent" className={styles.animalRange} />
        ) : decoration === 'firefly-lamp' ? (
          <rect data-tree-obstacle="decoration" x="-4" y="0" width="82" height="72" fill="transparent" />
        ) : (
          <rect data-tree-obstacle="decoration" x="5" y="4" width="64" height="66" fill="transparent" />
        ))}
        {animal ? <SceneAnimal id={animal} /> : <DecorationArt id={decoration} night={night} animate />}
      </g>
    )
  })
}
