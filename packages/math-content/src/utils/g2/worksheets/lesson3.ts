import { group, variant, type WorksheetLesson } from './model'

export default {
  seq: 3,
  title: '等量代换与归一问题',
  groups: [
    group('exchange', '连环代换', [
      variant('chain', '从大份连续换成小份', r => {
        const baskets = r.int(2, 5), boxes = r.int(2, 6), count = r.int(4, 12)
        return { text: `1 筐草莓正好能装满 ${baskets} 个大盒。1 个大盒里的草莓又能装满 ${boxes} 个小盒，每小盒 ${count} 颗。1 筐草莓有几颗？`, answer: `${baskets * boxes * count} 颗` }
      }, ['L2', 'H1']),
      variant('reverse', '按成组关系反向代换', r => {
        const small = r.int(2, 5), medium = r.int(3, 7), groups = r.int(3, 12)
        return { text: `2 个大砝码和 ${medium} 个中砝码一样重，1 个中砝码和 ${small} 个小砝码一样重。${groups * medium * small} 个小砝码和几个大砝码一样重？`, answer: `${2 * groups} 个` }
      }, ['L1', 'P1', 'L6']),
      variant('remaining-share', '等值组合中求剩下的一份', r => {
        const a = r.int(2, 5), b = r.int(2, 5), total = a + b + 1
        return { text: `一个礼盒的价钱可以买 ${total} 张卡片。一支笔和 ${a} 张卡片同价，一本便签和 ${b} 张卡片同价。礼盒的价钱恰好等于一支笔、一本便签和一块橡皮的价钱之和。一个礼盒的钱可以买几块橡皮？`, answer: `${total} 块` }
      }, ['S1']),
      variant('mixed-total', '把混合总量换成同一种份量', r => {
        const ratio = r.int(2, 4), small = r.int(3, 8), bigCount = r.int(3, 8), smallCount = r.int(3, 9)
        return { text: `每大袋装的糖是每小袋的 ${ratio} 倍。${bigCount} 大袋和 ${smallCount} 小袋共装 ${small * (bigCount * ratio + smallCount)} 块糖。每大袋、每小袋各装多少块？`, answer: `大袋 ${ratio * small} 块，小袋 ${small} 块。` }
      }, [
        { id: 'L4', answer: '甲筐 160 斤西瓜，乙筐 48 斤榴莲。' }, 'L5', 'P2',
        { id: 'H2', answer: '每篇加减法 24 道，每篇乘除法 16 道。' },
        { id: 'H3', answer: '甲筐 19680 克荔枝，乙筐 28320 克黄杏。' },
      ]),
      variant('exchange-budget', '统一价格后换购', r => {
        const ratio = r.int(2, 5), price = r.int(2, 5), big = r.int(3, 7), lots = r.int(2, 6)
        return { text: `1 本绘本的钱可以买 ${ratio} 本练习本。小林买了 ${big} 本绘本，小叶买了 ${ratio * lots} 本练习本，两人共付 ${(big + lots) * ratio * price} 元。两人各付多少元？如果各用原来的钱改买另一种本子，共能买几本？`, answer: `小林 ${big * ratio * price} 元，小叶 ${lots * ratio * price} 元。换购后共 ${big * ratio + lots} 本。` }
      }, [{ id: 'L3', answer: '纳纳 12 元，约约 24 元。改买后共 27 本。' }, 'L11']),
    ]),
    group('elimination', '账单消元', [
      variant('direct', '一项数量相同，直接相减', r => {
        const pen = r.int(2, 6), bag = r.int(7, 15), pens = r.int(2, 5), more = r.int(2, 5)
        return { text: `2 个笔袋和 ${pens} 支笔共 ${2 * bag + pens * pen} 元，2 个同样的笔袋和 ${pens + more} 支同样的笔共 ${2 * bag + (pens + more) * pen} 元。笔袋和笔每件各多少元？`, answer: `笔袋 ${bag} 元，笔 ${pen} 元。` }
      }, ['L7', 'P3', 'H4']),
      variant('scale', '先配平一项的数量再相减', r => {
        const bag = r.int(7, 18), pen = r.int(2, 6), times = r.int(2, 4), count = r.int(2, 4)
        return { text: `1 个笔袋加 ${count} 支笔卖 ${bag + count * pen} 元，${times} 个同样的笔袋加 ${times * count - 1} 支同样的笔卖 ${times * bag + (times * count - 1) * pen} 元。笔袋和笔每件各多少元？`, answer: `笔袋 ${bag} 元，笔 ${pen} 元。` }
      }, [{ id: 'L8', answer: '每个笔袋 8 元，每支圆珠笔 3 元。' }, 'L12', 'P4']),
      variant('bundle', '不求单价，合并整组价格', r => {
        const a = r.int(2, 5), b = r.int(3, 8), c = r.int(4, 10), copies = r.int(2, 4)
        return { text: `1 份甲套餐有 2 个面包和 1 杯牛奶，卖 ${2 * a + b} 元。1 份乙套餐有 1 个面包和 1 个苹果，卖 ${a + c} 元。按这两种套餐买 ${2 * copies + 1} 个面包、${copies} 杯牛奶和 1 个苹果，一共多少钱？`, answer: `${copies * (2 * a + b) + a + c} 元` }
      }, ['H7', 'H8']),
    ]),
    group('unit', '归一问题', [
      variant('one-factor', '单因素归一求产量与用时', r => {
        const rate = r.int(4, 12), first = r.int(2, 5), next = r.int(6, 12), time = r.int(3, 13)
        return { text: `一台机器 ${first} 分钟能封好 ${rate * first} 袋饼干。照这样计算，${next} 分钟能封几袋？封好 ${rate * time} 袋要几分钟？`, answer: `${next} 分钟封 ${rate * next} 袋，封 ${rate * time} 袋要 ${time} 分钟。` }
      }, [{ id: 'H5', answer: '6 小时加工 240 个，加工 440 个要 11 小时。' }, { id: 'H13', answer: '摘 50 个需 25 分钟，摘 50 分钟可得 100 个。' }]),
      variant('two-output', '双因素归一求总量', r => {
        const rate = r.int(2, 7), people = r.int(2, 6), hours = r.int(2, 5), more = r.int(2, 6), later = r.int(3, 9)
        return { text: `${people} 人 ${hours} 小时能装好 ${rate * people * hours} 盒礼物。每个人的速度相同且不变，${people + more} 人 ${later} 小时能装好多少盒？`, answer: `${rate * (people + more) * later} 盒` }
      }, ['L13', 'L14', 'S4', 'S5', 'S6', 'H14', 'P5']),
      variant('two-people', '已知时间和总量求人数', r => {
        const rate = r.int(2, 6), hours = r.int(2, 6), target = r.int(5, 14), before = r.int(2, 4)
        return { text: `${before} 人 3 小时能装订 ${3 * before * rate} 本书。每个人速度相同且不变。现在要 ${hours} 小时装订 ${target * hours * rate} 本，需要多少人？`, answer: `${target} 人` }
      }, ['P6', { id: 'L9', answer: '11 人 2 天生产 264 个，5 天生产 1200 个需要 20 人。' }, { id: 'L10', answer: '60 人 4 小时挖 480 个坑，3 小时挖 600 个坑需要 100 人。' }]),
      variant('two-time', '已知人数和总量求时间', r => {
        const rate = r.int(2, 7), people = r.int(4, 9), time = r.int(3, 10)
        return { text: `2 人 3 天采 ${6 * rate} 筐梨。每个人的速度相同且不变，${people} 人采 ${rate * people * time} 筐梨需要几天？`, answer: `${time} 天` }
      }, ['S7', { id: 'H6', answer: '60 辆车 60 趟可运 360 吨，5 辆车运 20 吨需要 40 趟。' }]),
    ]),
    group('inverse', '反比例问题', [
      variant('inverse-time', '任务不变，由人数求时间', r => {
        const before = r.int(2, 5), times = r.int(2, 4), time = r.int(3, 9)
        return { text: `${before} 人一起折完一批纸盒要 ${time * times} 小时。如果从一开始就安排 ${before * times} 人，完成同一批纸盒要几小时？每个人速度相同且不变。`, answer: `${time} 小时` }
      }, [{ id: 'H12', answer: '开 6 个门需要 12 分钟，开 9 个门需要 8 分钟。' }]),
      variant('inverse-people', '任务不变，由时间求人数', r => {
        const before = r.int(2, 7), times = r.int(2, 4), time = r.int(2, 8)
        return { text: `${before} 人搬完一批花盆要 ${times * time} 小时。要在 ${time} 小时内刚好搬完，每个人速度一样，一共需几人？`, answer: `${before * times} 人` }
      }),
    ]),
    group('combined', '综合应用', [
      variant('part-to-whole', '由部分工作量换算整项任务', r => {
        const time = r.int(4, 16), pipes = r.int(2, 5), parts = r.int(2, 4)
        return { text: `用 ${pipes} 根相同的水管注水，${time} 分钟正好灌满水池的 ${parts} 分之一。如果改用 ${pipes * parts} 根这样的水管，从空池开始灌满要多少分钟？每根水管的出水速度不变。`, answer: `${time} 分钟` }
      }, ['H11']),
      variant('relay', '中途换人，按剩余量求时间', r => {
        const rateA = r.int(4, 9), rateB = r.int(2, rateA - 1), first = r.int(2, 8), rest = r.int(3, 10)
        return { text: `一共有 ${rateA * first + rateB * rest} 颗珠子要串。小叶先独自串 ${first} 分钟，每分钟串 ${rateA} 颗。余下的由小禾独自串，每分钟 ${rateB} 颗。小禾需要几分钟？`, answer: `${rest} 分钟` }
      }, ['H9']),
      variant('resize', '中途增加人数，求剩余用时', r => {
        const people = r.int(2, 5), factor = r.int(2, 3), before = r.int(2, 6), after = r.int(2, 7)
        return { text: `${people} 人做完一批灯笼原需 ${before + after * factor} 天。他们先做了 ${before} 天，又来了 ${people * (factor - 1)} 人一起做。每个人速度相同且不变，还要做几天？`, answer: `${after} 天` }
      }),
      variant('share', '先求单价再分摊费用', r => {
        const price = r.int(2, 8), a = r.int(2, 5), b = r.int(3, 7), advance = r.int(1, b * price - 1)
        return { text: `三人买了同样的包子，小乐吃 ${a} 个，小林吃 ${b} 个，小安吃 2 个。小乐付了 ${a * price + advance} 元，小安付了 ${(b + 2) * price - advance} 元，小林没带钱。按各人吃的个数付钱，小林该还给小乐和小安各多少元？`, answer: `还小乐 ${advance} 元，小安 ${b * price - advance} 元。` }
      }, [{ id: 'S2', answer: '还给丙 6 元，还给甲 2 元。' }, 'S3']),
      variant('partial', '换算先用掉的份数', r => {
        const before = r.int(12, 25), small = r.int(2, 5), scale = r.int(2, 4)
        return { text: `彩笔正好够 ${before} 人每人分 ${2 * scale} 支蓝笔和 ${scale} 支红笔。先给 ${small * scale} 人每人分 2 支蓝笔和 1 支红笔，余下的按原标准还能分给几人？`, answer: `${before - small} 人` }
      }, ['H10']),
    ]),
  ],
} satisfies WorksheetLesson
