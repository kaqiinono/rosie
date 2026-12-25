import type { PetId } from './growth'
import type { Outfit } from './Outfit'

// 试装沿用演示页传递装扮的四个位置。仅供预览，不是钱包商品。
export const decorationGroups = [
  { slot: 'neck', title: '脚下', items: [
    ['cloud', '祥云'], ['meadow', '花丛'], ['lotus', '荷叶'], ['snowbank', '雪地'],
  ] },
  { slot: 'effect', title: '环绕', items: [
    ['starlight', '星光'], ['fireflies', '流萤'], ['snow', '飘雪'], ['sakura', '樱花'],
  ] },
  { slot: 'back', title: '背景', items: [
    ['moon', '弯月'], ['rainbow', '彩虹'], ['bamboo', '竹林'], ['peach', '桃花枝'],
  ] },
  { slot: 'head', title: '伙伴', items: [
    ['butterfly', '蝴蝶'], ['bee', '小蜜蜂'], ['sprout', '小精灵'], ['puff', '小云朵'],
  ] },
] as const

type Group = typeof decorationGroups[number]
type Choice = Group['items'][number][0]
type Selection = { [G in Group as G['slot']]?: G['items'][number][0] }

const picks: Record<PetId, Selection> = {
  baize: { neck: 'cloud', effect: 'starlight', head: 'butterfly' },
  qinglong: { neck: 'cloud', back: 'bamboo', head: 'puff' },
  xuanwu: { neck: 'lotus', effect: 'fireflies', back: 'bamboo' },
  unicorn: { neck: 'cloud', back: 'rainbow', effect: 'starlight' },
  suanni: { neck: 'meadow', effect: 'fireflies', head: 'bee' },
  jiuweihu: { neck: 'snowbank', effect: 'sakura', back: 'peach' },
  pixiu: { neck: 'cloud', back: 'moon', head: 'sprout' },
}

export function decorationCode(choice: Choice) {
  return 'preview:' + choice
}

export function suggestedOutfit(id: PetId): Outfit {
  const outfit: Outfit = {}
  for (const { slot } of decorationGroups) {
    const choice = picks[id][slot]
    if (choice) outfit[slot] = decorationCode(choice)
  }
  return outfit
}

export function isDecorated(outfit?: Outfit) {
  return !!outfit && Object.values(outfit).some(value => value?.startsWith('preview:'))
}

export function decorationSelection(outfit: Outfit) {
  function selected<T extends Choice>(slot: keyof Outfit, items: readonly (readonly [T, string])[]) {
    return items.find(([key]) => decorationCode(key) === outfit[slot])?.[0]
  }
  const [ground, orbit, background, friend] = decorationGroups
  return {
    ground: selected(ground.slot, ground.items),
    orbit: selected(orbit.slot, orbit.items),
    background: selected(background.slot, background.items),
    friend: selected(friend.slot, friend.items),
  }
}
