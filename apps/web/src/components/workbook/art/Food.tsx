import type { ReactNode } from 'react'

const stem = <g>
  <path d="M32 25v33" strokeWidth="4" stroke="#467955"/>
  <path fill="#8CD26B" d="M32 54Q13 54 10 37Q28 36 32 54Z"/>
  <path fill="#61C18B" d="M32 48Q34 34 54 33Q51 49 32 48Z"/>
</g>

const leaf = <path fill="#8BD468" d="M32 17Q31 3 51 5Q48 19 32 17Z"/>
const loaf = <g>
  <path fill="#F8B058" d="M5 37C5 16 26 12 37 12C51 12 60 22 60 37C60 47 49 51 32 51S5 50 5 37Z"/>
  <path stroke="#975025" strokeWidth="4" d="M18 19q6 1 8 8m3-12q6 1 9 9m2-10q6 2 9 8"/>
</g>

export const food: Record<string, ReactNode> = {
  '🍎': <g>
    <path fill="#FF655D" d="M32 19C15 9 4 22 7 37C9 50 16 62 28 57Q32 55 36 57C47 62 55 51 57 37C60 20 48 10 32 19Z"/>
    <path strokeWidth="3.5" d="M32 22Q31 12 24 7"/>
    {leaf}
    <path d="M26 21q6 4 12 0"/>
  </g>,
  '🍊': <g>
    <ellipse cx="32" cy="36" rx="26" ry="23" fill="#FFAB39"/>
    <path d="M31 18Q30 10 22 7" strokeWidth="3"/>
    {leaf}
    <path d="M15 37h.2M19 44h.2M25 40h.2" stroke="#CE601E" strokeWidth="3.5"/>
  </g>,
  '🍓': <g>
    <path fill="#F75865" d="M32 15C54 8 61 23 51 39Q40 58 32 59Q24 58 13 39C3 23 10 8 32 15Z"/>
    <path fill="#8BD468" d="M32 13Q22 6 14 9L23 15L14 21L27 20L32 27L37 20L50 21L41 15L50 9Q42 6 35 12L36 5L31 5Z"/>
    <path d="M18 28v2m7 6v2m7-7v2m7 3v2m7-10v2M32 45v2" stroke="#FFE699" strokeWidth="3.5"/>
  </g>,
  '🥝': <g>
    <circle cx="32" cy="32" r="27" fill="#C18657"/>
    <circle cx="32" cy="32" r="23" fill="#A6D95D" stroke="none"/>
    <circle cx="32" cy="32" r="9" fill="#FFF4BE" stroke="none"/>
    {Array.from({length:12},(_,i)=><path key={i} transform={`rotate(${i*30} 32 32)`} d="M32 16v3" strokeWidth="3"/>)}
  </g>,
  '🍒': <g>
    <path d="M30 35Q27 22 39 6" strokeWidth="3"/>
    <path fill="#6EC783" d="M36 10Q20 2 11 17Q28 22 36 10Z"/>
    <path fill="#EC4160" d="M31 26C21 20 10 29 12 42C14 55 26 61 38 57C51 53 55 39 48 29Q42 22 31 26Z"/>
    <path d="M24 29q6 5 12 0"/>
  </g>,
  '🍋': <g transform="rotate(-32 32 32)">
    <path fill="#FFDC50" d="M9 25C18 10 46 10 55 25C62 25 62 39 55 39C44 54 20 54 9 39C2 39 2 25 9 25Z"/>
    <path fill="#8BD468" d="M27 14Q37 1 51 8Q42 18 27 14Z"/>
    <path stroke="#DE9630" strokeWidth="3" d="M17 32h.1M22 38h.1M24 29h.1"/>
  </g>,
  '🍑': <g>
    <path fill="#84CE72" d="M32 19Q15 24 6 9Q23 4 32 19ZM32 19Q38 2 56 6Q51 20 32 19Z"/>
    <path fill="#FF9A8D" d="M32 17C15 6 2 23 8 39C11 49 22 52 32 60C42 52 53 49 56 39C62 23 49 6 32 17Z"/>
    <path d="M32 17Q45 26 37 42" stroke="#CD544F" strokeWidth="3"/>
  </g>,
  '🥛': <g>
    <path fill="#C2E9F2" d="M11 8Q32 3 53 8L48 53Q47 60 32 60T16 53Z"/>
    <path fill="#FFFDF2" stroke="none" d="M16 20H48L45 52Q44 56 32 56T19 52Z"/>
    <ellipse cx="32" cy="20" rx="16" ry="3.5" fill="#FFFDF2" stroke="#7CAABD" strokeWidth="1.6"/>
    <path d="M11 8Q32 13 53 8"/>
  </g>,
  '🧋': <g>
    <path fill="#74C0EF" d="M19 12V5H47V12L53 22V58H11V22Z"/>
    <path fill="#FFFDF5" d="M11 22H39V58H11Z"/>
    <path fill="#D4F2FA" d="M11 22L19 12H47L39 22Z"/>
    <path d="M39 22H53L47 12"/>
    <path fill="#68B8ED" d="M25 28Q17 38 17 42A8 8 0 0 0 33 42Q33 38 25 28Z"/>
  </g>,
  '🍰': <g>
    <path fill="#FFCA76" d="M6 31L39 16Q54 18 58 28V53Q58 56 55 56H8Q6 56 6 53Z"/>
    <path fill="#FA7389" d="M6 41H58V48H6Z"/>
    <path fill="#FFF4DE" d="M6 31L39 16Q54 18 58 28V35Q53 41 46 35Q40 41 33 35Q26 41 19 35Q12 41 6 35Z"/>
    <path d="M6 31L58 28"/>
    <path fill="#FB5161" d="M29 22Q25 8 37 8Q48 9 44 23Z"/>
    <path fill="#83CC68" d="M28 6L37 8L44 5L41 12L30 12Z"/>
  </g>,
  '🥐': <g transform="rotate(-12 32 32)">
    <path fill="#F2A642" d="M8 25Q0 45 17 55L24 33H40L47 55Q64 45 56 25Z"/>
    <path fill="#FFC165" d="M23 12Q8 13 6 28L18 41L31 31L46 41L58 28Q56 13 41 12Z"/>
    <path fill="#FFCD70" d="M19 12Q32 4 45 12L39 34H25Z"/>
  </g>,
  '🍞': loaf,
  '🥖': <g>
    <g transform="translate(3 -3) scale(.9)">{loaf}</g>
    <path fill="#FFC975" d="M6 32H58L54 56H10Z"/>
    <path fill="#F76D65" d="M27 32H37V56H27Z"/>
    <path fill="#F76D65" d="M32 34C11 37 15 17 27 26L32 32L37 26C49 17 53 37 32 34Z"/>
  </g>,
  '🍮': <g>
    <ellipse fill="#CCE9F8" cx="32" cy="48" rx="28" ry="10"/>
    <path fill="#FFD25F" d="M14 20H50L55 44C55 55 9 55 9 44Z"/>
    <path fill="#B76637" d="M12 29L14 19C14 9 50 9 50 19L52 29Q48 32 43 28V34A4 4 0 0 1 35 34V30Q21 33 12 29Z"/>
    <path d="M14 19Q32 28 50 19"/>
  </g>,
  '🍭': <g transform="rotate(27 32 32)">
    <rect x="29" y="34" width="6" height="29" rx="3" fill="#FFF7DE"/>
    <circle cx="32" cy="23" r="20" fill="#F66188"/>
    <path d="M33 23C31 16 22 22 27 28C34 36 46 27 41 17C34 4 14 14 18 27C22 40 38 42 46 32" stroke="#FFF0CE" strokeWidth="4"/>
  </g>,
  '🧃': <g>
    <path d="M35 21L43 6H54" strokeWidth="7"/>
    <path d="M35 21L43 6H54" strokeWidth="3" stroke="#F7796A"/>
    <path fill="#FFAE3E" d="M10 19L22 13H48L54 19V53L44 59H10Z"/>
    <path fill="#FFE083" d="M10 19H44V59H10Z"/>
    <path d="M44 19L48 13"/>
    <circle cx="27" cy="42" r="10" fill="#FF9535"/>
    <path fill="#84CF76" d="M26 32Q28 24 38 26Q35 34 26 32Z"/>
  </g>,
  '🍦': <g>
    <path fill="#EEAC53" d="M15 28H49L35 58Q32 62 29 58Z"/>
    <path d="M22 36L36 50M30 32L40 42M42 36L28 50M34 32L24 42" stroke="#B56834"/>
    <path fill="#FFB3BC" d="M14 24A18 18 0 0 1 50 24Q59 34 47 36Q42 37 37 34Q32 39 27 34Q22 37 17 36Q5 34 14 24Z"/>
    <path fill="#FFF6D7" d="M14 21Q17 6 32 6Q47 6 50 21Q44 26 37 20Q31 27 26 21Q20 26 14 21Z"/>
  </g>,
  '🫗': <g>
    <rect fill="#F17B55" x="21" y="4" width="18" height="9" rx="2"/>
    <path fill="#FFF4C3" d="M23 13H37V18C50 20 54 26 54 36V53Q54 59 48 59H16Q10 59 10 53V33Q10 21 23 18Z"/>
    <path fill="#FFC336" d="M10 31H54V53Q54 59 48 59H16Q10 59 10 53Z"/>
    <path fill="#FFFBDB" d="M32 34Q24 43 24 47A8 8 0 0 0 40 47Q40 43 32 34Z"/>
  </g>,
  '🍬': <g transform="rotate(-27 32 32)">
    <path fill="#FFBC63" d="M21 29L8 19L4 25L7 32L4 39L8 45L21 35H43L56 45L60 39L57 32L60 25L56 19L43 29Z"/>
    <circle cx="32" cy="32" r="16" fill="#FF708B"/>
    <path stroke="#FFF1C8" strokeWidth="5" d="M23 38L30 21M34 43L41 26"/>
  </g>,
  '🍜': <g transform="rotate(16 32 32)">
    <path fill="#FFE4A2" d="M18 6H46L43 34L47 58H17L21 34Z"/>
    <path d="M24 7L26 31L23 57M32 7V57M40 7L38 31L41 57" stroke="#DA9B50"/>
    <rect x="17" y="22" width="30" height="20" rx="3" fill="#ED7660"/>
    <circle cx="32" cy="32" r="6" fill="#FFF5D6"/>
  </g>,
  '🍚': <g>
    <path fill="#F6CA8A" d="M19 8Q32 2 45 8L41 17Q56 27 55 49Q56 58 47 58H17Q8 58 9 49Q8 27 23 17Z"/>
    <path d="M21 17H43" stroke="#B85C38" strokeWidth="5"/>
    <path fill="#FFFCF3" d="M16 40Q15 32 23 32Q32 22 41 32Q49 32 48 40Z"/>
    <path fill="#72C3C2" d="M15 40H49Q46 52 32 52T15 40Z"/>
  </g>,
  '🌷': <g>
    {stem}
    <path fill="#FFAFBF" d="M19 20L32 4L45 20Z"/>
    <path fill="#F76989" d="M13 8Q27 10 32 22Q39 10 51 8Q55 34 32 34T13 8Z"/>
    <path d="M32 22Q29 26 28 33"/>
  </g>,
  '🌻': <g>
    {stem}
    <g transform="translate(32 24)">
      {Array.from({length:10},(_,i)=><ellipse key={i} transform={`rotate(${i*36})`} cy="-13" rx="5.5" ry="8.5" fill="#FFCE3F"/>)}
      <circle r="11" fill="#AA6036"/>
      <path d="M-4-3h.1M4-3h.1M0 4h.1" strokeWidth="3"/>
    </g>
  </g>,
  '🌹': <g>
    {stem}
    <path fill="#F34B63" d="M12 15Q14 6 25 8Q34 0 43 9Q54 10 51 23Q48 37 32 37Q15 37 12 15Z"/>
    <path fill="#FF8991" d="M20 15C25 7 45 9 44 17Q43 25 30 24Q18 23 20 15Z"/>
    <path d="M37 17Q32 13 29 18Q28 21 35 22M13 15Q31 18 41 35M51 15Q39 19 34 27"/>
  </g>,
  '✿': <g>
    {stem}
    <path fill="#FF9BB8" d="M23 14A9 9 0 0 1 41 14A9 9 0 0 1 47 31A9 9 0 0 1 32 40A9 9 0 0 1 17 31A9 9 0 0 1 23 14Z"/>
    <circle cx="32" cy="24" r="8" fill="#FFDA48"/>
  </g>,
  '🪴': <g>
    <path fill="#7CCB74" d="M32 38Q12 17 32 4Q52 17 32 38Z"/>
    <path fill="#54B287" d="M32 38Q8 38 6 17Q27 16 32 38ZM32 38Q37 16 58 17Q56 38 32 38Z"/>
    <path d="M32 14V37M17 25L29 36M47 25L35 36"/>
    <path fill="#F08B5B" d="M14 39H50L46 55Q45 59 41 59H23Q19 59 18 55Z"/>
    <rect x="11" y="33" width="42" height="10" rx="4" fill="#FFBA76"/>
  </g>,
  '💐': <g>
    <path fill="#7CCB74" d="M32 49Q7 32 5 12Q17 13 32 32Q47 13 59 12Q57 32 32 49Z"/>
    <circle cx="32" cy="14" r="10" fill="#FF6980"/>
    <circle cx="18" cy="24" r="10" fill="#FFCB42"/>
    <circle cx="46" cy="24" r="10" fill="#FFAFBE"/>
    <circle cx="32" cy="27" r="9" fill="#FF7C58"/>
    <path fill="#FFEDA8" d="M5 29Q20 28 32 36Q44 28 59 29L38 49L42 58H22L26 49Z"/>
    <path d="M32 36L25 46M24 48H40"/>
    <path fill="#F57788" d="M32 48C18 37 17 55 32 50C47 55 46 37 32 48Z"/>
  </g>,
}
