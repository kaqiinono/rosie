import Image from 'next/image'

const assets = {
  settings: '/settings-art/rosie-tools.webp',
  homework: '/home-stickers/homework.webp',
  tree: '/home-stickers/life-tree.webp',
  draw: '/home-stickers/prize-wheel.webp',
  awards: '/home-stickers/ticket.webp',
  plans: '/english-adventure/plan.webp',
  math: '/home-stickers/math.webp',
  english: '/english-adventure/reading.webp',
  chinese: '/home-stickers/calligraphy.webp',
  calc: '/home-stickers/calculator.webp',
  audio: '/icons/plump/volume-level-high-flat.svg',
  notes: '/math-adventure/notes.webp',
  vocabulary: '/english-adventure/words.webp',
  account: '/icons/favicon-48.png',
  sync: '/english-adventure/progress.webp',
} as const

export type SettingsArtworkName = keyof typeof assets

export function SettingsArtwork({
  name,
  size = 28,
  className,
}: {
  name: SettingsArtworkName
  size?: number
  className?: string
}) {
  return (
    <Image src={assets[name]} alt="" width={size} height={size} unoptimized className={className} />
  )
}
