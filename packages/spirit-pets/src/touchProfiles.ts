import type { PetId } from './growth'

export const touchProfiles = {
  baize: {
    tone: 'warning', signs: ['star', 'cloud'],
    touch: ['嗯，像躺在云朵里。', '再蹭蹭你的手心！', '好舒服，书签都要滑掉啦。'],
    hug: '让我在你怀里读一会儿吧。', joy: '送你一整片星空！',
  },
  qinglong: {
    tone: 'mint', signs: ['cloud', 'petal'],
    touch: ['龙角旁边也要摸摸！', '好痒呀，云朵都散开啦！', '你的手像春风一样轻。'],
    hug: '我用小云朵把你抱住。', joy: '看！我们把花儿都叫醒啦！',
  },
  xuanwu: {
    tone: 'sky', signs: ['bubble', 'ripple'],
    touch: ['慢一点，嗯……就是这样。', '龟壳上也有痒痒肉！', '咕噜咕噜，好舒服！'],
    hug: '靠着我的小龟壳歇一会儿。', joy: '噗噜！开心得冒泡啦！',
  },
  unicorn: {
    tone: 'violet', signs: ['rainbow', 'star'],
    touch: ['That tickles!', '再帮我理理鬃毛吧！', 'You make me smile!'],
    hug: 'A cozy hug for you!', joy: 'I love you, Rosie!',
  },
  suanni: {
    tone: 'peach', signs: ['flame', 'star'],
    touch: ['嘿嘿，暖洋洋的！', '我的鬃毛软不软？', '呼噜呼噜，再来一下！'],
    hug: '靠近点，我给你暖暖手。', joy: '小火苗也跟着跳舞啦！',
  },
  jiuweihu: {
    tone: 'peach', signs: ['petal', 'heart'],
    touch: ['猜猜哪条尾巴最怕痒？', '耳朵后面也摸一摸嘛！', '把最软的尾巴给你当枕头。'],
    hug: '九条尾巴，刚好抱住你。', joy: '九条尾巴一起摇起来啦！',
  },
  pixiu: {
    tone: 'warning', signs: ['gem', 'star'],
    touch: ['摸摸我，听见叮当声了吗？', '嘿嘿，宝石都藏不住啦！', '你的手心比金币还暖。'],
    hug: '我要把这个拥抱好好收藏。', joy: '你就是我最珍贵的宝贝！',
  },
} as const satisfies Record<PetId, {
  tone: string; signs: readonly [string, string]; touch: readonly string[]; hug: string; joy: string
}>

export type TouchSign = (typeof touchProfiles)[PetId]['signs'][number]

export function pickLine(lines: readonly string[], previous: string) {
  const choices = lines.filter(line => line !== previous)
  return choices[Math.floor(Math.random() * choices.length)] ?? lines[0]
}
