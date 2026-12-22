function Rabbit({ sharing }: { sharing: boolean }) {
  return (
    <g transform={sharing ? 'translate(88 167)' : 'translate(56 167)'}>
      <g fill="#ffb72c">
        <path d="M-16 -14v10q-1 6 6 5h10q5 -7 -6 -8v-7Z" />
        <path d="M6 -14v10q0 6 6 5h10q5 -7 -6 -8v-7Z" />
      </g>
      <path d="M-14 -37Q-25 -36 -26 -16L-19 -14L-10 -28Z" fill="#3baf97" />
      <path d="M-21 -15q-5 7 2 8q6 0 6 -8Z" fill="white" />
      <path d="M-14 -42L-22 -12Q0 -6 23 -12L15 -41Z" fill="#49c6a6" />
      <path d="M15 -36Q23 -32 29 -39L35 -30Q27 -20 17 -24" fill="#49c6a6" />
      <path d="M3 -38v25" stroke="#24816b" strokeWidth="2" />
      <circle cx="9" cy="-22" r="2.2" fill="#ffe98b" strokeWidth="1.5" />
      <path d="M-17 -44Q-2 -41 18 -45L18 -36Q1 -29 -17 -35Z" fill="#ffbc37" />
      <g transform={sharing ? 'rotate(6 0 -54)' : 'rotate(12 0 -54)'}>
        <path d="M-19 -72C-32 -104 -12 -113 -5 -77Q0 -78 4 -77C6 -114 27 -105 18 -72C38 -65 36 -37 2 -37C-31 -37 -38 -59 -19 -72Z" fill="#fffdf7" />
        <path d="M-16 -92l4 13m26 -14l-3 13" stroke="#f39c98" strokeWidth="5" />
        <path d="M-13 -50h5m31 -1h4" stroke="#f5aaa1" strokeWidth="4" />
        <g fill="currentColor" stroke="none">
          <ellipse cx="-4" cy="-57" rx="2.6" ry="3.6" />
          <ellipse cx="19" cy="-57" rx="2.6" ry="3.6" />
        </g>
        {sharing
          ? <path d="M5 -51q5 7 10 -1" fill="none" />
          : <ellipse cx="10" cy="-49" rx="2.6" ry="3.3" fill="#ff9686" />}
      </g>
      <path d="M34 -152V-25q0 14 -12 8" strokeWidth="4" fill="none" />
      <ellipse cx="34" cy="-34" rx="6" ry="6.5" fill="#fffdf7" />
      <g transform="translate(34 -154)">
        <path d="M0 0v9" strokeWidth="5" />
        <path d="M-81 44C-63 -9 63 -9 81 44Q60 33 37 44Q0 32 -37 44Q-60 33 -81 44Z" fill="#f27661" />
        <path d="M-37 44Q-31 12 0 5Q31 12 37 44Q0 32 -37 44Z" fill="#ffcb4d" />
      </g>
    </g>
  )
}

function Chick({ sharing }: { sharing: boolean }) {
  return (
    <g transform={sharing ? 'translate(158 167)' : 'translate(202 167)'}>
      <path d={sharing ? 'M-9 -17v16h-8M8 -16l6 10 7 -3' : 'M-8 -17v16h-7M8 -16v15h-7'} fill="none" />
      <path d="M-20 -32Q-25 -57 -4 -60Q-12 -74 2 -65Q10 -77 10 -59Q24 -55 22 -36L29 -39Q29 -10 1 -10Q-27 -10 -20 -32Z" fill="#ffdb5d" />
      <path d="M-18 -44l-12 6 12 4Z" fill="#ef8550" />
      <path d="M10 -33q-9 10 7 12q9 -3 4 -9" fill="#ffb72c" strokeWidth="2.5" />
      <path d="M-2 -37h5" stroke="#f39763" strokeWidth="4" />
      {sharing ? <path d="M-12 -45q4 -7 8 0" fill="none" /> : (
        <>
          <ellipse cx="-9" cy="-46" rx="2" ry="2.8" fill="currentColor" />
          <path d="M-15 -51l6 -3" />
          <path d="M-27 -30l-5 6 5 4 -4 6m54 -46 5 5 -3 6" fill="none" stroke="#397f9e" strokeWidth="2.5" />
        </>
      )}
    </g>
  )
}

export function PictureStory() {
  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-2 gap-2">
      {[false, true].map((sharing, index) => (
        <figure className="min-w-0" key={index}>
          <svg viewBox="0 0 240 190" className="block w-full" role="img"
            aria-label={sharing ? '小兔把伞移到小鸡头顶，两只小动物在伞下一起微笑。' : '雨天，小兔撑着一把伞，发现路边的小鸡在雨中发抖。'}
            color="#563729" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
            <rect x="2" y="2" width="236" height="186" rx="18" fill="#dff4ff" />
            <path d="M4 142Q48 112 130 133T236 118V166Q236 186 216 186H24Q4 186 4 166Z" stroke="none" fill="#b7df95" />
            <path d="M17 164Q92 145 204 159T196 175Q144 183 39 174Q8 172 17 164Z" fill="#91d2e7" stroke="none" />
            <path d="M25 155l-3 -8m4 8 5 -5m183 -1 -2 -6m2 6 5 -8" fill="none" stroke="#53844b" />
            <g stroke="#589ec8" strokeWidth="3.5">
              <path d="M25 16l-4 8m202 11 -5 10m7 32 -4 10M18 78l-4 9m16 24 -4 8" />
              <path d={sharing
                ? 'M55 12l-4 9m-10 21 -4 10m166 -35 -4 8m26 86 -5 10'
                : 'M155 13l-4 9m30 43 -4 9m28 -15 -4 10m-12 17 -4 8m-38 12 -4 9m-30 -30 -4 10'} />
            </g>
            <Rabbit sharing={sharing} />
            <Chick sharing={sharing} />
          </svg>
          <figcaption className="mt-1 text-center text-sm font-bold text-text-secondary">第 {index + 1} 幅</figcaption>
        </figure>
      ))}
    </div>
  )
}
