function Tadpole({ transform }: { transform: string }) {
  return (
    <g transform={transform}>
      <path d="M-15 4Q-32 8-41-7T-66-15C-41-13-48 26-14 14Z" fill="#304656" />
      <ellipse rx="25" ry="22" fill="#304656" />
      <path d="M-15-11Q-12-15-6-15" stroke="#65808f" strokeWidth="4" strokeLinecap="round" />
      {[-4, 14].map(x => (
        <g key={x} transform={`translate(${x} -3)`}>
          <ellipse rx="5.5" ry="7" fill="white" />
          <ellipse cx="1.5" rx="3" ry="4.5" fill="#182939" />
          <ellipse cx={x < 0 ? -4 : 3} cy="11" rx="4" ry="2" fill="#ffaaab" />
        </g>
      ))}
      <path d="M1 6Q5 12 9 6" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" />
    </g>
  )
}

function Pond({ right }: { right: boolean }) {
  return (
    <>
      <g transform={right ? 'translate(132 14) scale(-1 1)' : undefined}>
        <path d="M10 22a31 12 0 1 0 2-5l29 3Z" fill="#8ad99b" />
        <path d="M84 17h14m7 0h4M18 94h21m7 0h4" stroke="white" strokeWidth="4" strokeLinecap="round" />
        <circle cx="115" cy="33" r="5" fill="#a8e9e3" stroke="white" strokeWidth="2" />
        <circle cx="109" cy="44" r="2.5" fill="white" />
      </g>
      {right && <g transform="translate(91 32)">
        <path d="M0 0Q-19-1-23-19Q-8-19 0-9Q8-19 23-19Q19-1 0 0" fill="#fb85a5" />
        <path d="M0 0Q-16-13 0-27Q16-13 0 0" fill="#ffc1d2" />
        <ellipse rx="7" ry="3.5" fill="#ffc64d" />
      </g>}
      <Tadpole transform={right ? 'translate(46 77) scale(-.8 .8) rotate(-14)' : 'translate(79 66) rotate(-12)'} />
    </>
  )
}

function Stationery({ right }: { right: boolean }) {
  return (
    <>
      <path d="M26 24l3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM99 76l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#ffb54a" />
      <circle cx="37" cy="85" r="4" fill="#86d8c6" />
      <circle cx="97" cy="20" r="3" fill="#ff9c86" />
      {right ? <g transform="translate(62 55) rotate(12)">
        <path d="M0-28L10-9 31-6 16 9 19 29 0 20-19 29-16 9-31-6-10-9Z"
          fill="#ffd362" stroke="#ffb735" strokeWidth="6" strokeLinejoin="round" />
        <path d="M-10 0v3M10 0v3M-4 6Q0 11 4 6" stroke="#714627" strokeWidth="3" strokeLinecap="round" fill="none" />
      </g> : <g transform="translate(68 54) rotate(35)">
        <rect x="-12" y="-37" width="24" height="20" rx="7" fill="#ff938c" />
        <path d="M-12-17H12V21H-12Z" fill="#ffbc4d" />
        <path d="M-4-17H4V21H-4Z" fill="#ffdf80" />
        <path d="M-12 21H12L0 41Z" fill="#efbd8b" />
        <path d="M-5 33H5L0 41Z" fill="#614e3e" />
        <rect x="-13" y="-25" width="26" height="9" rx="3" fill="#62c7b7" />
      </g>}
    </>
  )
}

export function SpellingScene({ char, pond }: { char: string; pond: boolean }) {
  const Illustration = pond ? Pond : Stationery
  return (
    <div className={`mx-auto flex h-28 w-full max-w-[30rem] items-center rounded-2xl ${pond ? 'bg-teal-50' : 'bg-orange-50'}`}>
      <svg aria-hidden="true" className="h-full min-w-0 flex-1" viewBox="0 0 132 112">
        <Illustration right={false} />
      </svg>
      <span className="cn-grid-cell cn-spelling-char">{char}</span>
      <svg aria-hidden="true" className="h-full min-w-0 flex-1" viewBox="0 0 132 112">
        <Illustration right />
      </svg>
    </div>
  )
}
