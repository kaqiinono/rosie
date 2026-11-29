import { group, variant, type WorksheetLesson } from './model'

export default {
  seq: 2,
  title: '基本应用题',
  groups: [
    group('unit', '归一问题', [
      variant('per-box', '从总量求每份', r => {
        const boxes = r.int(3, 8), perBox = r.int(5, 14), loose = r.int(11, 29)
        return { text: `一共有 ${boxes * perBox + loose} 个橘子。拿走 ${loose} 个以后，把剩下的平均装进 ${boxes} 个盒子。每盒几个？`, answer: `${perBox} 个` }
      }, ['L1', 'H1']),
      variant('total', '先求每份再求总量', r => {
        const price = r.int(3, 12), before = r.int(3, 8), more = r.int(2, 6)
        return { text: `买 ${before} 本同样的画册要 ${before * price} 元。按同样的单价多买 ${more} 本，一共要多少元？`, answer: `${(before + more) * price} 元` }
      }, ['P1']),
      variant('count', '按每份量求份数', r => {
        const big = r.int(4, 8), bigCount = r.int(3, 7), small = r.int(2, 3), smallCount = r.int(4, 11)
        return { text: `有 ${big * bigCount + small * smallCount} 块点心，先装满 ${bigCount} 个大盒，每大盒装 ${big} 块。余下的每小盒装 ${small} 块，需要几个小盒？`, answer: `${smallCount} 个` }
      }, ['H4', 'P3']),
      variant('speed-change', '更换每份量求天数', r => {
        const rate = r.int(2, 7), factor = r.int(3, 8)
        return { text: `小乐每天读 ${rate} 页，正好 ${(rate + 1) * factor} 天读完一本书。如果每天多读 1 页，几天读完？比原计划提前几天？`, answer: `${rate * factor} 天读完，提前 ${factor} 天。` }
      }, ['L3', 'H3']),
      variant('net', '每天补充又用去', r => {
        const add = r.int(1, 4), net = r.int(2, 6), days = r.int(4, 15)
        return { text: `盒里原有 ${net * days} 支粉笔。每天早上放入 ${add} 支，白天用去 ${net + add} 支。第几天用完后盒子刚好空了？`, answer: `第 ${days} 天` }
      }, ['L4', 'H6']),
    ]),
    group('exchange', '等量代换与倒推', [
      variant('equal-packs', '用同样多的一组代换', r => {
        const packs = r.int(3, 9), red = r.int(2, 6), blue = r.int(2, 7)
        return { text: `每袋彩珠都有 ${red} 颗红珠和 ${blue} 颗蓝珠。所有袋子共装了 ${packs * (red + blue)} 颗珠子，共有多少颗红珠？`, answer: `${red * packs} 颗` }
      }),
      variant('box-left', '由剩余相当于几箱倒推', r => {
        const count = r.int(3, 8), taken = r.int(2, 5), original = count * taken
        return { text: `有 ${count} 盒积木，每盒一样多。每盒拿出 ${taken} 块，剩下的积木合起来正好和原来的 ${count - 1} 盒一样多。每盒原有多少块积木？`, answer: `${original} 块` }
      }, ['H2']),
      variant('equal-stock', '三种物品等量分发后求剩余', r => {
        const left = r.int(8, 26)
        return { text: `红、黄、蓝贴纸原来各有同样多。每人分 1 张红、2 张黄、3 张蓝，都够分。黄贴纸还剩 ${left} 张，红和蓝贴纸一共还剩多少张？`, answer: `${2 * left} 张` }
      }, ['S2']),
    ]),
    group('classify', '分组统计', [
      variant('pure', '从混合组数求纯色组数', r => {
        const pure = r.int(3, 10), mixed = r.int(4, 15)
        return { text: `每束花只有红、黄两种颜色中的一种或两种。共有 ${2 * pure + mixed} 束，其中 ${mixed} 束两种颜色都有。纯红花束和纯黄花束一样多，纯红花有几束？`, answer: `${pure} 束` }
      }),
      variant('mixed', '按每组颜色组成统计总数', r => {
        const pure = r.int(3, 12), one = r.int(3, 12), two = r.int(4, 13)
        return { text: `红黄珠每 3 颗装一袋，共 ${2 * pure + one + two} 袋。有 ${one} 袋恰有 1 颗红珠，${two} 袋恰有 2 颗红珠，纯红和纯黄的袋数相同。一共有多少颗红珠？`, answer: `${3 * pure + one + 2 * two} 颗` }
      }, ['L5', 'H11']),
      variant('overlap', '从合并的类别中分出各组', r => {
        const pure = r.int(3, 10), one = r.int(4, 12), two = r.int(5, 13)
        return { text: `每束有 3 朵花，只有红、黄两色。一共 ${2 * pure + one + two} 束，恰有 1 朵红花的有 ${one} 束，至少有 2 朵黄花的有 ${pure + one} 束。全红与全黄的束数相等，共有多少朵红花？`, answer: `${3 * pure + one + 2 * two} 朵` }
      }, ['L6', 'H12', 'P4']),
    ]),
    group('position', '位置与顺序', [
      variant('left-right', '根据左右关系求距离', r => {
        const first = r.int(4, 10), second = r.int(2, first - 1), last = r.int(second + 1, second + 6)
        return { text: `四人站在同一直线上。小雨在小文右边 ${first} 米，小青在小雨左边 ${second} 米，小松在小青右边 ${last} 米。最左边的人和最右边的人相距多少米？`, answer: `${first - second + last} 米` }
      }, ['L7']),
      variant('running-count', '用两处累计数求中间一堆', r => {
        const blue = r.int(7, 19), red = r.int(5, 16), green = r.int(4, 17)
        return { text: `红、黄、蓝、绿四堆积木排成一行。红堆左边一共有 ${blue} 块，黄堆左边一共有 ${blue + red + green} 块，绿堆左边一共有 ${blue + red} 块。红堆有几块积木？`, answer: `${red} 块` }
      }, ['H10']),
    ]),
    group('life', '生活综合应用', [
      variant('promotion', '买几送一求最少花费', r => {
        const pay = r.int(2, 4), price = r.int(3, 9), groups = r.int(2, 6), extra = r.int(0, pay - 1)
        return { text: `果汁每瓶 ${price} 元，每付 ${pay} 瓶的钱就送 1 瓶。班会需要 ${groups * (pay + 1) + extra} 瓶，最少花多少元？`, answer: `${(groups * pay + extra) * price} 元` }
      }, ['L2']),
      variant('tier', '按分段价格倒推用时', r => {
        const first = r.int(2, 6), high = r.int(5, 9), low = r.int(1, 4), extra = r.int(3, 14)
        return { text: `通话按整分钟计费。前 ${first} 分钟每分钟 ${high} 角，超过的部分每分钟 ${low} 角。小云一共花了 ${first * high + extra * low} 角，通话几分钟？`, answer: `${first + extra} 分钟` }
      }, ['S1']),
      variant('team', '合并两人的工作速度', r => {
        const a = r.int(3, 8), b = r.int(2, 6), days = r.int(3, 9)
        return { text: `小林每小时折 ${a} 只纸鹤，小叶每小时折 ${b} 只。他们一起折，多少小时能折好 ${(a + b) * days} 只？`, answer: `${days} 小时` }
      }, ['L10', 'H9']),
      variant('match', '两类物品一一搭配', r => {
        const hats = r.int(2, 6), scarves = r.int(3, 8)
        return { text: `小晴有 ${hats} 顶不同的帽子和 ${scarves} 条不同的围巾。任选一顶帽子和一条围巾，有多少种搭配？`, answer: `${hats * scarves} 种` }
      }),
      variant('pairs', '每两人配对一次', r => {
        const people = r.int(4, 13)
        return { text: `${people} 名同学结成二人小组练习，每两人恰好合作一次。一共有多少种二人小组？`, answer: `${people * (people - 1) / 2} 种` }
      }),
      variant('election', '保证单独当选', r => {
        const other = r.int(9, 22), lead = r.int(1, 3), left = r.int(5, 12)
        const need = Math.floor((left - lead) / 2) + 1
        return { text: `每人投一票，得票最多且没有并列的人当选。小乐已有 ${other + lead} 票，小安 ${other} 票，小云 ${other - 3} 票，只剩 ${left} 票未计。小乐至少还要得几票才能保证当选？`, answer: `${need} 票` }
      }, ['S3']),
      variant('hat-logic', '从观察结果推断帽子颜色数量', r => {
        const threshold = r.int(2, 6), children = threshold + r.int(3, 7)
        return { text: `${children} 人各戴一顶红帽或蓝帽。每人都看得到其他人的帽子，看到至少 ${threshold} 顶红帽就举手。有人举手，也有人没举手，共有几顶红帽？`, answer: `${threshold} 顶` }
      }, ['L9']),
      variant('card-logic', '根据点数范围排除不可能', r => {
        const low = r.int(1, 7), high = low + r.int(7, 16)
        return { text: `卡片上分别写着 ${low} 到 ${high}，每个整数只有一张。三张不同的卡片排成一行，前两张之和是 ${2 * high - 1}，后两张之和是 ${high - 1 + low}。第三张写着几？`, answer: String(low) }
      }, ['L8']),
    ]),
  ],
} satisfies WorksheetLesson
