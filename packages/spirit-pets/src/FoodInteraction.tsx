'use client'

import { useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { FoodArt, flavors, type FoodId } from './FoodArt'
import { SpiritSprite } from './SpiritSprite'
import type { Outfit } from './Outfit'
import type { PetId, Stage } from './growth'
import './food.css'

export type MealGuest = { id: PetId; stage: Stage; outfit?: Outfit; nick: string }
const voices: Record<PetId, string[]> = {
  baize: ['今天又学到了什么？快告诉我吧！', '我想把这份甜甜的心意记在书里。'],
  suanni: ['我的小火苗都跳起来啦！', '吃饱啦，来比比谁算得快！'],
  qinglong: ['送你一朵小云彩！', '我想用一句诗来谢谢你。'],
  xuanwu: ['慢慢嚼，慢慢想，难题也能解开。', '我伸出小脑袋，和你碰个拳！'],
  unicorn: ['Yummy! Thank you, Rosie!', 'You made my day!'],
  jiuweihu: ['九条尾巴都开心地摇起来啦！', '下一轮专注，我陪着你！'],
  pixiu: ['我要把这份快乐放进藏宝箱！', '一起去找下一颗知识宝石吧！'],
}
const treats = {
  apple: ['苹果好脆！', '咔嚓，真清甜！'], berry: ['仙桃甜甜的！', '好香的桃子呀！'],
  cake: ['闻到花蜜的香味啦！', '好甜的百花蜜！'], rainbow: ['尝到彩虹的味道啦！', '七种颜色，七种快乐！'],
  strawberry: ['草莓酸酸甜甜的！', '好香的小草莓呀！'],
  cream_cake: ['奶油像小云朵一样软！', '嘴角沾上奶油啦！'],
  lotus: ['雪莲真清香！', '像雪花一样轻！'],
  banquet: ['蟠桃宴开席啦！', '大家一起吃仙桃！'],
  feast: ['大家一起吃最开心！', '谢谢你请我们吃大餐！'],
}
function SpiritParty({ guests, reduce }: { guests: MealGuest[]; reduce?: boolean }) {
  return <div className="flex flex-wrap items-end justify-center gap-2">
    {guests.map(g => <div className="grid justify-items-center gap-1" key={g.id}>
      <SpiritSprite paused={reduce} id={g.id} outfit={g.outfit} stage={g.stage} size={guests.length > 1 ? 80 : 164} />
      <strong className="max-w-32 truncate">{g.nick}</strong>
    </div>)}
  </div>
}

export function FoodInteraction({ guests, food, reduce }: { guests: MealGuest[]; food: FoodId; reduce?: boolean }) {
  const [voice] = useState(() => Math.floor(Math.random() * 2))
  const main = guests[0]
  if (!main) return null
  const icons = food === 'rainbow' ? ['⭐','🌟','🌈'] : ['cake','cream_cake','feast'].includes(food)
    ? ['🎉','✨','🎊'] : ['berry','strawberry'].includes(food) ? ['💕','💗','💕'] : ['💛','❤️','💛']
  return <StickerCard tone={flavors[food].tone}
    className="relative grid justify-items-center gap-3 overflow-hidden text-center">
    <SpiritParty guests={guests} reduce={reduce} />
    {!reduce && <div className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-evenly text-3xl motion-reduce:hidden" aria-hidden>
      {icons.map((icon,i) => <span key={i} className="spirit-food-spark" style={{ animationDelay: (650 + i*130) + 'ms' }}>{icon}</span>)}
    </div>}
    <div className={reduce ? undefined : 'spirit-food-offer'} aria-hidden><FoodArt id={food} size={72} /></div>
    <p role="status" className="text-lg font-bold">{treats[food][voice]}{food !== 'feast' && food !== 'banquet' && voices[main.id][voice]}</p>
  </StickerCard>
}
