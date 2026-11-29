import { group, variant, type WorksheetLesson } from './model'

// With identical baskets, choose sizes from smallest to largest so moving a pile counts only once.
function ways(total: number, baskets: number, min: number, max: number, named: boolean, distinct = false): number {
  if (baskets === 1) return Number(total >= min && total <= max)
  let count = 0
  for (let size = min; size <= Math.min(total, max); size++) {
    const nextMin = named ? min : size + Number(distinct)
    count += ways(total - size, baskets - 1, nextMin, max, named, distinct)
  }
  return count
}

function choose(n: number, k: number) {
  let ways = 1
  for (let i = 1; i <= k; i++) ways = ways * (n + 1 - i) / i
  return ways
}

function count(text: string, n: number) {
  return { text, answer: n + '种' }
}

// Each occurrence is one physical card. A set removes duplicates made by exchanging identical cards.
function cardNumbers(cards: number[], length = cards.length): number[] {
  const numbers = new Set<number>()
  function visit(value: number, remaining: number[], placed: number) {
    if (placed === length) {
      numbers.add(value)
      return
    }
    remaining.forEach((digit, index) => {
      if (placed === 0 && digit === 0) return
      visit(value * 10 + digit, remaining.filter((_, i) => i !== index), placed + 1)
    })
  }
  visit(0, cards, 0)
  return [...numbers].sort((a, b) => a - b)
}

function cardQuestion(cards: number[]) {
  const numbers = cardNumbers(cards)
  return { text: `数字卡有 ${cards.join('、')}。每张恰好用一次，首位不能是 0。能排成多少个不同的 ${cards.length} 位数？`, answer: numbers.length + '个' }
}

export default {
  seq: 6, title: '简单枚举',
  groups: [
    group('selection', '选择与搭配', [
      variant('pick-two', '选两个，不计顺序', r => {
        const n = r.int(4, 10)
        return count(`兴趣小组有 ${n} 位同学，推选两位一起记录天气。两人分工相同，有多少种选法？`, choose(n, 2))
      }, ['H1']),
      variant('mix-match', '两类各选一种', r => {
        const tops = r.int(2, 6), hats = r.int(2, 5)
        return count(`衣柜里有 ${tops} 件不同的上衣和 ${hats} 顶不同的帽子。各选一件搭配，有多少种穿法？`, tops * hats)
      }),
      variant('grid-neighbors', '只选共边的两格', r => {
        const rows = r.int(2, 4), cols = r.int(3, 7)
        return count(`棋盘有 ${rows} 行 ${cols} 列，要选两格拼成一张长方形卡片。这两格必须共用一条边，有多少种选法？`, rows * (cols - 1) + cols * (rows - 1))
      }, ['L2']),
      variant('sum-complement', '从没选中的两个数倒着数', r => {
        const n = r.int(6, 10), omitted = r.int(n - 2, n + 2)
        const target = n * (n + 1) / 2 - omitted
        let pairs = 0
        for (let a = 1; a <= n; a++) if (omitted - a > a && omitted - a <= n) pairs++
        return count(`数卡从 1 编到 ${n}，每个数只有一张。选出 ${n - 2} 张，使它们的和是 ${target}，共有多少种选法？`, pairs)
      }, ['L10', 'H7']),
      variant('teams', '分成两支没有队名的队伍', r => {
        const size = r.int(2, 4)
        return count(`${2 * size} 位同学平均分成两队，每队 ${size} 人。只要两队的成员相同就算同一种分法，有多少种？`, choose(2 * size, size) / 2)
      }, ['L1']),
    ]),
    group('position', '排列与位置', [
      variant('ordered-pair', '分配两个不同职位', r => {
        const n = r.int(3, 9)
        return count(`${n} 位同学中选一人举牌、一人敲鼓。每人只能做一件事，有多少种安排？`, n * (n - 1))
      }),
      variant('fixed-order', '两列各保持原顺序', r => {
        const a = r.int(2, 4), b = r.int(2, 4)
        return count(`左边有 ${a} 本不同的书，右边有 ${b} 本不同的书，分别叠成两摞。每次取任意一摞的最上一本，直到取完。书的取出顺序有多少种？`, choose(a + b, a))
      }, ['L4']),
      variant('together', '两人必须相邻', r => {
        const n = r.int(3, 6)
        const arrangements = Array.from({ length: n - 1 }, (_, i) => i + 1).reduce((acc, value) => acc * value)
        return count(`${n} 位同学排成一行，小羽和小乐必须挨着站。共有多少种站法？`, 2 * arrangements)
      }),
      variant('apart', '两人不能相邻', r => {
        const n = r.int(4, 8)
        return count(`长椅上有编号 1 至 ${n} 的座位。小羽和小乐各选一个座位，两人不能挨着坐，有多少种坐法？`, (n - 1) * (n - 2))
      }),
      variant('circle', '圆桌固定一人，其余两人不相邻', r => {
        const n = r.int(4, 6)
        const factorial = (x: number) => Array.from({ length: x }, (_, i) => i + 1).reduce((acc, v) => acc * v, 1)
        return count(`${n} 位同学围圆桌坐。小禾固定坐靠门的座位，小七和小九不能坐在相邻的座位。各人座位都确定才算一种坐法，共有多少种？`, factorial(n - 1) - (n - 2) * 2 * factorial(n - 3))
      }, ['L3']),
    ]),
    group('piles', '相同物品无序分堆', [
      ...[2, 3, 4].map((piles, i) => variant('positive-' + piles, `每堆至少一个，分 ${piles} 堆`, r => {
        const total = r.int(piles + 3, piles + 11)
        return count(`把 ${total} 枚一样的贝壳分成 ${piles} 堆，每堆至少一枚。只比较各堆的数量，调换两堆位置算同一种。共几种分法？`, ways(total, piles, 1, total, false))
      }, [['L5'], ['L6', 'P6'], ['L7', 'P7']][i])),
      variant('lower', '每堆有下限', r => {
        const min = r.int(2, 7), total = 3 * min + r.int(3, 8)
        return count(`${total} 颗一样的弹珠分成 3 堆，每堆至少 ${min} 颗。交换整堆的位置只算一种，能怎样分？写出分法总数。`, ways(total, 3, min, total, false))
      }, ['L8', 'H9']),
      variant('upper', '每堆有上限', r => {
        const max = r.int(4, 8), total = 2 * max + r.int(1, 3)
        return count(`${total} 个相同的苹果放进 3 个一样的篮子，每篮至少 1 个、至多 ${max} 个。只看每篮的个数，有多少种放法？`, ways(total, 3, 1, max, false))
      }, ['L9']),
      variant('different', '各堆数量都不同', r => {
        const total = r.int(9, 20)
        return count(`把 ${total} 颗相同的珠子分成 3 堆，每堆非空，而且三堆数量两两不同。调换整堆的位置只算一种，共几种？`, ways(total, 3, 1, total, false, true))
      }, ['S7']),
    ]),
    group('numbers', '用数字组数', [
      variant('different-cards', '数字互不相同且没有零', r => {
        const cards = [r.int(1, 2), r.int(3, 4), r.int(5, 6), r.int(7, 9)]
        return cardQuestion(cards.slice(0, r.int(3, 4)))
      }, ['L11', 'L17']),
      variant('duplicate-cards', '相同卡片交换去重', r => {
        const a = r.int(1, 4), b = r.int(6, 9)
        return cardQuestion(r.pick([[a, a, b], [a, a, b, b], [a, b, b, b]]))
      }, ['L12', 'L18', 'L19', 'L20', 'P4', 'S3', 'S4']),
      variant('zero-first', '有零，排除零开头', r => {
        const cards = [0, r.int(1, 3), r.int(4, 6), r.int(7, 9)]
        return cardQuestion(cards.slice(0, r.int(3, 4)))
      }, ['L14', 'L22', 'P3']),
      variant('zero-repeats', '含零并且有重复的卡', r => {
        const a = r.int(1, 4), b = r.int(5, 9)
        return cardQuestion(r.pick([[0, 0, a, b], [0, a, a, b], [0, b, b]]))
      }, ['L15', 'L16', 'L23', 'L24', 'L28', 'L29', 'L30', 'P8']),
      variant('reuse', '允许每位重复使用数字', r => {
        const a = r.int(1, 4), b = r.int(5, 9), digits = r.int(2, 4)
        return { text: `只用 0、${a}、${b} 填一个 ${digits} 位数。数字可以重复使用，首位不能为零。共能写出多少个不同的数？`, answer: 2 * 3 ** (digits - 1) + '个' }
      }),
      variant('even', '限定个位，组成偶数', r => {
        const start = r.int(1, 6), cards = [start, start + 1, start + 2, start + 3]
        return { text: `从 ${cards.join('、')} 四张卡片中取三张排成三位偶数，每张最多用一次。能得到多少个不同的数？`, answer: cardNumbers(cards, 3).filter(n => n % 2 === 0).length + '个' }
      }, ['H10']),
      ...[false, true].map(zero => variant(zero ? 'digit-sum-zero' : 'digit-sum-positive', zero ? '给定数字和，允许含零' : '给定数字和，每一位都非零', r => {
        const sum = r.int(4, 12), length = r.int(2, 4)
        const min = zero ? 0 : 1
        let result = 0
        for (let first = 1; first <= 9; first++) result += ways(sum - first, length - 1, min, 9, true)
        return { text: `一共有多少个 ${length} 位数，各位数字之和为 ${sum}，${zero ? '首位以外可以写 0' : '每一位都不能写 0'}？`, answer: result + '个' }
      }, zero ? ['L31', 'L32', 'L33', 'P5', 'P9', 'P11', 'P13'] : ['L25', 'L26', 'L27'])),
    ]),
    group('allocation', '分给不同的人', [
      variant('positive', '人人有份', r => {
        const total = r.int(6, 15), persons = r.int(2, 4)
        return count(`把 ${total} 枚相同的纪念章全部分给 ${persons} 位同学，每人至少 1 枚。交换两人领到的不同数量要另算一种。共有几种？`, ways(total, persons, 1, total, true))
      }, ['L34', 'H12', 'P10', 'P12']),
      variant('can-be-empty', '允许有人分到零个', r => {
        const total = r.int(3, 12)
        return count(`把 ${total} 个相同的发夹全部分给小苗、小美和小雨，可以有人分不到。有多少种分法？`, ways(total, 3, 0, total, true))
      }),
      variant('minimum', '每人至少分到指定数量', r => {
        const min = r.int(2, 5), total = min * 3 + r.int(2, 8)
        return count(`把 ${total} 块相同的饼干分给小春、小夏和小秋，每人至少分 ${min} 块，分完为止。共有几种方法？`, ways(total, 3, min, total, true))
      }, ['H13', 'H14']),
      variant('bounds', '同时规定个人上下限', r => {
        const min = r.int(1, 4), max = min + r.int(2, 4), total = min * 3 + r.int(3, 6)
        return count(`${total} 张相同的贴纸全部分给安安、乐乐、笑笑。每人至少 ${min} 张，最多 ${max} 张，有多少种分法？`, ways(total, 3, min, max, true))
      }, ['H16', 'H17']),
    ]),
    group('extreme', '枚举方案与最值', [
      variant('rectangle-count', '数一数固定周长的所有形状', r => {
        const half = r.int(7, 17)
        return count(`用长 ${2 * half} 厘米的绳子围长方形，长、宽都是整厘米，可以围成正方形。旋转后相同的只算一种。共有多少种形状？`, Math.floor(half / 2))
      }, ['S1']),
      variant('rectangle-best', '找面积最大的形状', r => {
        const half = r.int(7, 19), a = Math.floor(half / 2), b = half - a
        return { text: `长方形周长 ${2 * half} 厘米，长、宽都是整厘米（可以相等）。面积最大时，长、宽各多少？最大面积是多少？`, answer: `长 ${b} 厘米，宽 ${a} 厘米，最大面积 ${a * b} 平方厘米` }
      }),
      variant('smallest-number', '比较所有合法组数求最小值', r => {
        const cards = [0, r.int(1, 4), r.int(5, 9)]
        return { text: `用 ${cards.join('、')} 三张卡各一次摆成三位数。符合条件的最小三位数是多少？`, answer: String(cardNumbers(cards)[0]) }
      }),
    ]),
  ],
} satisfies WorksheetLesson
