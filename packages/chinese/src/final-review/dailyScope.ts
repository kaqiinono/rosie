import { appendix } from '../utils/g2a/summary-textbook'

// 只计看拼音写词的完整答案。一本每日练算一份，同一份内的重复出现只计一次。
export const wordSamples = [
  { name: '甲', title: '基础卷（12 月 6 日，第一大题第 1 题）', url: 'https://zy.21cnjy.com/27286730',
    words: ['已经', '四海为家', '花园', '杨树', '保护', '世界', '四季', '辛苦'] },
  { name: '乙', title: '提高卷（12 月 6 日，第一大题第 1 题）', url: 'https://zy.21cnjy.com/27286729',
    words: ['同志', '红军', '敌人', '生产', '战士', '胜利', '道路', '明亮'] },
  { name: '丙', title: '素养卷二（12 月 14 日，第二大题）', url: 'https://zy.21cnjy.com/27348029',
    words: ['海洋', '海湾', '城市', '世界', '朋友'] },
]

// 只含写字表。一上沿用专项第 108 页，一下为 2026-12-22 核对的写字表。
// 练习册也需要判定范围，不引入字档、课文、组词或审核数据。
const first = '一二三上口耳目手日火田禾六七八十九王午下个去了子大人可叶东西竹马牙用几四小鸟是天女开关先云雨虫山水力男土木心尺本刀不少中五风立正工厂门卫月儿头里见在我左右和也又才爸妈比巴长公只多办石出来半你有牛羊爪白'
const second = '丁万义为主久么乐习书井交产京什今从他们会伞住元光兔党入共兴册再写冬分到前加动包北千卡双古叫台吃合后向吓听吹告唱回国地坐夕太她好娃字学它安家寸对尖己巾师干平乡广床当往快怕思户房打找把抱支放故文斗斤方无旦早时明星春晴朵机林样欢止毛气江池沙没河泪洗清灯点父片物玉瓜生电画百的皮看眼着知空站笑笔米红细网美老肉胡自色节花苗草行衣角言认让讲语说请豆象贝走赶足跑身车边过运近还这进远造道都采问间阳雪青面页飞饱首高鱼'
const previous = new Set(first + second)

// 教材第 113–115 页含园地。练习册每天对应一课，跳过园地但计入此前园地已学写的字。
export const lessonKeys = Object.keys(appendix)
export const dailyKeys = lessonKeys.filter(k => !k.endsWith('-garden'))
export const taughtAt: ReadonlyMap<string, number> = new Map(
  lessonKeys.flatMap((key, order) => [...appendix[key][1]].map(c => [c, order] as const)),
)

/** day 从 1 开始。超出整册时按期末范围看，不推算尚未学到的课。 */
export function dailyWordScope(word: string, day: number): { outside: string; early: string } {
  const rank = lessonKeys.indexOf(dailyKeys[day - 1])
  let outside = ''
  let early = ''
  for (const c of new Set(word)) {
    if (previous.has(c)) continue
    const order = taughtAt.get(c)
    if (order === undefined) outside += c
    else if (rank >= 0 && order > rank) early += c
  }
  return { outside, early }
}
