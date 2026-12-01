import type { ReactNode } from 'react'
import type { DecorationId } from '@/lib/time-tree/decorations'
import styles from './DecorationArt.module.css'

type ArtProps = { night?: boolean; animate?: boolean }

function AcornTreehouse({ night }: ArtProps) {
  return (
    <>
      <path d="m19 50-5 18m14-18-5 18m-6-5h7m-6-6h8" stroke="#78513a" />
      <path d="M15 27h42v18q0 9-10 9H25q-10 0-10-9z" fill="#dba066" />
      <path d="M26 53V44a7 7 0 0 1 14 0v9Z" fill="#9f6946" />
      <circle cx="36" cy="48" r="1.2" fill="#f5d07f" stroke="none" />
      <rect x="43" y="34" width="9" height="10" rx="2.5" fill={night ? '#ffe789' : '#a9d8e6'} />
      <path d="M47.5 34v10m-4.5-5h9" strokeWidth="1.3" />
      <path d="M10 31Q13 14 34 12q-1-6 7-7l2 4-5 4q21 2 24 18-24 6-52 0Z" fill="#a96c47" />
      <path d="M20 26q3-4 7-5m5 7q4-5 8-5m7 4 4-3" stroke="#79503a" strokeWidth="1.5" />
      <path d="M12 54h48" strokeWidth="3" />
    </>
  )
}

function BlueBirdhouse() {
  return (
    <>
      <path d="M16 28 36 12l20 16v30q0 5-5 5H21q-5 0-5-5z" fill="#f4d18e" />
      <path d="M9 29 32 10q4-4 8 0l23 19-5 5-22-17-22 17z" fill="#83b9e8" />
      <circle cx="36" cy="40" r="7" fill="#75503f" />
      <path d="M30 52h12M15 63h42" strokeWidth="3" />
      <path d="M22 44v11m27-9v8" stroke="#bd915c" strokeWidth="1.5" />
    </>
  )
}

function SquirrelMailbox() {
  return (
    <>
      <path d="M20 33q-7-13 2-17l10 11h9l10-11q8 4 2 17" fill="#c7865c" />
      <rect x="13" y="29" width="46" height="29" rx="8" fill="#c88a60" />
      <path d="M16 44h40v6q0 6-6 6H22q-6 0-6-6z" fill="#f3d9aa" stroke="none" />
      <path d="M21 39h30" strokeWidth="3" />
      <path d="M26 39h20l-1 9H27z" fill="#fff4dd" strokeWidth="1.5" />
      <path d="m27 41 9 5 9-5" strokeWidth="1.4" />
      <circle cx="32" cy="51" r="1.2" fill="#75503f" stroke="none" />
      <circle cx="40" cy="51" r="1.2" fill="#75503f" stroke="none" />
      <path d="M13 60h46" strokeWidth="3" />
    </>
  )
}

function FireflyLamp({ night, animate }: ArtProps) {
  const glow = night ? '#ffe078' : '#f4b62f'
  const rays = night ? '#fff1aa' : '#c98712'
  return (
    <>
      <g fill={glow} stroke="none">
        <ellipse cx="36" cy="48" rx="33" ry="23" opacity={night ? 0.24 : 0.16} />
        <ellipse cx="36" cy="48" rx="25" ry="20" opacity={night ? 0.33 : 0.22} />
        <ellipse cx="36" cy="48" rx="20" ry="16" opacity={night ? 0.4 : 0.3} />
      </g>
      <path d="M13 57l5-3m-7-7h6m38 7 5 3m-5-23 4-3M18 31l-4-3" stroke={rays} strokeWidth="1.8" />
      <path d="M23 35q0-12 13-12t13 12" />
      <path d="M22 40q0-6 6-6h16q6 0 6 6v17q0 6-6 6H28q-6 0-6-6z" fill={night ? '#ffdf74' : '#ffda73'} />
      <path d="M27 58V42m18 16V42" stroke="#b4854c" strokeWidth="1.5" />
      <path d="M33 51q1-4 5-7 0 4 2 7t-4 6q-5-1-3-6Z" fill="#fffdf0" stroke="#d08a1d" strokeWidth="1.3" />
      <path d="M22 38h28l-3-5H25zm1 22h26l2 5H21z" fill="#af7654" />
      {[[11, 37], [52, 16], [62, 44]].map(([x, y], index) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <g className={animate ? styles.firefly : undefined} style={{ animationDelay: `${-index * 1.4}s` }}>
            <circle r="8" fill={glow} opacity={night ? 0.45 : 0.33} stroke="none" />
            <circle r="5.6" fill={glow} opacity={night ? 0.72 : 0.56} stroke="none" />
            <path d="M0 0q-8-4-6-7 3-2 6 7m0 0q6-7 9-4 2 3-9 4" fill="#fff6d8" strokeWidth="1" />
            <ellipse rx="3.2" ry="3.8" fill="#fff7bd" stroke="#b97913" strokeWidth="1" />
            <circle cy="1" r="1.5" fill="#fffdf0" stroke="none" />
          </g>
        </g>
      ))}
    </>
  )
}

function Mushrooms() {
  return (
    <>
      <path d="M22 39h10l2 22q-7 7-15 0zM46 48h9l1 14q-5 5-12 0z" fill="#f8dfaf" />
      <path d="M7 40q0-18 18-19 18-1 22 17-11 8-40 2Z" fill="#e98a81" />
      <path d="M39 48q1-12 11-12 11 0 14 12-10 5-25 0Z" fill="#f3ac7f" />
      <g fill="#fff2db" stroke="none">
        <circle cx="19" cy="33" r="3" /><circle cx="29" cy="27" r="2.5" />
        <circle cx="34" cy="35" r="2.8" /><circle cx="49" cy="43" r="2.2" /><circle cx="56" cy="46" r="1.7" />
      </g>
      <path d="M14 64q-3-4-6-4m7 4q0-6 4-7m43 6 4-5" stroke="#6b9856" />
    </>
  )
}

function HoneyMushrooms() {
  return (
    <>
      <path d="M32 30h8l2 33q-6 4-12 0zM15 49h7l-1 14q-4 3-8 0zM51 46h7l2 17q-5 3-10 0z" fill="#fae8bd" />
      <path d="M23 30q4-6 5-12 1-7 8-7t8 7q2 6 6 12-5 6-14 6t-13-6Z" fill="#efb44e" />
      <path d="M8 50q4-5 5-10 2-4 6-4 6 0 7 6l4 8q-8 5-22 0Z" fill="#f3cb70" />
      <path d="M45 47q3-5 4-10 1-5 6-5 6 0 7 6l4 9q-8 5-21 0Z" fill="#dda353" />
      <path d="M31 29q3-5 3-10m4 10q0-5-1-8M14 48l3-6m35 3 2-7" stroke="#a56b36" strokeWidth="1.25" />
      <path d="M8 65q3-2 4-5m13 5 3-4m34 4 3-3" stroke="#72965c" />
    </>
  )
}

function Hedgehog() {
  return (
    <>
      <path d="M14 61 8 55l5-3-7-8 7-1-3-8 8 1 1-10 7 5 6-9 5 8 9-5 3 9 8-1-1 10 5 7-8 11q-17 8-39 0Z" fill="#a16b4b" />
      <path d="M24 59q14-2 18-14 3-9 10-7 5 1 7 9 2 5 9 7-4 7-15 9H28z" fill="#f4d0a1" />
      <path d="M45 45q-3-5 1-7 4-2 6 2" fill="#e8aa87" />
      <path d="M55 49h.1m3 8q3 1 5-1M31 63l-1 3m17-2 1 3" />
      <path d="M67 53q3 0 3 2-1 3-4 2z" fill="#684735" stroke="none" />
      <path d="m18 44 5 3m3-10 5 4m3-6 3 3m-17 14 5 2" stroke="#794c39" strokeWidth="1.5" />
    </>
  )
}

function Snail() {
  return (
    <>
      <path d="M10 56q16 4 34 0 7-3 8-12 1-5 5-5 7 0 7 6v9q0 10-12 11H15q-6 0-9-5z" fill="#a8cc7f" />
      <circle cx="31" cy="43" r="17" fill="#f2bc76" />
      <path d="M39 49q6-10-4-14-10-3-12 5-1 5 4 7 4 1 5-3" fill="none" stroke="#ab6849" />
      <path d="m55 39-2-9m7 10 5-8" />
      <circle cx="53" cy="30" r="2" fill="#a8cc7f" />
      <circle cx="65" cy="32" r="2" fill="#a8cc7f" />
      <path d="M55 49h.1m6 4q-2 3-5 1" />
    </>
  )
}

function DaisyPot() {
  return (
    <>
      <path d="M35 49V26m-3 19q-13 0-14-10 10-2 14 10Zm5-5q2-9 12-7 0 8-12 7Z" fill="#8bb969" />
      <path d="M36 23q-10-3-6-10 5-5 8 3 2-9 8-5 6 3-1 10 10-2 10 5-1 7-10 4 4 8-3 10-6 0-6-9-5 8-10 3-5-5 3-9-8 1-8-5 1-7 11-1z" fill="#fff5dc" />
      <circle cx="37" cy="25" r="5.6" fill="#f2c66c" />
      <path d="M20 49h32l-4 14q-1 3-5 3H29q-4 0-5-3z" fill="#e6a184" />
      <rect x="18" y="46" width="36" height="6" rx="3" fill="#edb199" />
    </>
  )
}

function StrawberryPot() {
  return (
    <>
      <path d="M36 48q1-14 3-22m-4 15-11-8m14 4 13-4" stroke="#688950" />
      <path d="M37 24q-11 6-18-5 10-7 18 2 2-9 12-9 2 10-9 15z" fill="#91be70" />
      <path d="M16 31q9-4 15 2 1 9-7 13-9-3-8-15Zm27 0q8-6 15 1 1 8-8 12-8-4-7-13Z" fill="#e68b86" />
      <path d="m20 30 4 3 3-3m18 1 5 2 4-3" stroke="#689852" />
      <path d="M21 36h.1m4 4h.1m24-3h.1m4 2h.1" stroke="#fff0b8" />
      <path d="M20 48h32l-4 16q-1 3-5 3H29q-4 0-5-3z" fill="#a8b8e3" />
      <rect x="18" y="45" width="36" height="7" rx="3.5" fill="#bec9eb" />
    </>
  )
}

function FrogBasin() {
  return (
    <>
      <path d="M8 49q4 16 28 16t28-16z" fill="#abd0db" />
      <ellipse cx="36" cy="48" rx="28" ry="9" fill="#cae6e9" />
      <path d="M22 43q0-6 5-9-1-7 5-7 3 0 5 4 1-4 5-4 6 0 6 7 5 3 5 9-4 8-16 8t-15-8Z" fill="#a2c784" />
      <path d="M32 33h.1m11 0h.1m-12 9q5 5 11 0m-25 8 5 2m25 2 5-1" />
      <path d="M15 46q1-5 7-5-2 5-7 5Z" fill="#87ae6c" strokeWidth="1.5" />
    </>
  )
}

function Rabbit() {
  return (
    <>
      <circle cx="56" cy="55" r="8" fill="#fff5e3" />
      <path d="M16 59q2-9 9-13l18-3q10 3 10 14 0 7-7 8H22q-9 0-6-6Z" fill="#fff5e3" />
      <g data-rabbit-head="">
        <path d="M24 28Q15 6 23 5q9-2 13 21Q36 4 44 7q7 2 2 23 6 5 5 11-2 13-16 13-15 0-17-10-2-9 6-16Z" fill="#fff5e3" />
        <path d="M27 27q-6-15-3-16 3 0 7 15m9 0q1-14 4-13 2 2-1 14" stroke="#dd9c9b" />
        <path d="M26 40h.1m13 0h.1m-9 7q2 2 5 0" />
        <circle cx="22" cy="46" r="2.4" fill="#f1b3ac" stroke="none" />
        <circle cx="44" cy="46" r="2.4" fill="#f1b3ac" stroke="none" />
      </g>
      <path d="M22 64q2-5 7-5m12 6q-1-4-5-5" />
    </>
  )
}

function Squirrel() {
  return (
    <>
      <path d="M46 63q19-3 21-20 1-9-5-12-8-4-9 5 0 6-5 6-6-2-3-12 4-17 15-17 6 0 10 4-3-8-14-8-13 0-19 10-7 10-4 22l1 20z" fill="#cb885c" />
      <path d="M51 17q-11 5-13 19" stroke="#9e684c" strokeWidth="1.5" />
      <path d="M18 61q0-10 10-17h11q10 4 10 14 0 8-8 8H24q-6 0-6-5Z" fill="#c8875b" />
      <path d="M14 32q-6-8-3-16 7-1 13 8 5-2 10 0 5-8 11-7 3 5-1 15 4 6 0 12-6 7-17 7-13 0-16-9-2-5 3-10Z" fill="#d3986b" />
      <path d="M17 42q5-6 11-2 8-4 13 2-2 7-13 7-8 0-11-7Z" fill="#f4d6aa" stroke="none" />
      <path d="M20 35h.1m16 0h.1m-10 9q2 2 4 0M28 66q0-3-3-4m16 4q-1-3-4-3" />
      <path d="M22 56q1-5 6-6l3-3 3 3q5 1 6 6-2 7-9 7t-9-7Z" fill="#955d42" />
      <path d="M25 57q1 3 6 3t6-3" stroke="#e1ae76" strokeWidth="1.5" />
      <path d="m21 53 4 3m16-3-4 3" strokeWidth="2.5" />
    </>
  )
}

const illustrations = {
  'acorn-treehouse': AcornTreehouse,
  'blue-birdhouse': BlueBirdhouse,
  'squirrel-mailbox': SquirrelMailbox,
  'firefly-lamp': FireflyLamp,
  mushrooms: Mushrooms,
  snail: Snail,
  'honey-mushrooms': HoneyMushrooms,
  hedgehog: Hedgehog,
  'daisy-pot': DaisyPot,
  'strawberry-pot': StrawberryPot,
  'frog-basin': FrogBasin,
  rabbit: Rabbit,
  squirrel: Squirrel,
} satisfies Record<DecorationId, (props: ArtProps) => ReactNode>

export default function DecorationArt({ id, night, animate }: ArtProps & { id: DecorationId }) {
  const Illustration: (props: ArtProps) => ReactNode = illustrations[id]
  return (
    <g fill="none" stroke="#684735" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <Illustration night={night} animate={animate} />
    </g>
  )
}
