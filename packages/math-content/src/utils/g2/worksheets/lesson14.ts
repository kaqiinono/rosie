import { group, variant, type WorksheetFigure, type WorksheetLesson, type WorksheetRandom } from './model'

function choose(n: number, k: number) {
  if (k < 0 || k > n) return 0
  let count = 1
  for (let i = 1; i <= k; i++) count = count * (n - i + 1) / i
  return count
}

type Point = [number, number]
type Mark = { point: Point; name: string }
function grid(width: number, height: number, marks: Mark[], missing?: Point): WorksheetFigure {
  const px = (x: number) => 18 + x * 27
  const py = (y: number) => 16 + (height - y) * 27
  const paths: { d: string; fill?: string }[] = []
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x < width; x++) {
      if (x !== missing?.[0] || y !== missing?.[1]) paths.push({ d: `M${px(x)} ${py(y)}H${px(x + 1)}` })
    }
  }
  for (let x = 0; x <= width; x++) paths.push({ d: `M${px(x)} ${py(0)}V${py(height)}` })
  const labels = marks.map(({ point: [x, y], name }) => {
    paths.push({ d: `M${px(x) - 6} ${py(y) - 6}h12v12h-12Z`, fill: 'white' })
    return { x: px(x), y: py(y) + 4, text: name }
  })
  return { kind: 'svg', viewBox: `0 0 ${px(width) + 18} ${py(0) + 16}`, paths, labels }
}

function routesBetween([x, y]: Point, [a, b]: Point) {
  return a < x || b < y ? 0 : choose(a - x + b - y, a - x)
}

type RouteRule = 'direct' | 'via' | 'avoid' | 'either' | 'both' | 'through-both' | 'street'
function shortest(r: WorksheetRandom, rule: RouteRule) {
  const w = r.int(3, 6), h = r.int(3, 5)
  const start: Point = [0, 0], end: Point = [w, h]
  const c: Point = [r.int(1, w - 2), r.int(1, h - 1)]
  const d: Point = rule === 'either' ? [c[0] + 1, c[1] - 1] : [c[0] + 1, c[1]]
  const through = (p: Point) => routesBetween(start, p) * routesBetween(p, end)
  const marks: Mark[] = [{ point: start, name: 'A' }, { point: end, name: 'B' }]
  if (rule !== 'direct' && rule !== 'street') marks.push({ point: c, name: 'C' })
  if (rule === 'both' || rule === 'through-both' || rule === 'either') marks.push({ point: d, name: 'D' })
  const all = routesBetween(start, end)
  const ways = {
    direct: all, via: through(c), avoid: all - through(c), either: through(c) + through(d),
    'through-both': routesBetween(start, c) * routesBetween(c, d) * routesBetween(d, end),
    both: through(c) - routesBetween(start, c) * routesBetween(c, d) * routesBetween(d, end),
    street: all - routesBetween(start, c) * routesBetween(d, end),
  }[rule]
  const extra = { direct: '', via: '必须经过C。', avoid: 'C路口封闭，需要绕开。', either: '必须经过C或D。', both: '必须经过C，同时避开D。', 'through-both': 'C和D两个路口都要经过。', street: '缺线处没有道路。' }[rule]
  return { text: `沿图中街道从A到B，只能向右或向上走。${extra}有多少条不同的路线？`, answer: `${ways}条`, figure: grid(w, h, marks, rule === 'street' ? c : undefined) }
}

function network(r: WorksheetRandom, rule: 'points' | 'edges' | 'visit-all') {
  const points: Point[] = [[20, 15], [104, 15], [104, 83], [20, 83], [62, 49]]
  const names = ['A', 'C', 'B', 'D', 'E']
  const edges: Point[] = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]]
  const omitted = r.pick([[], [0], [1], [0, 2], [4], [6], [4, 6]])
  const streets = edges.filter((_, index) => !omitted.includes(index))
  function walk(at: number, visited: number, used: number): number {
    if (at === 2) return rule !== 'visit-all' || visited === 31 ? 1 : 0
    let total = 0
    streets.forEach(([a, b], index) => {
      const next = a === at ? b : b === at ? a : -1
      if (next < 0 || used & (1 << index)) return
      if (rule !== 'edges' && (visited & (1 << next))) return
      total += walk(next, visited | (1 << next), used | (1 << index))
    })
    return total
  }
  const paths: { d: string; fill?: string }[] = streets.map(([a, b]) => ({ d: `M${points[a].join(' ')}L${points[b].join(' ')}` }))
  points.forEach(([x, y]) => paths.push({ d: `M${x - 7} ${y - 7}h14v14h-14Z`, fill: 'white' }))
  const ruleText = { points: '每个路口最多经过一次。', edges: '每段路最多走一次，同一条路走反方向也算重复。允许再次经过路口。', 'visit-all': '必须把五个路口都走到，每个路口只能经过一次。' }
  return {
    text: `图中相连的路口之间都可双向通行。从A出发，到B立即结束。${ruleText[rule]}共有多少种走法？`,
    answer: `${walk(0, 1, 0)}种`,
    figure: { kind: 'svg' as const, viewBox: '0 0 124 98', paths, labels: points.map(([x, y], i) => ({ x, y: y + 4, text: names[i] })) },
  }
}

function arrowNetwork(r: WorksheetRandom) {
  // Vertices are ordered so that every arrow leads to a later vertex.
  const labels = ['A', 'B', 'C', 'F', 'D', 'E', 'G', 'H', 'I']
  const points: Point[] = [[18, 70], [58, 45], [58, 95], [104, 120], [104, 70], [104, 20], [150, 45], [150, 95], [190, 70]]
  const edges: Point[] = [[0, 1], [0, 2], [1, 2], [1, 4], [1, 5], [2, 3], [2, 4], [3, 4], [3, 7], [4, 5], [4, 6], [4, 7], [5, 6], [6, 7], [6, 8], [7, 8]]
  const start = r.int(0, 2), end = r.int(6, 8)
  const ways = Array<number>(labels.length).fill(0)
  ways[start] = 1
  const paths = edges.map(([from, to]) => {
    ways[to] += ways[from]
    const [x1, y1] = points[from], [x2, y2] = points[to]
    const dx = x2 - x1, dy = y2 - y1, length = Math.hypot(dx, dy)
    const ux = dx / length, uy = dy / length
    const x = x1 + dx * 0.62, y = y1 + dy * 0.62
    const left = [x - 6 * ux + 3 * uy, y - 6 * uy - 3 * ux]
    const right = [x - 6 * ux - 3 * uy, y - 6 * uy + 3 * ux]
    return { d: `M${x1} ${y1}L${x2} ${y2}M${left.join(' ')}L${x} ${y}L${right.join(' ')}` }
  })
  const labelPositions: Point[] = [[7, 74], [56, 35], [54, 108], [104, 133], [94, 82], [104, 12], [155, 37], [156, 107], [200, 74]]
  return {
    text: `只能沿箭头方向行走。从${labels[start]}点到${labels[end]}点，共有多少条不同的路线？`,
    answer: `${ways[end]}条`,
    figure: {
      kind: 'svg' as const, viewBox: '0 0 210 139', paths,
      labels: labelPositions.map(([x, y], i) => ({ x, y, text: labels[i] })),
    },
  }
}

function unorderedPairs(r: WorksheetRandom, rule: 'large' | 'multiple' | 'nonmultiple') {
  const n = r.int(6, 12), target = rule === 'large' ? n + r.int(0, 4) : r.int(2, 5)
  let count = 0
  for (let a = 1; a < n; a++) for (let b = a + 1; b <= n; b++) {
    const sum = a + b
    if (rule === 'large' ? sum > target : (sum % target === 0) === (rule === 'multiple')) count++
  }
  const test = rule === 'large' ? `大于${target}` : `${rule === 'multiple' ? '是' : '不是'}${target}的倍数`
  return { text: `从1到${n}中选两个不同的数，使它们的和${test}。交换两数顺序算同一种，共有几种选法？`, answer: `${count}种` }
}

function coinSums(r: WorksheetRandom, limited: boolean) {
  const maxPerType = r.int(3, 6), total = r.int(10, limited ? maxPerType * 5 : 32)
  let ways = 0
  const bound = limited ? maxPerType : total
  for (let five = 0; five <= Math.min(bound, Math.floor(total / 5)); five++) {
    for (let two = 0; two <= Math.min(bound, Math.floor((total - 5 * five) / 2)); two++) {
      if (total - five * 5 - two * 2 <= bound) ways++
    }
  }
  return { text: `有1分、2分、5分的硬币，${limited ? `每种各${bound}枚` : '每种数量充足'}。凑成${total}分钱有几种方法？只看每种硬币用了几枚。`, answer: `${ways}种` }
}

export default {
  seq: 14, title: '枚举法进阶',
  groups: [
    group('ordered', '有序分堆', [
      variant('fixed', '天数固定，每天至少一个', r => {
        const days = r.int(2, 4), n = r.int(days + 2, days + 8)
        return { text: `${n}个相同的苹果正好分${days}天吃完，每天至少吃一个。每天吃的个数依次记下，有多少种记录？`, answer: `${choose(n - 1, days - 1)}种` }
      }, ['H1']),
      variant('variable', '可提前吃完，按天数分类', r => {
        const days = r.int(3, 5), total = r.int(days + 1, days + 6)
        let ways = 0
        for (let d = 1; d <= days; d++) ways += choose(total - 1, d - 1)
        return { text: `从今天起连续分贴纸，每天至少分1张。${total}张贴纸在${days}天以内分完，分完即停。按每天分的数量区分，共有几种分法？`, answer: `${ways}种` }
      }, ['P10-5', 'L1']),
      variant('daily-minimum', '每份至少两个', r => {
        const minimum = r.int(2, 3), total = r.int(7, 13)
        let ways = 0
        for (let days = 1; days * minimum <= total; days++) ways += choose(total - days * minimum + days - 1, days - 1)
        return { text: `${total}枚星星分几天送完，每天至少送${minimum}枚，送完就停。记录每天送的枚数，有几种不同记录？`, answer: `${ways}种` }
      }, ['L2']),
      variant('digit-sum', '按数位有序分配', r => {
        const deficit = r.int(2, 7)
        return { text: `从1000到1999的四位数中，各位数字相加等于${28 - deficit}的有多少个？`, answer: `${choose(deficit + 2, 2)}个` }
      }, ['H6']),
    ]),
    group('unordered', '无序分堆', [
      variant('piles', '相同物品分成无名的堆', r => {
        const n = r.int(7, 18)
        let count = 0
        for (let a = 1; a * 3 <= n; a++) for (let b = a; b <= n - a - b; b++) count++
        return { text: `把${n}枚相同棋子分成3堆，每堆至少1枚。只交换三堆的位置算同一种。有几种分法？`, answer: `${count}种` }
      }, ['P10-4']),
      variant('one-pair', '恰好有两堆一样多', r => {
        const n = r.int(11, 21)
        let count = 0
        for (let pair = 1; pair * 2 < n; pair++) {
          for (let b = 1; b * 2 < n - pair * 2; b++) {
            const c = n - pair * 2 - b
            if (b !== pair && c !== pair) count++
          }
        }
        return { text: `把${n}本相同的本子分成4堆，每堆至少1本，恰好两堆一样多，另两堆与它们、彼此都不同。只看每堆本数，有几种分法？`, answer: `${count}种` }
      }, ['L6']),
      variant('sum-greater', '两数和超过界限', r => unorderedPairs(r, 'large'), ['L4', 'H2']),
      variant('sum-multiple', '两数和是倍数', r => unorderedPairs(r, 'multiple'), ['L5']),
      variant('sum-nonmultiple', '两数和不是倍数', r => unorderedPairs(r, 'nonmultiple'), ['H3']),
      variant('reverse', '首尾翻转算同一种', r => {
        const n = r.int(5, 12)
        const patterns = new Set<string>()
        for (let a = 1; a < n; a++) for (let b = a + 2; b <= n; b++) {
          patterns.add([a + ',' + b, (n + 1 - b) + ',' + (n + 1 - a)].sort()[0])
        }
        return { text: `把2盏红灯和${n - 2}盏绿灯排成一行，两盏红灯不能相邻。将整排灯反过来看也算同一种，共有多少种排法？`, answer: `${patterns.size}种` }
      }, ['H7']),
    ]),
    group('counts', '按数量分类', [
      variant('unlimited', '三类数量充足', r => {
        const n = r.int(3, 8)
        return { text: `梨、桃、苹果各有很多。一共挑${n}个水果，同种水果不区分，允许某种不选。有多少种搭配？`, answer: `${choose(n + 2, 2)}种` }
      }, ['L7', 'P11B-5']),
      variant('limited', '三类各有数量上限', r => {
        const red = r.int(2, 5), yellow = r.int(3, 6), blue = r.int(2, 5), n = r.int(5, red + yellow + blue - 1)
        let count = 0
        for (let a = 0; a <= red; a++) for (let b = 0; b <= yellow; b++) if (n - a - b >= 0 && n - a - b <= blue) count++
        return { text: `红球${red}个、黄球${yellow}个、蓝球${blue}个，从中拿${n}个，只看三种颜色的数量。有多少种不同结果？`, answer: `${count}种` }
      }, ['L3', 'P11B-4']),
      variant('digit-multiples', '按可能的数字和分类', r => {
        const divisor = r.int(3, 8)
        let count = 0
        for (let tens = 1; tens <= 9; tens++) for (let ones = 0; ones <= 9; ones++) {
          if ((tens + ones) % divisor === 0) count++
        }
        return { text: `十位与个位上的数字相加，和是${divisor}的倍数的两位数有多少个？`, answer: `${count}个` }
      }, ['S2']),
      variant('clock', '分类数含某个数字的时刻', r => {
        const digit = r.int(2, 5), end = r.int(25, 55)
        let count = 0
        for (let minute = 0; minute <= 60 + end; minute++) {
          if (String(minute % 60).padStart(2, '0').includes(String(digit))) count++
        }
        return { text: `电子钟从10时00分到11时${end}分，每分钟看一次，包含起止时刻。显示屏上出现数字${digit}的时刻有多少个？`, answer: `${count}个` }
      }, ['S1']),
    ]),
    group('coins', '硬币枚举', [
      variant('ways', '给定金额求凑法', r => coinSums(r, false), ['L9', 'H5', 'P11-1']),
      variant('limited-ways', '硬币有限时凑指定金额', r => coinSums(r, true), ['L9-1']),
      variant('amounts', '给定枚数限制求不同金额', r => {
        const limit = r.int(2, 6)
        const values = new Set<number>()
        for (let a = 0; a <= limit; a++) for (let b = 0; b <= limit - a; b++) {
          for (let c = 0; c <= limit - a - b; c++) if (a + b + c) values.add(a + 5 * b + 10 * c)
        }
        return { text: `1角、5角和1元硬币数量充足，至少取1枚，至多取${limit}枚。共能得到多少种不同的金额？相同金额只算一次。`, answer: `${values.size}种金额` }
      }, ['L8']),
    ]),
    group('tree', '树形图', [
      variant('fixed', '固定步数后回到起点', r => {
        const steps = r.int(3, 7)
        let home = 1, away = 0
        for (let i = 0; i < steps; i++) [home, away] = [away, home * 2 + away]
        return { text: `甲、乙、丙三人传球，每次都传给另外两人中的一人。甲先持球，传${steps}次后球又在甲手里，有几种传球顺序？`, answer: `${home}种` }
      }, ['L10', 'H8']),
      variant('early', '达到胜局数立即结束', r => {
        const n = r.int(2, 5)
        return { text: `两人下棋，每局都分出胜负。一方先胜${n}局即结束。依次记下每局的胜者，有几种完整的比赛记录？`, answer: `${2 * choose(2 * n - 1, n - 1)}种` }
      }, ['H9']),
      variant('early-streak', '前两局连胜可提前结束', r => {
        const n = r.int(3, 5)
        return { text: `甲乙比赛，每局只有一人获胜。如果头两局同一人获胜就结束；否则继续比赛，直到有人赢满${n}局为止。按每局胜者先后顺序，共有多少种比赛记录？`, answer: `${2 + 4 * choose(2 * n - 3, n - 2)}种` }
      }, ['L11']),
      variant('insert-products', '插入乘号后合并相同乘积', r => {
        const start = r.int(1, 6), digits = Array.from({ length: 4 }, (_, i) => String(i + start))
        const products = new Set<number>()
        for (let mask = 1; mask < 8; mask++) {
          let product = 1, factor = digits[0]
          for (let i = 0; i < 3; i++) {
            if (mask & (1 << i)) { product *= Number(factor); factor = '' }
            factor += digits[i + 1]
          }
          products.add(product * Number(factor))
        }
        return { text: `在${digits.join('、')}之间的三个空隙任选一个或几个插入乘号，其余相邻数字合写成一个数。各算式一共有几种不同的乘积？`, answer: `${products.size}种，分别是${[...products].sort((a, b) => a - b).join('、')}。` }
      }, ['S3']),
      variant('derangements', '每人避开自己的卡片', r => {
        const n = r.int(3, 5)
        return { text: `${n}位同学各做1张卡片，卡片上有作者名字。把这些卡片分给这${n}人，每人1张，谁都不能拿到自己的。有几种分法？`, answer: `${[0, 0, 1, 2, 9, 44][n]}种` }
      }, ['H4']),
    ]),
    group('routes', '路线计数', [
      variant('direct', '完整方格的最短路线', r => shortest(r, 'direct'), ['H11']),
      variant('missing-street', '街道缺段时逐点标数', r => shortest(r, 'street'), ['L15', 'H14', 'P11-4']),
      variant('arrow-network', '按箭头方向逐点标数', arrowNetwork, ['P11-5']),
      variant('via', '必须经过指定路口', r => shortest(r, 'via')),
      variant('avoid', '绕开一个路口', r => shortest(r, 'avoid'), ['L17', { id: 'L18', answer: '（1）6条。（2）4条。' }]),
      variant('through-both', '必须经过两个路口', r => shortest(r, 'through-both')),
      variant('via-and-avoid', '必经一处并避开另一处', r => shortest(r, 'both'), ['H12']),
      variant('either', '经过两个指定路口之一', r => shortest(r, 'either'), ['H13']),
      variant('points', '路点不重复', r => network(r, 'points'), ['H10']),
      variant('edges', '路段不重复，允许重访路点', r => network(r, 'edges'), ['L14', { id: 'L13', answer: '每点最多一次有6种，每段最多一次有14种。' }]),
      variant('diagonals', '带斜线的单向路线', r => {
        const n = r.int(2, 5), paths = [{ d: `M15 12H${15 + n * 26}M15 38H${15 + n * 26}` }]
        for (let i = 0; i <= n; i++) {
          const x = 15 + i * 26
          paths.push({ d: `M${x} 12V38` })
          if (i < n) paths.push({ d: `M${x} 12l26 26M${x} 38l26 -26` })
        }
        let top = 1, bottom = 1
        for (let i = 0; i < n; i++) {
          const center = top + bottom
          top += center
          bottom += center + top
        }
        return { text: '从左上角A到右下角B，沿线可向右、向下、斜向右上或斜向右下走。每格中心的交叉点可以转弯。共有多少种走法？', figure: { kind: 'svg', viewBox: `0 0 ${38 + n * 26} 54`, paths, labels: [{ x: 6, y: 14, text: 'A' }, { x: 25 + n * 26, y: 42, text: 'B' }] }, answer: `${bottom}种` }
      }, ['L16']),
      variant('find-destination', '由路线条数反推终点', r => {
        const width = r.int(3, 6), h = r.int(2, 4), wanted = r.int(1, width)
        const marks: Mark[] = [{ point: [0, 0], name: 'A' }]
        for (let x = 1; x <= width; x++) marks.push({ point: [x, h], name: String(x) })
        return { text: `每次沿街向右或向上走。从A到图中某个编号路口恰有${choose(wanted + h, h)}种走法。这个路口是几号？`, figure: grid(width, h, marks), answer: `${wanted}号` }
      }, ['H15']),
      variant('long-strides', '棋子一步可跨多格', r => {
        const w = r.int(2, 4), h = r.int(2, 4), ways: number[][] = []
        for (let y = 0; y <= h; y++) {
          ways.push([])
          for (let x = 0; x <= w; x++) {
            let value = x + y === 0 ? 1 : 0
            for (let i = 1; i <= x; i++) value += ways[y][x - i]
            for (let i = 1; i <= y; i++) value += ways[y - i][x]
            for (let i = 1; i <= Math.min(x, y); i++) value += ways[y - i][x - i]
            ways[y].push(value)
          }
        }
        return { text: '棋子从A走到B。每步可以向右、向上或斜向右上，走任意多个单位后停在一个格点上。停的位置不同就算不同走法。共有几种？', figure: grid(w, h, [{ point: [0, 0], name: 'A' }, { point: [w, h], name: 'B' }]), answer: `${ways[h][w]}种` }
      }, ['S4']),
      variant('every-point', '每个站点恰好经过一次', r => network(r, 'visit-all'), ['L12']),
    ]),
  ],
} satisfies WorksheetLesson
