export const foodCodes = ['apple','berry','cake','rainbow','feast'] as const
export type FoodId = typeof foodCodes[number]
export type Food = { sku: FoodId; title: string; price: number; active: boolean; version: number }
export const flavors = {
  apple: { tone: 'peach', effect: '送上一颗小爱心', name: '苹果' },
  berry: { tone: 'peach', effect: '粉色爱心飘起来', name: '草莓' },
  cake: { tone: 'warning', effect: '一起撒彩带庆祝', name: '蛋糕' },
  rainbow: { tone: 'sky', effect: '点亮彩色星星', name: '彩虹果' },
  feast: { tone: 'mint', effect: '邀请所有已领养伙伴聚餐', name: '大餐' },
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
      {id === 'berry' && <>
        <path d="M56 98 C34 92 5 51 27 33 Q56 17 85 33 C107 51 78 92 56 98Z" fill="#ff5472" />
        <path d="M54 26 Q46 8 58 9 L62 24 83 17 74 31 90 41 64 40 56 51 47 40 23 42 37 30 29 17Z" fill="#76d078" />
        {[[35,53],[47,61],[65,60],[78,51],[56,76],[70,71],[41,72]].map(([x,y]) =>
          <path key={x} d={'M' + x + ' ' + y + ' v3'} stroke="#fff4bd" strokeWidth="4" />)}
      </>}
      {id === 'cake' && <>
        <path d="M15 52 92 42 93 85 25 95Z" fill="#ffcc70" />
        <path d="M19 68 93 59 93 70 22 79Z" fill="#ff818e" />
        <path d="M15 52 67 23 Q88 22 96 42 L96 54 Q88 64 80 52 Q70 43 62 57 Q53 72 46 58 Q40 51 33 62 Q21 72 15 52Z" fill="#fff9dd" />
        <circle cx="61" cy="29" r="13" fill="#fa5265" />
        <path d="M61 22 Q61 10 73 8" fill="none" />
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
      {id !== 'rainbow' && id !== 'berry' && id !== 'feast' && <>
        <path d="M42 70 v3 M69 66 v3 M51 76 q6 6 11 -1" fill="none" />
      </>}
    </g>
  </svg>
}
