import { group, variant, type WorksheetFigure, type WorksheetLesson, type WorksheetRandom } from './model'

type Point = [number, number]
type Segment = [Point, Point]
const sticks = [6, 2, 5, 5, 4, 5, 6, 3, 7, 6]
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']

function matchFigure(segments: Segment[]): WorksheetFigure {
  const x = segments.flatMap(([p, q]) => [p[0], q[0]])
  const y = segments.flatMap(([p, q]) => [p[1], q[1]])
  const left = Math.min(...x) - 0.3
  const top = Math.min(...y) - 0.3
  const width = Math.max(...x) - left + 0.3
  const height = Math.max(...y) - top + 0.3
  return {
    kind: 'svg', viewBox: `${left * 24} ${top * 24} ${width * 24} ${height * 24}`,
    paths: segments.map(([[a, b], [c, d]]) => {
      const length = Math.hypot(a - c, b - d)
      const dx = (b - d) / length * 0.045
      const dy = (c - a) / length * 0.045
      return {
        d: `M${(a + dx) * 24} ${(b + dy) * 24} L${(c + dx) * 24} ${(d + dy) * 24} L${(c - dx) * 24} ${(d - dy) * 24} L${(a - dx) * 24} ${(b - dy) * 24} Z`,
        fill: '#ad5b29',
      }
    }),
  }
}
function digitFigure(expression: string, shown: Record<number, string> = {}): WorksheetFigure {
  const segments: Record<string, Segment> = {
    a: [[0, 0], [1, 0]], b: [[1, 0], [1, 1]], c: [[1, 1], [1, 2]],
    d: [[0, 2], [1, 2]], e: [[0, 1], [0, 2]], f: [[0, 0], [0, 1]],
    g: [[0, 1], [1, 1]], p: [[0.5, 0.5], [0.5, 1.5]],
    h: [[0, 0.8], [1, 0.8]], i: [[0, 1.2], [1, 1.2]],
  }
  segments.j = [[0.1, 0.6], [0.9, 1.4]]
  segments.k = [[0.9, 0.6], [0.1, 1.4]]
  const symbols: Record<string, string> = { '＋': 'gp', '−': 'g', '＝': 'hi', '×': 'jk' }
  return matchFigure(Array.from(expression).flatMap((character, i) => {
    const keys = shown[i] ?? symbols[character] ?? digits[Number(character)]
    return Array.from(keys, key => {
      const [from, to] = segments[key]
      const x = i * 1.65
      return [[from[0] + x, from[1]], [to[0] + x, to[1]]] as Segment
    })
  }))
}
function grid(rows: number, columns: number, skip: (segment: Segment) => boolean = () => false) {
  const segments: Segment[] = []
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= columns; x++) {
      if (x < columns) segments.push([[x, y], [x + 1, y]])
      if (y < rows) segments.push([[x, y], [x, y + 1]])
    }
  }
  return matchFigure(segments.filter(segment => !skip(segment)))
}

function triangleGrid(sides: number) {
  const segments: Segment[] = []
  function point(x: number, y: number): Point {
    return [x - y / 2, y * Math.sqrt(3) / 2]
  }
  for (let y = 0; y <= sides; y++) {
    for (let x = 0; x <= y; x++) {
      const start = point(x, y)
      if (x < y) segments.push([start, point(x + 1, y)])
      if (y < sides) segments.push([start, point(x, y + 1)], [start, point(x + 1, y + 1)])
    }
  }
  return matchFigure(segments)
}

function moveFish(random: WorksheetRandom, quarter: boolean) {
  const edges: Segment[] = [
    [[0, 2], [1, 1]], [[1, 1], [2, 0]], [[1, 1], [2, 2]], [[0, 2], [1, 3]],
    [[1, 3], [2, 2]], [[1, 3], [2, 4]], [[2, 2], [3, 1]], [[2, 2], [3, 3]],
  ]
  function rotated([x, y]: Point, direction: number): Point {
    return direction === 1 ? [-y, x] : direction === 2 ? [-x, -y] : direction === 3 ? [y, -x] : [x, y]
  }
  const turn = random.int(0, 3)
  const next = (turn + (quarter ? random.pick([1, 3]) : 2)) % 4
  const old = edges.map(([a, b]): Segment => [rotated(a, turn), rotated(b, turn)])
  const directions = ['左', '上', '右', '下']
  const key = ([a, b]: Segment) => [a.join(','), b.join(',')].sort().join(';')
  const oldKeys = new Set(old.map(key))
  const target = edges.map(([a, b]): Segment => [rotated(a, next), rotated(b, next)])
  let aligned = target
  let common = 0
  for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) {
    const shifted = target.map(([[x1, y1], [x2, y2]]): Segment => [[x1 + dx, y1 + dy], [x2 + dx, y2 + dy]])
    const shared = shifted.filter(edge => oldKeys.has(key(edge))).length
    if (shared > common) {
      aligned = shifted
      common = shared
    }
  }
  return {
    text: `请移动 ${edges.length - common} 根火柴棒，让图中的小鱼从头朝${directions[turn]}变成头朝${directions[next]}。`,
    figure: matchFigure(old),
    answer: `保留两幅图重合的 ${common} 根，把其他火柴移到新的鱼形轮廓上。`,
    answerFigure: matchFigure(aligned),
  }
}

function equationPuzzle(from: string, answer: string, instruction: string, explain: string) {
  return { text: instruction, figure: digitFigure(from), answer: `${answer}。${explain}`, answerFigure: digitFigure(answer) }
}
function stickCount(value: number) {
  return Array.from(String(value)).reduce((count, digit) => count + sticks[+digit], 0)
}
const twoDigitNumbers = Array.from({ length: 90 }, (_, i) => i + 10)

export default {
  grade: 1,
  seq: 45,
  title: '火柴棒变身',
  groups: [
    group('shapes', '摆图形', [
      variant('turn-quarter', '移动若干根，使动物转向', r => moveFish(r, true), [
        { id: 'L1', answer: '（1）移 2 根，可让鱼头朝上或朝下。（2）移 3 根，可让鱼头朝右。参考答案图有具体移动位置。' },
      ]),
      variant('reverse-heading', '移动若干根，使动物掉头', r => moveFish(r, false), [
        { id: 'W1', answer: '把原图中三根画叉的火柴移到解答图的三个蓝线位置。' },
      ]),
      variant('upright-chair', '移动两根，把椅子正过来', r => {
        const a: Point = [0, 0.7], b: Point = [0, 1.7], c: Point = [1, 1.85]
        const d: Point = [1, 2.85], e: Point = [1.9, 2.2], f: Point = [1.9, 1.2]
        const g: Point = [1.9, 0.2], h: Point = [0.85, 1.2], i: Point = [0.85, 0.2]
        const common: Segment[] = [[a, b], [b, c], [c, d], [e, f], [f, c], [b, h], [h, i], [h, f]]
        const direction = r.pick([-1, 1])
        function figure(segments: Segment[]) {
          return matchFigure(segments.map(([[x1, y1], [x2, y2]]) => [[x1 * direction, y1], [x2 * direction, y2]]))
        }
        return {
          text: '移动两根火柴，让这把倒着放且缺了一条腿的椅子正过来。',
          figure: figure([...common, [d, e], [f, g]]),
          answer: '保留椅面，移走背朝下方的斜棒和上侧露出的竖棒。补上新椅背顶边和椅腿。',
          answerFigure: figure([...common, [a, i], [b, [0, 2.7]]]),
        }
      }, [{ id: 'L1-1', answer: '保留椅面，移动两根棒，参照题解图。' }]),
      variant('rebuild-squares', '移动火柴，改变正方形的个数', r => {
        const keepSlash = r.pick([true, false])
        return {
          text: '把图中 2×2 方格的三根火柴移到其他位置，使图中只剩三个一样大的正方形。',
          figure: grid(2, 2),
          answer: keepSlash
            ? '保留左上格和右下格。移走右上格的顶边、右边和左下格的底边，放到左下格左侧，围成第三个同样大的正方形。'
            : '保留右上格和左下格。移走左上格的顶边、左边和右下格的底边，放到右下格右侧，围成第三个同样大的正方形。',
        }
      }, ['L3', 'L3-1', 'W3', 'W5', 'S6a'].map(id => ({
        id, answer: '按参考图移动指定火柴，检查所得图形和题目要求一致。',
      }))),
      variant('rebuild-triangles', '移动火柴，重新拼三角形', r => {
        const count = r.int(3, 6)
        return {
          text: `把 ${3 * count} 根火柴棒排成 ${count} 个大小相同且互不共边的三角形。只能移动 1 根，能否让三角形的个数减少 1？画出一种摆法。`,
          answer: `任选一个三角形，把它的一边移到远离其他图形的空白处，留下 ${count - 1} 个完整三角形。`,
        }
      }, ['H1', 'S1', 'S6b'].map(id => ({ id, answer: '参考答案图显示一种满足题目要求的摆法。' }))),
      variant('preserve-square-count', '去掉部分火柴，留指定数量', r => {
        const columns = r.int(3, 6)
        return {
          text: `从一排 ${columns} 个小正方形中拿掉 2 根火柴，使图中恰好剩 ${columns - 2} 个完整正方形。`,
          figure: grid(1, columns),
          answer: '从最左和最右小方格各拿掉一根顶边，只有中间的小方格仍完整。',
          answerFigure: grid(1, columns, ([[x, y], [to, bottom]]) =>
            y === 0 && bottom === 0 && to !== x && (x === 0 || x === columns - 1)),
        }
      }, ['L2', 'W4'].map(id => ({ id, answer: '按参考图中的叉号去棒，再数剩余的完整正方形。' }))),
      variant('preserve-triangle-count', '去掉部分火柴，保留指定数量的三角形', r => {
        const points: Point[] = [[0.5, 0], [1.5, 0], [2, 0.866], [1.5, 1.732], [0.5, 1.732], [0, 0.866]]
        const center: Point = [1, 0.866]
        const perimeter = points.map((point, i): Segment => [point, points[(i + 1) % points.length]])
        const spokes = points.map((point): Segment => [center, point])
        const removeEven = r.pick([true, false])
        return {
          text: '拿掉 3 根火柴棒，让图中恰好剩 3 个三角形。',
          figure: matchFigure([...perimeter, ...spokes]),
          answer: '沿六边形外边，每隔一根去掉一根。',
          answerFigure: matchFigure([...perimeter.filter((_, i) => (i % 2 === 0) !== removeEven), ...spokes]),
        }
      }, [{ id: 'L2-1', answer: '沿六边形外缘每隔一根去掉一根，恰好剩三个小三角形。' }]),
      variant('remove-all-triangles', '至少拿几根，消除所有三角形', r => {
        const sides = r.int(2, 4)
        const needed = sides * (sides + 1) / 2
        return {
          text: '至少拿去几根火柴棒，剩下的火柴棒才不会组成任何三角形？',
          figure: triangleGrid(sides),
          answer: `${needed} 根。任意两个朝上的最小三角形没有共边，所以每个至少要拿掉一根。取走所有横棒正好达到这个下界。`,
          gradingAnswer: String(needed),
        }
      }, ['W2']),
      variant('remove-all-squares', '至少拿几根，消除所有正方形', r => {
        const columns = r.int(3, 8)
        const needed = Math.ceil(columns / 2)
        return {
          text: '至少拿去几根火柴棒，剩下的图中才没有正方形？',
          figure: grid(1, columns),
          answer: `${needed} 根。一根竖棒最多破坏相邻两个正方形，从左至右把正方形两两分组，去掉每组的共用边，有单独一格就去掉它的一根边。`,
          gradingAnswer: String(needed),
        }
      }, ['H3']),
      variant('partition', '用火柴把图形等分', r => {
        const half = r.int(2, 4)
        const side = half * 2
        return {
          text: `如图，用边长 ${side} 根火柴的外框围出一个大正方形。请在内部加入 ${side * 2} 根火柴，把它分成四个大小相同的正方形。`,
          figure: grid(side, side, ([[x, y], [a, b]]) => (x === a ? x > 0 && x < side : y === b && y > 0 && y < side)),
          answer: '在横、竖的中线各放一排火柴。',
          answerFigure: grid(side, side, ([[x, y], [a]]) =>
            x === a ? ![0, half, side].includes(x) : ![0, half, side].includes(y)),
        }
      }, [{ id: 'P2', answer: '按参考图把 12 个小格分成四块由 3 个小格组成的 L 形。' }]),
    ]),
    group('equations', '变换算式', [
      variant('add-sign', '添一根，把减号改成加号', r => {
        const a = r.int(2, 49)
        const b = r.int(1, 9)
        return equationPuzzle(`${a}−${b}＝${a + b}`, `${a}＋${b}＝${a + b}`,
          '添加 1 根火柴棒，使算式成立。', '在减号中间添一根竖棒。')
      }, [{ id: 'W6a', answer: '7＋4＋4×4＝27。' }]),
      variant('remove-sign', '去一根，把加号改成减号', r => {
        const a = r.int(11, 77)
        const b = r.int(1, 9)
        return equationPuzzle(`${a}＋${b}＝${a - b}`, `${a}−${b}＝${a - b}`,
          '去掉 1 根火柴棒，使算式成立。', '去掉加号的竖棒。')
      }, [{ id: 'L4-1a', answer: '27−3＝24。' }, { id: 'W6b', answer: '772−244−417＝111。' }]),
      variant('change-digit', '添去一根，改变数字', r => {
        const units = r.pick([1, 2, 3])
        const n = units * 10 + 5
        return equationPuzzle(`${n}−${units * 10}＝9`, `${n + 4}−${units * 10}＝9`,
          '添或去 1 根火柴棒，使算式成立。', '给第一个数末尾的 5 添上右上竖棒，使它变成 9。')
      }, [
        { id: 'L4a', answer: '19−13＝6。' },
        { id: 'L4b', answer: '91＋56＝147；81＋66＝147 也可以。' },
        { id: 'L4-1b', answer: '35−26＋1＝10。' },
      ]),
      variant('swap-signs', '移动一根，交换加减符号', r => {
        const a = r.int(16, 49)
        const b = r.int(7, 9)
        const c = r.int(1, 6)
        return equationPuzzle(`${a}−${b}＋${c}＝${a + b - c}`, `${a}＋${b}−${c}＝${a + b - c}`,
          '移动 1 根火柴棒，使算式成立。', '把原来加号的竖棒移到减号上。')
      }, [
        { id: 'P1b', answer: '17−11＋4＋4＝14。' }, { id: 'L5-1b', answer: '11＋1−11＝1。' },
        { id: 'H5b', answer: '7−7＋2＝2。' },
      ]),
      variant('digit-and-sign', '移动一根，同时改变数和符号', r => {
        const a = r.int(3, 20)
        return equationPuzzle(`${a}−8＝${a + 9}`, `${a}＋9＝${a + 9}`,
          '移动 1 根火柴棒，使算式成立。', '把 8 的左下棒移到减号上。')
      }, [
        { id: 'L5-1a', answer: '7＋9＝16。' }, { id: 'H5a', answer: '2−2＋2−2＝0。' },
        { id: 'W8a', answer: '77−7＝77−7。' }, { id: 'W8b', answer: '21−4＋1−1＝17。' },
        { id: 'W11a', answer: '43−15＝28。' },
      ]),
      variant('move-digit', '移动棒，改变同一个数或数位', r => {
        const addend = r.int(10, 53)
        return equationPuzzle(`21＋${addend}＝${31 + addend}`, `31＋${addend}＝${31 + addend}`,
          '移动 1 根火柴棒，使算式成立。', '把 2 的左下竖棒移到右下侧，使 2 变成 3。')
      }, [
        { id: 'W7a', answer: '31＋35＝66。' }, { id: 'W7b', answer: '26×4＝104。' },
        { id: 'W11b', answer: '419−413＝6。' },
        { id: 'P3', answer: '把中心 8 的中间棒移到左边 6 的右上，6 变成 8，原 8 变为 0。' },
      ]),
      variant('move-two', '移动两根恢复等式', r => {
        const a = r.int(13, 35)
        return equationPuzzle(`${a}＋8−6＝${a - 1}`, `${a}−9＋8＝${a - 1}`,
          '移动 2 根火柴棒，使算式成立。', '先交换加减号的竖棒，再把 8 的左下棒补到 6 的右上侧。')
      }, [
        { id: 'L5a', answer: '5＋12−7＝10。' }, { id: 'L5b', answer: '69−68＝1。' },
        { id: 'H6a', answer: '5＋9＋5＝19。' }, { id: 'H6b', answer: '11−9＋1＝3。' },
      ]),
      variant('compact-digits', '改变用单根火柴表示的数位', r => {
        const n = r.pick([2, 3, 4, 5])
        return {
          text: `用一根火柴表示数字 1，数字 ${n} 的形状不动。请在数字 1−11${n}＋1＝${n} 中移动 2 根火柴，使它成为正确的等式。`,
          answer: `把中间 11${n} 的一个 1 移到等号后面数字 ${n} 的左边，再交换加减号的竖棒，得到 1＋1${n}−1＝1${n}。`,
        }
      }, [
        { id: 'P1a', answer: '22−17＝7−2。' }, { id: 'L6a', answer: '41＋112−111＝42。' },
        { id: 'L6b', answer: '222＋222＋222＋111＝777。' },
        { id: 'L6-1a', answer: '1＋12−1＝12。' }, { id: 'L6-1b', answer: '111＋111＋1＋1＝224。' },
        { id: 'S2a', answer: '1−1＋11＝11。' }, { id: 'S2b', answer: '123−111＝12。' },
        { id: 'S2c', answer: '2＋2＋7＝11。' }, { id: 'S2d', answer: '117−73＝44。' },
      ]),
      variant('roman', '修正罗马数字等式', r => r.pick([
        { text: '移动算式 V＋I−III＝I＋IV 中的一根火柴。用 I＝1、V＝5 验证得到的罗马数字等式。', answer: 'VI＋I−II＝I＋IV，即 6＋1−2＝1＋4。' },
        { text: '移动算式 IV＋I＝VII 中的一根火柴。用 I＝1、V＝5 验证得到的罗马数字等式。', answer: 'VI＋I＝VII，把第一个 I 移到 V 后面。' },
      ]), [{ id: 'S3', answer: 'VI＋I−II＝I＋IV。' }]),
    ]),
    group('digits', '摆数计数与最值', [
      variant('two-digit-count', '给定根数，数两位数', r => {
        const budget = r.int(6, 12)
        const numbers = twoDigitNumbers.filter(value => stickCount(value) === budget)
        return {
          text: `按图中 0～9 的摆法，用完 ${budget} 根火柴棒能摆成多少个不同的两位数？`,
          figure: digitFigure('0123456789'),
          answer: `共有 ${numbers.length} 个：${numbers.join('、')}。`,
          gradingAnswer: String(numbers.length),
        }
      }, ['P5', 'H2', 'S4']),
      variant('sum-extremes', '两个两位数的和最大和最小', r => {
        const budget = r.int(15, 23)
        const sums = twoDigitNumbers.flatMap(a => twoDigitNumbers.filter(b =>
          stickCount(a) + stickCount(b) === budget).map(b => a + b))
        return {
          text: `按图中数字摆法，用完 ${budget} 根火柴棒摆两个两位数。这两个数的和最大是多少？最小是多少？`,
          figure: digitFigure('0123456789'),
          answer: `最大 ${Math.max(...sums)}，最小 ${Math.min(...sums)}。先按根数给两位数分类，再配对比较。`,
          gradingAnswer: `最大 ${Math.max(...sums)}，最小 ${Math.min(...sums)}`,
        }
      }, ['W12']),
      variant('max-number', '操作单个数后求最大数', r => r.pick([
        {
          text: '图中火柴棒摆出 828。只移动 2 根，得到的三位数最大是多少？',
          figure: digitFigure('828'), answer: '998。百位 8 去掉左下棒变成 9，十位 2 重新排成 9。', gradingAnswer: '998',
        },
        {
          text: '图中火柴棒摆出 88。只拿走 1 根，得到的两位数最大是多少？',
          figure: digitFigure('88'), answer: '98。去掉十位 8 的左下棒，使它变成 9。', gradingAnswer: '98',
        },
      ]), ['P4', 'H4', 'S5']),
      variant('restore-multiplication', '补棒还原乘法', r => {
        const puzzle = r.pick([
          { equation: '6×8＝48', shown: { 0: 'fgc', 2: 'fbgec', 5: 'fgc' }, answer: 48 },
          { equation: '8×6＝48', shown: { 0: 'fbgec', 2: 'fgc', 5: 'fgc' }, answer: 48 },
          { equation: '9×9＝81', shown: { 0: 'abfg', 2: 'acdg', 5: 'b' }, answer: 81 },
        ])
        return {
          text: '图中是一位数乘一位数的等式，部分火柴被拿走了。把缺少的火柴补回来，原来的乘积是多少？',
          figure: digitFigure(puzzle.equation, puzzle.shown),
          answer: `保持所有已有火柴，只补缺少的火柴，得到 ${puzzle.equation}。`,
          gradingAnswer: String(puzzle.answer),
        }
      }, ['W9']),
      variant('minimum-sticks', '用最少的火柴摆减法', () => ({
        text: '按图中数字标准摆法，以及减号用 1 根、等号用 2 根的规则，摆一个减法等式最少要多少根火柴？',
        figure: digitFigure('0123456789'),
        answer: '12 根。可以摆 2−1＝1。数字部分 5＋2＋2＝9 根，减号和等号共 3 根。',
        gradingAnswer: '12',
      }), ['W10']),
    ]),
  ],
} satisfies WorksheetLesson
