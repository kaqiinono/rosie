type ShopIconName = 'coin' | 'food' | 'bag' | 'wardrobe'

/** Decorative illustrations, always accompanied by an amount or a label. */
export function ShopIcon({ name, size = 22 }: { name: ShopIconName; size?: number }) {
  if (name === 'coin') return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 36 36">
      <circle cx="18" cy="19" r="16" fill="#df941c" stroke="#ab6318" strokeWidth="1.6" />
      <circle cx="18" cy="17" r="16" fill="#ffd659" stroke="#b97516" strokeWidth="1.5" />
      <circle cx="18" cy="17" r="12.4" fill="#f7b12b" stroke="#fff29c" strokeWidth="1.5" />
      <g fill="#fff7b2" stroke="#cc7a0d" strokeWidth=".8">
        <ellipse cx="11" cy="14" rx="2.4" ry="3.2" transform="rotate(-23 11 14)" />
        <ellipse cx="18" cy="10" rx="2.6" ry="3.3" />
        <ellipse cx="25" cy="14" rx="2.4" ry="3.2" transform="rotate(23 25 14)" />
        <path d="M12 20Q18 11 24 20C28 25 23 27 19 25Q18 24 17 25C13 27 8 25 12 20Z" />
      </g>
    </svg>
  )

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 26 26"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {name === 'food' && <g stroke="#6b3d27">
        <rect x="3" y="9" width="20" height="14" rx="3" fill="#fff8cf" />
        <path d="M6 22v-6q0-1 1-1h3q1 0 1 1v6" fill="#e29c62" />
        <rect x="14" y="15" width="6" height="4" rx="1" fill="#a5e6ce" />
        <path d="M1 9L4 3Q4.6 2 6 2H20Q21.4 2 22 3L25 9C25 13 20 14 19 10C18 14 14 14 13 10C12 14 8 14 7 10C6 14 1 13 1 9Z" fill="#ff8462" />
        <path d="M7 10L8 3H13V10Q10 15 7 10Z M19 10L18 3H21L24 9Q22 14 19 10Z" fill="#fff3bb" stroke="none" />
      </g>}
      {name === 'bag' && <g stroke="#4a5547">
        <path d="M9 5Q9 1 13 1Q17 1 17 5" fill="none" />
        <rect x="1" y="12" width="24" height="10" rx="3.5" fill="#60b99b" />
        <rect x="3.5" y="4" width="19" height="20" rx="6" fill="#9adcc0" />
        <rect x="7" y="14" width="12" height="7" rx="2.4" fill="#fff0ae" />
        <path d="M10 17h6" />
        <circle cx="13" cy="9" r="2.3" fill="#fffdf6" strokeWidth="1.25" />
      </g>}
      {name === 'wardrobe' && <>
        <path stroke="#614554" d="M8 3Q13 9 18 3L25 7L22 13L19.5 12V21Q19.5 23 17.5 23H8.5Q6.5 23 6.5 21V12L4 13L1 7Z" fill="#ffb7c4" />
        <path fill="#fffae9" d="M13 17C5 12 11 9 13 12C15 9 21 12 13 17Z" />
      </>}
    </svg>
  )
}
