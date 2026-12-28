import type { ReactNode } from 'react'

const ink = '#493b36'
const cream = '#fff7df'
const gold = '#ffcb50'
const coral = '#ff8b74'
const sky = '#a5e5f2'

const dot = (x:number,y:number,r=2.8,fill=ink) =>
  <circle cx={x} cy={y} r={r} stroke="none" fill={fill}/>
const eyes = (left:number,right:number,y:number) => <>{dot(left,y)}{dot(right,y)}</>
const muzzle = <g>
  <ellipse cx="32" cy="44" rx="14" ry="10" fill={cream} stroke="none"/>
  <path d="M28 40h8q-4 7-8 0" fill={ink}/>
  <path d="M32 43q-3 6-8 2m8-2q3 6 8 2"/>
</g>

const tiger = <g fill="#ffad48">
  <circle cx="14" cy="16" r="10"/><circle cx="50" cy="16" r="10"/>
  {dot(14,16,5,cream)}{dot(50,16,5,cream)}
  <path d="M6 35C6 2 58 2 58 35C65 66-1 66 6 35Z"/>
  <path d="M19 13l5 7-1-9m7-1 2 13 2-13m7 1-1 9 5-7M6 32l9 4-9 1m2 7 7-2-5 6M58 32l-9 4 9 1m-2 7-7-2 5 6" fill={ink}/>
  {eyes(22,42,32)}{muzzle}
</g>

const monkey = <g fill="#ad7352">
  <circle cx="11" cy="34" r="9"/><circle cx="53" cy="34" r="9"/>
  {dot(11,34,5,'#ffa894')}{dot(53,34,5,'#ffa894')}
  <path d="M11 35Q9 15 27 10l-3-6q10 0 14 6 17 4 15 25 1 22-21 22T11 35Z"/>
  <path d="M32 22C21 10 8 26 17 37 6 58 58 58 47 37 56 26 43 10 32 22Z" fill="#ffe2b5" stroke="none"/>
  {eyes(23,41,31)}{dot(32,37,2)}
  <path d="M26 42q6 6 12 0" fill="none"/>
</g>

export const animals:Record<string,ReactNode> = {
  '🐦': <g>
    <path d="M23 49v7h-5m16-7v7h-5"/>
    <path fill={gold} d="M15 23 3 29l13 5Z"/>
    <path fill="#65c8e2" d="M10 32C8 9 30 6 38 18L50 33l11-5C58 63 11 60 10 32Z"/>
    <path fill={cream} stroke="none" d="M12 33Q35 28 39 50 17 56 12 33Z"/>
    <path fill="#478bd4" d="M31 32q2-10 20 4-16 17-20-4Z"/>
    {dot(21,23)}{dot(24,30,3,coral)}
  </g>,
  '🦉': <g>
    <ellipse cx="32" cy="38" rx="22" ry="20" fill="#bd7952"/>
    <ellipse cx="32" cy="44" rx="13" ry="12" fill="#ffdc95" stroke="none"/>
    <path fill="#c68659" d="M9 23 7 6l14 7q11-6 22 0L57 6l-2 17q7 17-23 20Q2 40 9 23Z"/>
    <g fill={cream}><circle cx="21" cy="27" r="11"/><circle cx="43" cy="27" r="11"/></g>
    {dot(22,27,4.5)}{dot(42,27,4.5)}
    <path fill={gold} d="m27 34 5-4 5 4-5 7Z"/><path d="m23 45 3 3 3-3m6 0 3 3 3-3"/>
  </g>,
  '🐝': <g>
    <path fill={sky} d="M24 29C1 5 33-4 32 26 46-6 66 22 38 30Z"/>
    <path d="M22 25Q19 15 11 16m7 12Q12 21 6 23"/>
    <path fill={gold} d="M8 39c0-20 39-23 47-3l6 4-7 3C46 63 8 59 8 39Z"/>
    <path fill={ink} stroke="none" d="M29 23q9 15 0 32h7q9-16 0-32Zm14 3q7 13 0 26l7-5q4-9 0-16Z"/>
    {dot(18,35)}<path d="M13 43q4 4 8 0"/>
  </g>,
  '🦋': <g>
    <path d="M32 27Q28 11 22 9m10 18Q36 11 42 9"/>
    <path fill="#a68aee" d="M31 28C7-7-8 19 15 36-5 55 23 67 32 42 41 67 69 55 49 36 72 19 57-7 33 28Z"/>
    <path fill={sky} stroke="none" d="M27 33Q12 12 10 20q0 11 17 13Zm10 0q15-21 17-13 0 11-17 13Z"/>
    {dot(19,45,5,'#ffadba')}{dot(45,45,5,'#ffadba')}
    <rect x="28" y="22" width="8" height="26" rx="4" fill={ink}/>
  </g>,
  '🦅': <g>
    <path fill="#91604d" d="M29 34Q6 34 3 10l24 11 6 8Q44 14 61 12q0 17-10 20l6 1q-6 9-16 9l7 9-17 7-1-12q-10-1-12-12Z"/>
    <path fill={cream} d="M15 30c0-19 24-15 22 1l4 10-9-4-4 6-5-6-7 2Z"/>
    <path fill={gold} d="M20 28Q4 24 7 39q2-7 14-4Z"/>
    {dot(23,26,2.6)}<path d="m19 23 8-2m11 21 6-5"/>
  </g>,
  '🦇': <g>
    <path fill="#967ad8" d="M27 28Q13 8 2 24q8 3 4 15 10-4 13 8 7-5 13 10 6-15 13-10 3-12 13-8-4-12 4-15-11-16-25 4Z"/>
    <path d="M20 30Q10 22 6 39m38-9q10-8 14 9" stroke="#604778"/>
    <path fill="#645984" d="M21 28V9l9 10h4l9-10v19q6 20-11 22-17-2-11-22Z"/>
    {dot(26,29,3,cream)}{dot(38,29,3,cream)}
    <path fill={cream} stroke="none" d="M26 35h12l-3 7-3-5-3 5Z"/>
  </g>,
  '🦜': <g>
    <path fill="#258f8b" d="M31 34 44 60l2-11 9 7-9-26Z"/>
    <path fill="#75cf7e" d="M17 22C18 1 48 0 48 22l-4 13C41 54 16 53 17 31Z"/>
    <circle cx="23" cy="21" r="9" fill={cream} stroke="none"/>
    <path fill="#ff8063" d="M18 20Q3 20 9 35q3-7 12-7Z"/>
    {dot(24,20)}
    <path fill="#27af91" d="M31 33q5-17 21 11-20 1-21-11Z"/><path d="M24 48v5m6-6v6"/>
  </g>,
  '🪰': <g>
    <path d="M20 24 9 20l-3-7m18 19H6m18 7L9 45l-2 6m37-27 11-4 3-7M40 32h18m-18 7 15 6 2 6"/>
    <ellipse cx="32" cy="36" rx="10" ry="21" fill="#657885"/>
    <path d="M24 41h16m-14 7h12" stroke="#dbecfa"/>
    <path fill="#c4f2f3" d="M30 25C-8 39 8 74 30 25Zm4 0c38 14 22 49 0 0Z"/>
    <g fill={coral}><circle cx="24" cy="17" r="9"/><circle cx="40" cy="17" r="9"/></g>
    {eyes(24,40,16)}
  </g>,
  '蜻蜓': <g>
    <path fill={sky} d="M31 25C0 0-11 24 28 26-10 28 4 52 31 29Zm2 0C64 0 75 24 36 26 74 28 60 52 33 29Z"/>
    <path fill={coral} d="M27 20h10l-3 38h-4Z"/>
    <path d="M28 32h8m-7 8h6m-6 8h6"/>
    <g fill="#85cd83"><circle cx="25" cy="13" r="8"/><circle cx="39" cy="13" r="8"/></g>
    {eyes(25,39,13)}
  </g>,
  '🐕': <g fill="#bb7444">
    <path d="M25 14Q7 7 4 30t14 10m21-26q18-7 21 16T46 40"/>
    <path fill="#ffcf8a" d="M13 29C13 3 51 3 51 29l1 9c5 26-45 26-40 0Z"/>
    <ellipse cx="21" cy="29" rx="8" ry="11" stroke="none"/>
    {eyes(22,42,31)}
    {muzzle}<path fill={coral} d="M27 48q5 11 10 0"/>
  </g>,
  '🐈': <g>
    <path fill="#ffba66" d="M8 30 9 7q6-2 16 9 7-2 14 0Q49 5 55 7l1 23C70 65-6 65 8 30Z"/>
    <path fill="#ff9988" stroke="none" d="M13 14v11l8-6Zm38 0v11l-8-6Z"/>
    {eyes(21,43,32)}{muzzle}
    <path d="M15 40 3 38m12 6L4 47m45-7 12-2m-12 6 11 3m-28-31v7m-6-6v4m12-4v4"/>
  </g>,
  '🐘': <g fill="#a4b3dc">
    <ellipse cx="14" cy="31" rx="12" ry="20"/><ellipse cx="50" cy="31" rx="12" ry="20"/>
    <g stroke="none" fill="#f4adad"><ellipse cx="15" cy="31" rx="8" ry="14"/><ellipse cx="49" cy="31" rx="8" ry="14"/></g>
    <path d="M26 44C4 36 15 7 32 7s28 29 6 37q0 10 7 4l4 5q-5 9-15 6-9-3-8-15Z"/>
    <path d="M28 39h6m-7 6h6"/>
    {eyes(23,41,30)}
  </g>,
  '🐄': <g>
    <path fill={gold} d="M16 21Q6 15 14 4q1 9 11 10Zm32 0q10-6 2-17-1 9-11 10Z"/>
    <path fill={ink} d="M20 18Q9 11 2 21q6 11 17 5Zm24 0q11-7 18 3-6 11-17 5Z"/>
    <path fill={cream} d="M13 39V27c0-23 38-23 38 0v12Z"/>
    <path fill="#6a5145" stroke="none" d="M30 11q-2 10-9 9-4 1-7 8 1-15 16-17Zm11 3q-2 6 9 10-2-8-9-10Z"/>
    {eyes(22,42,28)}
    <rect x="10" y="35" width="44" height="22" rx="11" fill="#ffb0a3"/>
    {eyes(24,40,45)}
  </g>,
  '🐎': <g>
    <path fill="#835044" d="M31 20Q32 8 44 8q-1 5 3 8 11 3 12 15l-6-2q9 8 7 24l-14-3Z"/>
    <path fill="#cf8856" d="M14 31q4-6 5-13-4-6 2-14l8 10 9-8 1 11q9 8 10 38l-22 3 3-15-11 7C5 56-1 42 14 31Z"/>
    <path fill={cream} d="M11 33q12 0 11 15-10 9-16-1-3-7 5-14Z"/>
    <path fill="#835044" d="M33 15Q13 5 11 25q15 0 22-10Z"/>
    {dot(25,28)}{dot(11,41,2)}
  </g>,
  '🐖': <g fill="#ffabb7">
    <path d="M9 30 5 9q8-5 22 7m28 14 4-21q-8-5-22 7"/>
    <path d="M7 37c0-33 50-33 50 0 0 27-50 27-50 0Z"/>
    {eyes(20,44,30)}
    <ellipse fill="#ff808e" cx="32" cy="42" rx="13" ry="9"/>
    {eyes(27,37,42)}
  </g>,
  '🐑': <g>
    <path fill={cream} d="M10 22Q4 7 22 10q10-14 20 0 18-3 12 12 14 11 1 20 0 16-15 12-8 11-16 0-15 4-15-12-13-9 1-20Z"/>
    <path fill="#a47560" d="M22 24Q9 17 4 31q4 5 12 2 1 18 16 18t16-18q8 3 12-2-5-14-18-7Z"/>
    <path fill={cream} d="M16 19q-1 12 11 5 5 8 10 0 12 7 11-5"/>
    {dot(24,34,3,cream)}{dot(40,34,3,cream)}
    <path d="m29 41 3 2 3-2m-3 2v3"/>
  </g>,
  '🐅': tiger,
  '🐯': tiger,
  '🦁': <g>
    <path fill="#d2763a" d="M7 23Q2 9 17 10 23-1 32 7q9-8 15 3 15-1 10 13 11 8 0 17 5 14-9 13-5 12-16 4-11 8-16-4Q2 54 7 40-4 31 7 23Z"/>
    <g fill={gold}><circle cx="18" cy="21" r="7"/><circle cx="46" cy="21" r="7"/><circle cx="32" cy="34" r="18" stroke="none"/></g>
    {eyes(23,41,31)}{muzzle}
  </g>,
  '🐼': <g fill={ink}>
    <circle cx="14" cy="15" r="10"/><circle cx="50" cy="15" r="10"/>
    <path fill={cream} d="M6 36c0-34 52-34 52 0 0 28-52 28-52 0Z"/>
    <ellipse cx="20" cy="32" rx="6" ry="9" transform="rotate(32 20 32)"/>
    <ellipse cx="44" cy="32" rx="6" ry="9" transform="rotate(-32 44 32)"/>
    {dot(22,30,2.6,cream)}{dot(42,30,2.6,cream)}
    <path d="M28 40h8q-4 6-8 0"/><path d="M27 46q5 5 10 0" fill="none"/>
  </g>,
  '🐭': <g fill="#b5b9d3">
    <circle cx="16" cy="21" r="14"/><circle cx="48" cy="21" r="14"/>
    {dot(16,21,9,'#ffadba')}{dot(48,21,9,'#ffadba')}
    <path d="M13 38c0-26 38-26 38 0 0 11-15 18-19 18S13 49 13 38Z"/>
    {eyes(23,41,34)}{dot(32,46,4)}
    <path d="M21 42 7 39m14 7L8 50m35-8 14-3m-14 7 13 4"/>
  </g>,
  '🐒': monkey,
  '🐵': monkey,
  '🦒': <g fill={gold}>
    <path d="M27 56V30h14l4 27Z"/><path d="M27 50h7v6h-7m11-6v-6h4v6Z" fill="#b46e40" stroke="none"/>
    <path d="M24 18V7m16 11V7" strokeWidth="4"/>
    {dot(24,7,4)}{dot(40,7,4)}
    <path d="M16 25Q4 26 4 13q8-2 16 5 12-8 24 0 8-7 16-5 0 13-12 12v8q-16 21-32 0Z"/>
    {eyes(24,40,25)}
    <ellipse cx="32" cy="36" rx="15" ry="8" fill="#ffe4ba"/>
    {dot(26,35,2)}{dot(38,35,2)}
  </g>,
  '🦕': <g fill="#70d89b">
    <path d="M47 28q-8 3-9-5 6-8 12-1m-3 14q-12 1-9-7 6-5 14 2" fill="#339c87"/>
    <path d="M5 36q10 4 17-2 5-4 16-1V17c0-16 23-14 23-3q0 8-11 8v19q0 6-4 9v7H36v-7H25v7H15v-9Q7 46 5 36Z"/>
    {dot(47,13,2.6)}{dot(24,40,4,'#319976')}{dot(33,38,3,'#319976')}
  </g>,
  '🐍': <g>
    <path fill="#74cb81" d="M28 31c20 12 6 23-5 15 5-6 22-4 35-7Q47 59 25 58C-6 54 19 32 31 39l-9-7Z"/>
    <path fill="#8cdb6c" d="M7 22C4 6 39 3 39 21c0 17-29 17-32 1Z"/>
    {eyes(15,30,20)}
    <path d="m21 28-6 9-6 1m6-1 2 5" stroke="#db526a" strokeWidth="3"/>
    {dot(30,50,3,gold)}{dot(41,47,3,gold)}
  </g>,
  '🐜': <g fill="#926057">
    <path d="M14 23Q8 14 4 16m18 8q-3-14-9-16M27 40l-7 12h-6m17-12v13h4m0-14 9 12h6"/>
    <ellipse cx="49" cy="33" rx="12" ry="11"/>
    <circle cx="31" cy="36" r="9"/><circle cx="16" cy="30" r="12"/>
    {dot(12,28,3,cream)}<path d="M10 35h4m34-12q-5 9 0 20"/>
  </g>,
  '🐛': <g fill="#98d85b">
    <path d="M15 22 9 10m14 13 5-13M23 45l-2 6m13-5-1 6m13-6v5"/>
    <circle cx="53" cy="36" r="8"/><circle cx="43" cy="40" r="9"/>
    <circle cx="32" cy="39" r="10"/><circle cx="22" cy="37" r="10"/>
    <circle cx="17" cy="28" r="14" fill="#bfe877"/>
    {eyes(11,23,26)}<path d="M14 33q3 3 6 0"/>
  </g>,
  '🐟': <g fill="#70c6ed">
    <path d="M20 21Q26 7 41 9l-4 15m-9 18q6 12 14 10l-4-11" fill="#4996d6"/>
    <path d="M4 33Q22 5 46 27l13-9q-5 14 0 30l-13-9Q22 62 4 33Z"/>
    <path d="M22 18q8 14 0 29" fill="#b1e6f8"/>
    {dot(15,31,3.3)}<path d="M33 27q6 5 0 10m7-7q3 3 0 6"/>
  </g>,
  '🐙': <g fill="#fe8c8e">
    <path d="M13 33C6-2 58-2 51 33q-1 9 7 6c9 4-2 15-10 9 4 13-11 13-12 2q-4 16-8 0c-1 11-16 11-12-2-8 6-19-5-10-9q8 3 7-6Z"/>
    {eyes(22,42,27)}
    {dot(19,34,3,'#e26073')}{dot(45,34,3,'#e26073')}
    <ellipse cx="32" cy="34" rx="5" ry="4" fill="#fcdfbe"/>
  </g>,
  '🐳': <g>
    <path d="M20 17q0-9-8-8m8 8q0-12 9-12" stroke="#4ea7e5" strokeWidth="5"/>
    <path fill="#62b0ec" d="M5 36C2 13 36 10 41 32q2 9 9 2-9-4-8-13 10 1 11 7 2-7 8-9 2 11-5 17C50 66 7 62 5 36Z"/>
    <path fill={cream} d="M6 39q22 8 43 8C37 60 11 60 6 39Z"/>
    <path fill="#468bd2" d="M28 39q9-5 11 7-9 2-11-7Z"/>
    {dot(16,32,3.3)}
  </g>,
  '🐬': <g>
    <path fill="#66ccd8" d="M10 28Q15 15 27 16l7-9q6 0 6 11 13 6 13 24l8 7q-6 3-11-1l-9 6q-1-8 6-12-4-10-16-9L8 39q-11-3 2-11Z"/>
    <path fill="#d6f4f6" stroke="none" d="M8 37q19-19 36-4l-14-1Z"/>
    <path fill="#459bb8" d="M24 32q-3 13 13 13l-6-13"/>
    {dot(18,25,3)}
  </g>,
  '🦈': <g>
    <path fill="#91abca" d="M3 33q8-11 20-13 5-12 15-15l-1 15 12 8 12-12-5 15 3 14-10-6-11 5-4 12-10-11Q10 45 3 33Z"/>
    <path fill={cream} stroke="none" d="M6 34q22 3 37 4L31 43C20 45 13 43 6 34Z"/>
    <path fill={ink} d="M8 35h15q-6 8-15 0Z"/><path fill={cream} stroke="none" d="m11 34 3 4 2-4 2 4 2-4"/>
    {dot(16,29)}<path d="m12 24 8 2m8 1v7m5-7v7"/>
  </g>,
  '🐠': <g fill={gold}>
    <path d="M5 32q21-37 40-6l14-10q-5 18 0 32L45 38Q28 66 5 32Z"/>
    <path fill={coral} d="M20 16q9 15 0 30l7 4q10-19 0-36Zm16 1q5 13 0 29l8-7q4-8 0-14Z"/>
    {dot(15,31,3.5)}
  </g>,
  '🐡': <g>
    <path fill="#ffb15b" d="m45 28 14-8-3 13 3 12-13-6Z"/>
    <path fill="#ffdc76" d="M8 26 5 15l11 1 3-10 10 6 9-8 3 12 12 1-5 11 5 10-7 5-2 11-12-2-6 8-7-8-10 2-1-12-5-6Z"/>
    <path fill="#ffeec5" stroke="none" d="M10 38q18-10 35 0-19 26-35 0Z"/>
    {dot(17,29,3.4)}{dot(29,22,3,'#c77d39')}{dot(38,28,3,'#c77d39')}
    <ellipse cx="8" cy="36" rx="5" ry="3.5" fill={coral}/>
  </g>,
  '🦑': <g fill="#d9a1ea">
    <path d="M22 43Q6 63 6 42m36 1q16 20 16-1M25 44l-4 12m10-10v13m7-15 4 13" stroke="#93539f" strokeWidth="6"/>
    <path d="M16 32Q2 23 32 4 62 23 48 32Z" fill="#bd80ca"/>
    <path d="M32 4Q17 14 17 33c0 20 30 20 30 0Q47 14 32 4Z"/>
    {eyes(25,39,32)}<path d="M29 38q3 3 6 0"/>
  </g>,
  '🦐': <g>
    <path d="M18 16Q1 10 4 29m21-14Q9 1 5 10m20 24-3 6m12-7-4 7"/>
    <path fill={coral} d="M5 22c19-21 54-9 53 10q0 20-25 20L22 59l2-9-8-6 15 1q16-4 8-14Q25 42 5 22Z"/>
    <path d="M37 13q-6 10 2 18m12-10q-8 2-11 10m3 5 14-3m-16 9 9 5"/>
    {dot(19,21,3)}
  </g>,
}
