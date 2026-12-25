import type { TouchSign } from './touchProfiles'

export function TouchArt({ sign, size = 24, empty, color }: {
  sign: TouchSign
  size?: number
  empty?: boolean
  color?: string
}) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 32 32"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {sign === 'heart' && <path
        d="M16 28C12 25 2 18 2 10a7.5 7.5 0 0 1 14-3 7.5 7.5 0 0 1 14 3c0 8-10 15-14 18Z"
        stroke={empty ? '#c49a89' : '#a73350'} fill={empty ? '#fffaf0' : '#ff6685'} />}
      {sign === 'star' && <path fill={color ?? '#ffcc39'} stroke="#ad651d"
        d="M16 2Q18 2 21 11L30 13Q31 14 24 21L25 29Q24 31 16 26Q8 31 7 29L8 21Q1 14 2 13L11 11Q14 2 16 2Z" />}
      {sign === 'cloud' && <path fill="white" stroke="#5894aa"
        d="M8 25a6 6 0 0 1-1-12 9 9 0 0 1 18 0 6 6 0 0 1-1 12Z" />}
      {sign === 'petal' && <g stroke="#cd5379" fill="#ffabc4">
        <path d="M6 27Q0 7 19 3L20 10 28 9Q26 28 6 27Z" />
        <path d="m6 27 9-9" />
      </g>}
      {sign === 'bubble' && <g stroke="#2587b4">
        <circle cx="14" cy="18" r="12" fill="#a0e4ff" />
        <circle cx="25" cy="6" r="4" fill="#ddf8ff" />
      </g>}
      {sign === 'ripple' && <g stroke="#328fc2">
        <ellipse cx="16" cy="21" rx="14" ry="6" />
        <path d="M16 3Q5 18 16 19Q27 18 16 3Z" fill="#82ddff" />
      </g>}
      {sign === 'rainbow' && <g strokeWidth="4">
        <path d="M2 23a14 14 0 0 1 28 0" stroke="#ed5674" />
        <path d="M6 23a10 10 0 0 1 20 0" stroke="#ffbe32" />
        <path d="M10 23a6 6 0 0 1 12 0" stroke="#38b69a" />
      </g>}
      {sign === 'flame' && <>
        <path d="M14 2C15 10 4 11 5 20a11 10 0 0 0 22 0q0-7-3-10l-3 5q0-9-7-13Z" fill="#ff783e" stroke="#bc4120" />
        <path d="M16 15Q6 27 16 28Q26 27 16 15Z" fill="#ffe256" />
      </>}
      {sign === 'gem' && <g stroke="#387e87">
        <path d="M2 12 9 4H23L30 12 16 29Z" fill="#5ae3cc" />
        <path d="M2 12H30M16 4 10 12 16 29 22 12Z" />
      </g>}
    </svg>
  )
}

export function TouchMeadow() {
  return (
    <svg aria-hidden="true" viewBox="0 0 340 60" className="pointer-events-none absolute bottom-0 w-full max-w-sm">
      <ellipse cx="170" cy="35" rx="147" ry="23" fill="#b3df94" />
      <ellipse cx="170" cy="35" rx="87" ry="12" fill="#8cc974" />
      {[[39,30], [298,19], [274,42]].map(([x,y], i) =>
        <g key={x} transform={`translate(${x} ${y}) scale(${i === 2 ? .68 : 1})`}>
          <path d="M0 10Q-18 12-15 2Q-6 2 0 10Q5 1 16 3Q14 13 0 10" fill="#5aaf6b" />
          {[0,72,144,216,288].map(angle =>
            <circle key={angle} transform={`rotate(${angle})`} cy="-6" r="5" fill={i === 1 ? '#ffafbd' : '#fffef1'} />)}
          <circle r="4" fill="#ffb624" />
        </g>)}
    </svg>
  )
}
