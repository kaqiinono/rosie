import './decoration-particles.css'

type Kind = 'starlight' | 'fireflies' | 'snow' | 'sakura'

// x, y, scale, tilt in the 360 × 300 scene. Keep both companion positions clear.
const orbit = [
  [23, 220, .55, -24], [44, 175, 1, 18], [20, 152, .46, -32],
  [49, 48, .94, -12], [74, 24, .44, 32], [136, 17, .56, 16],
  [213, 19, .7, -20], [268, 18, .4, 25], [310, 43, 1, 12],
  [338, 61, .45, 40], [324, 158, .68, -28], [340, 194, .42, 20],
  [310, 213, .89, -12],
] as const

function Star() {
  return <>
    <path d="M0-13Q2-2 11 0Q2 2 0 13Q-2 2-11 0Q-2-2 0-13Z"
      fill="#ffe699" stroke="#db9345" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M0-8 2 0 0 8-2 0Z" fill="#fffbeb" />
    <circle cx="9" cy="-9" r="2.1" fill="#e6aa58" />
  </>
}

function Firefly() {
  return <>
    <circle cy="3" r="13" fill="#fee668" opacity=".28" />
    <ellipse cy="3" rx="5.5" ry="7.5" fill="#ffea71" stroke="#b89a30" strokeWidth="1.4" />
    <path d="M-1 3Q0 6 3 5Q1 9-1 8Q-4 6-1 3Z" fill="#fffbd4" />
    <path d="M0-4C-3-10-15-5-11 1Q-8 5 0-4C3-10 15-5 11 1Q8 5 0-4Z"
      fill="#cbf6e7" stroke="#5fae9d" strokeWidth="1.2" />
    <circle cy="-6" r="3.8" fill="#397569" />
  </>
}

function Snowflake() {
  return <g stroke="#71b5da" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
    {[0, 60, 120, 180, 240, 300].map(angle => (
      <path key={angle} transform={`rotate(${angle})`} d="M0 0V-12M-3-10 0-7 3-10" fill="none" />
    ))}
    <path d="M0-5 4.3-2.5V2.5L0 5-4.3 2.5V-2.5Z" fill="#f7ffff" />
  </g>
}

function Blossom() {
  return <>
    {[0, 72, 144, 216, 288].map(angle => (
      <path key={angle} transform={`rotate(${angle})`} d="M0 1C-8-4-6-16 0-11C6-16 8-4 0 1Z"
        fill="#ffd3de" stroke="#ea859b" strokeWidth="1.2" />
    ))}
    <circle r="3.9" fill="#e8778a" />
    <circle r="2.4" fill="#ffe790" />
  </>
}

function Particle({ kind, small }: { kind: Kind; small: boolean }) {
  if (kind === 'starlight') return <Star />
  if (kind === 'snow') return small
    ? <circle r="5.6" fill="#f5fdff" stroke="#88c5df" strokeWidth="2" />
    : <Snowflake />
  if (kind === 'fireflies') return small
    ? <circle r="6.5" fill="#ffed90" stroke="#84bd83" strokeWidth="2" />
    : <Firefly />
  if (!small) return <Blossom />
  return <>
    <path d="M-7 10Q-9-14 4-11L5-6Q15-10 7 0Q4 6-7 10Z" fill="#ffb7c9" stroke="#ee849f" strokeWidth="1.4" />
    <path d="M-7 10Q-4-1 5-6Q4 3-7 10Z" fill="#f794ad" />
  </>
}

export function DecorationParticles({ kind, paused }: { kind: Kind; paused: boolean }) {
  return <g pointerEvents="none" className="spirit-particles" data-motion={paused ? undefined : kind}>
    {orbit.map(([x, y, scale, tilt], i) => (
      <g key={`${x},${y}`} transform={`translate(${x} ${y})`} data-above={y < 30}>
        <g className="spirit-particle" style={{ animationDelay: `${-1.73 * i}s` }}>
          <g transform={`rotate(${tilt}) scale(${scale})`}>
            <Particle kind={kind} small={scale < .75} />
          </g>
        </g>
      </g>
    ))}
  </g>
}
