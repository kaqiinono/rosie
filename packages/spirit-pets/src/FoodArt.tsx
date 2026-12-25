export const foodCodes = ['apple','berry','cake','rainbow','feast','banquet','lotus'] as const
export type FoodId = typeof foodCodes[number]
export type Food = { sku: FoodId; title: string; price: number; active: boolean; version: number }
export const nutrition = { apple:10, berry:20, cake:60, rainbow:40, lotus:100, feast:20, banquet:50 } as const
export function groupFood(id: FoodId) {
  return id === 'feast' || id === 'banquet'
}
function effect(id: FoodId) {
  return (groupFood(id) ? '全体饱腹 +' : '饱腹 +') + nutrition[id]
}
export const flavors = {
  apple: { tone: 'peach', effect: effect('apple'), name: '苹果' },
  berry: { tone: 'peach', effect: effect('berry'), name: '仙桃' },
  cake: { tone: 'warning', effect: effect('cake'), name: '百花蜜' },
  rainbow: { tone: 'sky', effect: effect('rainbow'), name: '灵果' },
  lotus: { tone: 'sky', effect: effect('lotus'), name: '天山雪莲' },
  feast: { tone: 'mint', effect: effect('feast'), name: '灵宠盛宴' },
  banquet: { tone: 'peach', effect: effect('banquet'), name: '蟠桃盛宴' },
} as const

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
