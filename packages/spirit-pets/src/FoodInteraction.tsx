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
  apple: ['苹果好脆！', '咔嚓，真清甜！'], berry: ['草莓甜甜的！', '好香的草莓呀！'],
  cake: ['奶油像云朵一样软！', '今天像过生日一样！'], rainbow: ['尝到彩虹的味道啦！', '七种颜色，七种快乐！'],
  feast: ['大家一起吃最开心！', '谢谢你请我们吃大餐！'], touch: ['好痒呀！', '再摸摸我的头吧！'],
}
function SpiritParty({ guests }: { guests: MealGuest[] }) {
  return <div className="flex flex-wrap items-end justify-center gap-2">
    {guests.map(g => <div className="grid justify-items-center gap-1" key={g.id}>
      <SpiritSprite id={g.id} outfit={g.outfit} stage={g.stage} size={guests.length > 1 ? 80 : 164} />
      <strong className="max-w-32 truncate">{g.nick}</strong>
    </div>)}
  </div>
}

export function FoodInteraction({ guests, food }: { guests: MealGuest[]; food: FoodId | 'touch' }) {
  const [voice] = useState(() => Math.floor(Math.random() * 2))
  const main = guests[0]
  if (!main) return null
  const icons = food === 'rainbow' ? ['⭐','🌟','🌈'] : food === 'cake' || food === 'feast'
    ? ['🎉','✨','🎊'] : food === 'berry' ? ['💕','💗','💕'] : ['💛','❤️','💛']
  return <StickerCard tone={food === 'touch' ? 'mint' : flavors[food].tone}
    className="relative grid justify-items-center gap-3 overflow-hidden text-center">
    <SpiritParty guests={guests} />
    <div className="pointer-events-none absolute inset-x-0 top-1/3 flex justify-evenly text-3xl motion-reduce:hidden" aria-hidden>
      {icons.map((icon,i) => <span key={i} className="spirit-food-spark" style={{ animationDelay: (650 + i*130) + 'ms' }}>{icon}</span>)}
    </div>
    <div className="spirit-food-offer" aria-hidden>{food === 'touch' ? <span className="text-4xl">🖐️</span> :
      <FoodArt id={food} size={72} />}</div>
    <p role="status" className="text-lg font-bold">{treats[food][voice]}{food !== 'feast' && voices[main.id][voice]}</p>
  </StickerCard>
}
