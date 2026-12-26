import type { SpiritFoodCode } from '@rosie/core/spirit-feeding'

export { foodCodes } from '@rosie/core/spirit-feeding'
export type FoodId = SpiritFoodCode
export type Food = { sku: FoodId; title: string; price: number; active: boolean; version: number }
export const nutrition = {
  apple: 10, strawberry: 15, berry: 20, cream_cake: 25, rainbow: 30,
  cake: 40, lotus: 60, feast: 20, banquet: 50,
} as const satisfies Record<FoodId, number>

const grades = {
  common: { tone: 'white', label: '普通', badge: 'bg-slate-100 text-slate-700' },
  fine: { tone: 'mint', label: '精良', badge: 'bg-green-100 text-green-900' },
  rare: { tone: 'sky', label: '稀有', badge: 'bg-sky-100 text-sky-900' },
  epic: { tone: 'violet', label: '史诗', badge: 'bg-violet-100 text-violet-900' },
  legendary: { tone: 'peach', label: '传说', badge: 'bg-orange-100 text-orange-900' },
} as const
export function groupFood(id: FoodId) {
  return id === 'feast' || id === 'banquet'
}
function flavor(id: FoodId, name: string, grade: keyof typeof grades) {
  const effect = (groupFood(id) ? '全体饱腹 +' : '饱腹 +') + nutrition[id]
  return { name, effect, ...grades[grade] }
}
export const flavors = {
  apple: flavor('apple', '普通苹果', 'common'),
  strawberry: flavor('strawberry', '甜甜草莓', 'common'),
  berry: flavor('berry', '仙桃', 'fine'),
  cream_cake: flavor('cream_cake', '奶油蛋糕', 'fine'),
  rainbow: flavor('rainbow', '灵果', 'rare'),
  cake: flavor('cake', '百花蜜', 'rare'),
  lotus: flavor('lotus', '天山雪莲', 'epic'),
  feast: flavor('feast', '灵宠盛宴', 'epic'),
  banquet: flavor('banquet', '蟠桃盛宴', 'legendary'),
} as const

export function FoodGrade({ id }: { id: FoodId }) {
  const { label, badge } = flavors[id]
  return <span className={'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ' + badge}>
    <span aria-hidden className="size-1.5 rounded-full bg-current" />{label}
  </span>
}

export function FoodArt({ id, size = 100 }: { id: FoodId; size?: number }) {
  const fruit = id === 'apple' || id === 'rainbow'
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 112 112" className="max-w-full">
    <ellipse cx="56" cy="96" rx="35" ry="6" fill="#f3d5ab" />
    <g stroke="#673821" strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">
      {fruit && <>
        <path d="M56 37 Q54 19 63 11" fill="none" />
        <path d="M54 30 Q31 34 28 12 Q52 9 54 30Z" fill="#84d45c" />
        <path d="M56 36 C28 20 8 45 23 76 Q35 105 56 93 Q79 105 91 72 C102 39 83 20 56 36Z"
          fill={id === 'apple' ? '#ff6657' : '#ffcb52'} />
        {id === 'rainbow' && <>
          {['#ed639c','#ff8842','#fbde52','#46bc94','#627dec'].map((color,i) =>
            <path key={color} d={'M' + (29 + i * 5) + ' 67 a' + (27 - i * 5) + ' ' + (27 - i * 5) + ' 0 0 1 ' + (54 - i * 10) + ' 0'}
              stroke={color} strokeWidth="6" fill="none" />)}
          <path d="M56 61 L60 71 72 72 63 80 65 90 56 84 46 90 49 80 40 72 52 71Z" fill="#fffde5" />
        </>}
      </>}
      {id === 'strawberry' && <Strawberry />}
      {id === 'cream_cake' && <>
        <ellipse cx="56" cy="87" rx="47" ry="11" fill="#b6e7f1" />
        <path d="M17 46H95V79C95 96 17 96 17 79Z" fill="#ffdc91" />
        <path d="M17 59C27 72 85 72 95 59V70C85 83 27 83 17 70Z" fill="#ff8697" />
        <path d="M17 44C17 24 95 24 95 44V54Q88 65 80 54Q74 73 61 55Q52 68 43 56Q36 72 27 53Q17 60 17 50Z" fill="#fffdf4" />
        <path d="M22 44Q56 56 90 44" stroke="#f3d6ba" fill="none" />
        <g transform="translate(32 3) scale(.43)" strokeWidth="6"><Strawberry /></g>
      </>}
      {id === 'berry' && <Peach />}
      {id === 'lotus' && <>
        <ellipse cx="56" cy="88" rx="42" ry="11" fill="#71d9c0" />
        {[-60,-30,0,30,60].map(angle => <path key={angle} transform={`rotate(${angle} 56 82)`}
          d="M56 84Q22 57 56 18Q90 57 56 84Z" fill={angle === 0 ? '#fff' : '#c4eeff'} />)}
        <ellipse cx="56" cy="80" rx="21" ry="12" fill="#ffe181" />
      </>}
      {id === 'cake' && <>
        <rect x="21" y="28" width="70" height="67" rx="23" fill="#ffbe46" />
        <path d="M23 28H89V47Q82 58 72 47Q64 70 51 46Q33 56 23 44Z" fill="#ffe989" />
        <rect x="24" y="15" width="64" height="16" rx="7" fill="#df8a47" />
        <circle cx="56" cy="71" r="18" fill="#fff8d8" />
      </>}
      {id === 'banquet' && <>
        <ellipse cx="56" cy="78" rx="52" ry="19" fill="#ffcd58" />
        {[[30,2],[4,28],[51,28]].map(([x,y]) => <g key={x} transform={`translate(${x} ${y}) scale(.5)`}><Peach /></g>)}
        <path d="M8 78Q56 98 104 78L86 97H26Z" fill="#ff9789" />
      </>}
      {id === 'feast' && <>
        <ellipse cx="56" cy="73" rx="50" ry="21" fill="#95d8e7" />
        <path d="M17 67 Q17 35 46 37 Q63 8 83 43 Q99 46 94 65 Q64 94 17 67Z" fill="#fff9dd" />
        <circle cx="37" cy="49" r="17" fill="#ff6a5d" />
        <circle cx="77" cy="53" r="15" fill="#ffc149" />
        <path d="M22 35 Q18 17 39 29 Q55 12 56 32 L38 41Z" fill="#69c474" />
        <path d="M34 70 Q49 37 65 70 L55 80Z" fill="#ff779c" />
        <path d="M11 74 Q55 99 101 74" fill="none" />
      </>}
      {id === 'apple' && <>
        <path d="M42 70 v3 M69 66 v3 M51 76 q6 6 11 -1" fill="none" />
      </>}
    </g>
  </svg>
}

function Peach() {
  return <>
    <path d="M55 91Q8 100 9 60Q35 58 55 91Q75 58 103 60Q103 99 55 91Z" fill="#86d990" />
    <path d="M54 12C45 32 14 29 18 64C22 98 88 100 94 63C97 34 70 32 54 12Z" fill="#ff99a2" />
    <path d="M55 26Q78 46 59 72" stroke="#cc4e73" fill="none" />
  </>
}

function Strawberry() {
  return <>
    <path d="M56 31C21 10 4 44 28 74Q56 117 84 74C108 44 91 10 56 31Z" fill="#ff5269" />
    <path d="M56 28Q53 11 68 9M55 26Q30 9 25 28L42 31L32 43L53 37L62 46L68 33L86 33Q77 16 55 26Z" fill="#7acf66" />
    <path d="M25 52Q24 45 28 42" stroke="#ffbfc4" strokeWidth="5" fill="none" />
    <path d="M39 52l1 3M74 46l-1 4M56 54v3M83 58l-2 3M32 64l2 3M48 79l1 3M66 78l-1 3"
      stroke="#ffeb94" strokeWidth="4" fill="none" />
    <path d="M45 64v2M67 64v2M52 69q4 5 8 0" fill="none" />
  </>
}
