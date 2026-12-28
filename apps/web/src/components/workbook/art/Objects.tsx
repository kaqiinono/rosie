import type { ReactNode } from 'react'

export const objects: Record<string, ReactNode> = {
  '🎾': <g transform="rotate(-28 32 32)">
    <circle cx="32" cy="32" r="27" fill="#cbe653"/>
    <path d="M18 10C34 26 34 38 18 54M46 10C30 26 30 38 46 54" stroke="#fffceb" strokeWidth="5"/>
    <circle cx="32" cy="32" r="27"/>
  </g>,
  '🪁': <g>
    <path d="M30 43C31 61 12 43 5 57"/>
    <path fill="#ffb931" d="M20 51L14 45 11 53ZM20 51L26 57 28 48Z"/>
    <path fill="#ff7762" d="M40 4L59 22 30 46 11 14Z"/>
    <path fill="#56c7c1" d="M40 4L36 18 11 14Z"/>
    <path fill="#ffcc4b" d="M36 18L59 22 30 46Z"/>
    <path d="M30 46L36 18"/>
  </g>,
  '🎈': <g>
    <path d="M32 45C22 52 43 53 32 61"/>
    <path fill="#ed5248" d="M32 38L27 47Q32 49 37 47Z"/>
    <path fill="#ff7366" d="M32 3C60 3 56 38 32 43 8 38 4 3 32 3Z"/>
    <path fill="#ffe895" stroke="none" d="M32 12L35 19 43 20 37 25 39 33 32 29 25 33 27 25 21 20 29 19Z"/>
  </g>,
  '🪀': <g>
    <path d="M34 30C43 11 52 19 56 11 60 3 49 1 49 8 49 16 60 18 59 30"/>
    <circle cx="26" cy="39" r="21" fill="#7196e8"/>
    <circle cx="32" cy="34" r="21" fill="#ffbb41"/>
    <circle cx="32" cy="34" r="14" fill="#ff745e"/>
    <circle cx="32" cy="34" r="6" fill="#ffedbb"/>
  </g>,
  '🚗': <g>
    <path fill="#fa725b" d="M4 43V31Q4 26 10 25L16 15Q18 11 25 11H34Q39 11 42 15L50 26Q60 27 60 37V43Q60 47 56 47H8Q4 47 4 43Z"/>
    <path fill="#b9eff5" d="M13 27L20 17Q21 16 24 16H34Q37 16 39 19L45 27Z"/>
    <path d="M29 16V27M32 33H36"/>
    <path fill="#ffe072" d="M59 33H54A3 3 0 0 0 54 39H60Z"/>
    {[17,47].map(x=><g key={x}>
      <circle cx={x} cy="46" r="8" fill="#4d5263"/>
      <circle cx={x} cy="46" r="3.5" fill="#fff4de" stroke="none"/>
    </g>)}
  </g>,
  '⚽': <g>
    <circle cx="32" cy="32" r="27" fill="#fffdf1"/>
    <path d="M32 32V10M32 32L53 25M32 32L45 50M32 32L19 50M32 32L11 25"/>
    <path fill="#49556f" d="M32 21L43 29 39 41H25L21 29ZM22 7Q32 3 42 7L32 14ZM6 39Q3 28 9 18L15 26ZM58 39Q61 28 55 18L49 26ZM10 48L21 47 25 58Q16 55 10 48ZM54 48L43 47 39 58Q48 55 54 48Z"/>
  </g>,
  '🪅': <g>
    <path strokeWidth="5" d="M31 25L37 59"/>
    <path stroke="#e7a25b" strokeWidth="2" d="M31 25L37 59"/>
    {['#ff7163','#ffc446','#6ed5bd','#84abf9'].map((fill,i)=>
      <path key={fill} transform={`rotate(${i*90} 31 27)`} fill={fill}
        d="M31 27L8 22 25 4Q37 11 31 27Z"/>)}
    <circle cx="31" cy="27" r="5" fill="#fff5ca"/>
  </g>,
  '🧩': <g transform="rotate(10 32 32)">
    <path fill="#6acdb3" d="M9 18Q9 14 13 14H23C18 0 40 0 35 14H45Q49 14 49 18V28C63 23 63 45 49 40V50Q49 54 45 54H35C40 40 18 40 23 54H13Q9 54 9 50V40C23 45 23 23 9 28Z"/>
    <path d="M25 32Q30 37 35 32"/>
    <path strokeWidth="4" d="M23 26V27M37 26V27"/>
  </g>,
  '🎁': <g>
    <path fill="#ff7560" d="M32 21C3 24 12 -9 32 17 52 -9 61 24 32 21Z"/>
    <rect x="9" y="25" width="46" height="34" rx="5" fill="#ffc653"/>
    <rect x="5" y="18" width="54" height="13" rx="4" fill="#ffdb74"/>
    <path fill="#ff7560" d="M26 18H38V59H26Z"/>
    <circle cx="32" cy="16" r="5" fill="#ff9576"/>
  </g>,
  '👟': <g transform="rotate(-10 32 32)">
    <path fill="#75b7f2" d="M6 45V20Q6 15 11 18Q23 24 26 15Q28 11 33 15L45 30Q63 32 59 45Z"/>
    <path fill="#fff6da" d="M6 40Q33 45 59 40V46Q59 51 53 51H10Q6 51 6 47Z"/>
    <path fill="#ffb83e" d="M7 25Q15 25 21 41L6 40Z"/>
    <path d="M29 24L36 20M34 30L41 26M39 36L46 31" stroke="#fffdf4" strokeWidth="4"/>
  </g>,
  '👒': <g transform="rotate(-9 32 32)">
    <ellipse cx="32" cy="41" rx="29" ry="11" fill="#ffd267"/>
    <path fill="#ffde88" d="M13 39Q15 11 32 11T51 39Q32 46 13 39Z"/>
    <path fill="#fc7566" d="M14 30Q32 36 50 30L51 39Q32 46 13 39Z"/>
    <path fill="#f95a66" d="M43 35Q31 23 32 37T43 35Q54 22 54 35T43 35Z"/>
    <circle cx="43" cy="35" r="4" fill="#ffdc71"/>
  </g>,
  '🏮': <g>
    <path d="M32 4V9"/>
    <path d="M27 49L25 59M32 49V60M37 49L39 59" stroke="#d64936" strokeWidth="4"/>
    <rect x="21" y="8" width="22" height="42" rx="3" fill="#ffc750"/>
    <rect x="9" y="13" width="46" height="32" rx="16" fill="#ff6752"/>
    <path d="M28 14C19 22 19 36 28 44M36 14C45 22 45 36 36 44" stroke="#af3e28"/>
    <path d="M32 15V43" stroke="#ffcb51" strokeWidth="3"/>
  </g>,
  '🤖': <g>
    <path d="M32 9V18"/>
    <circle cx="32" cy="8" r="5" fill="#ff715d"/>
    <rect x="3" y="27" width="58" height="15" rx="5" fill="#ffb953"/>
    <rect x="9" y="16" width="46" height="40" rx="11" fill="#89d8eb"/>
    <rect x="15" y="23" width="34" height="19" rx="8" fill="#454963"/>
    <path stroke="#fff7bc" strokeWidth="5" d="M24 31V34M40 31V34"/>
    <path d="M26 48Q32 54 38 48"/>
  </g>,
  '✈': <g transform="rotate(42 32 32)">
    <path fill="#73baf4" d="M27 18L5 33V40L27 34H37L59 40V33L37 18Z"/>
    <path fill="#ff7b60" d="M28 45L19 53V58L32 55 45 58V53L36 45Z"/>
    <path fill="#fff1d5" d="M32 2C23 4 25 30 28 49Q32 63 36 49C39 30 41 4 32 2Z"/>
    <path d="M28 16Q32 13 36 16" strokeWidth="3"/>
  </g>,
  '🎒': <g>
    <rect x="24" y="4" width="16" height="16" rx="6" fill="#ffbb50"/>
    <rect x="6" y="33" width="52" height="23" rx="5" fill="#5ab6c2"/>
    <rect x="12" y="11" width="40" height="49" rx="13" fill="#ff8167"/>
    <rect x="18" y="34" width="28" height="20" rx="6" fill="#ffcb53"/>
    <path d="M19 41H45M37 41V46"/>
    <path fill="#fff2d7" d="M32 17L38 23 32 29 26 23Z"/>
  </g>,
  '☕': <g>
    <path d="M22 15Q17 11 22 6M33 15Q28 11 33 6"/>
    <path fill="#7acde1" fillRule="evenodd" d="M39 22H51C68 22 60 47 39 45ZM44 28H50C57 28 51 39 44 38Z"/>
    <path fill="#7acde1" d="M6 22H47C47 45 42 54 27 54S6 45 6 22Z"/>
    <ellipse cx="26.5" cy="22" rx="20.5" ry="4" fill="#b57246"/>
    <path fill="#fb745e" d="M26 46C12 38 21 27 26 35 32 27 40 38 26 46Z"/>
  </g>,
  '🧤': <g transform="rotate(-15 32 32)">
    <path fill="#f47364" d="M20 48Q11 37 10 27V18C10 0 40 0 40 18V29Q50 16 55 25Q60 33 46 47Z"/>
    <path d="M17 22L22 28 27 22 32 28 37 22" stroke="#fff1c6" strokeWidth="3"/>
    <rect x="17" y="45" width="31" height="12" rx="4" fill="#ffc957"/>
    <path d="M25 48V54M32 48V54M39 48V54"/>
  </g>,
}
