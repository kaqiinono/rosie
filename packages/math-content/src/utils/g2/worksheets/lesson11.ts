import { group, variant, type WorksheetFigure, type WorksheetLesson } from './model'

function grid(columns: number, rows: number): WorksheetFigure {
  const size = 27
  const right = 12 + columns * size
  const bottom = 12 + rows * size
  return {
    kind: 'svg',
    viewBox: '0 0 ' + (right + 12) + ' ' + (bottom + 12),
    paths: [
      ...Array.from({ length: rows + 1 }, (_, row) => ({ d: 'M12 ' + (12 + row * size) + 'H' + right })),
      ...Array.from({ length: columns + 1 }, (_, column) => ({ d: 'M' + (12 + column * size) + ' 12V' + bottom })),
    ],
  }
}

function rectangle(width: number, extras: string[] = [], labels?: { x: number; y: number; text: string }[]): WorksheetFigure {
  return {
    kind: 'svg',
    viewBox: '0 0 ' + (width + 34) + ' 100',
    paths: ['M16 20H' + (width + 16) + 'V80H16Z', ...extras].map(d => ({ d })),
    labels,
  }
}

function wheel(spokes: number): WorksheetFigure {
  const rays = Array.from({ length: spokes }, (_, index) => {
    const angle = 2 * Math.PI * index / spokes
    return { d: 'M58 58L' + (58 + 42 * Math.cos(angle)) + ' ' + (58 + 42 * Math.sin(angle)) }
  })
  return { kind: 'svg', viewBox: '0 0 116 116', paths: [{ d: 'M16 58a42 42 0 1 1 84 0a42 42 0 1 1 -84 0' }, ...rays] }
}

function cuboid(): WorksheetFigure {
  return {
    kind: 'svg',
    viewBox: '0 0 158 109',
    paths: [
      { d: 'M20 34H110V92H20Z M20 34L43 14H134L110 34 M134 14V69L110 92' },
      { d: 'M20 92L43 69H134 M43 69V14', dash: '4 3' },
    ],
    labels: [{ x: 10, y: 102, text: 'A' }],
  }
}

type Stick = readonly [fromX: number, fromY: number, toX: number, toY: number]

const SEGMENTS: Stick[] = [
  [1, 0, 11, 0], [12, 1, 12, 11], [12, 13, 12, 23], [1, 24, 11, 24],
  [0, 13, 0, 23], [0, 1, 0, 11], [1, 12, 11, 12],
]
const DIGITS: Record<string, number[]> = {
  '0': [0, 1, 2, 3, 4, 5], '1': [1, 2], '2': [0, 1, 6, 4, 3], '3': [0, 1, 6, 2, 3],
  '4': [5, 6, 1, 2], '5': [0, 5, 6, 2, 3], '6': [0, 5, 6, 4, 2, 3], '7': [0, 1, 2],
  '8': [0, 1, 2, 3, 4, 5, 6], '9': [0, 1, 2, 3, 5, 6],
}
const SIGNS: Record<string, Stick[]> = {
  '＋': [[1, 12, 11, 12], [6, 7, 6, 17]],
  '−': [[1, 12, 11, 12]],
  '×': [[1, 7, 11, 17], [1, 17, 11, 7]],
  '＝': [[1, 9, 11, 9], [1, 15, 11, 15]],
  '＞': [[1, 7, 11, 12], [1, 17, 11, 12]],
}

function stickNumber(expression: string): WorksheetFigure {
  const paths = [...expression].flatMap((character, i) => {
    const offset = 12 + i * 19
    const sticks = SIGNS[character] ?? DIGITS[character].map(segment => SEGMENTS[segment])
    return sticks.map(([fromX, fromY, toX, toY]) => ({
      d: 'M' + (fromX + offset) + ' ' + (fromY + 10) + 'L' + (toX + offset) + ' ' + (toY + 10),
    }))
  })
  return { kind: 'svg', viewBox: '0 0 ' + (12 + expression.length * 19) + ' 44', paths }
}

export const LESSON_11: WorksheetLesson = {
  seq: 11,
  title: '一笔画与火柴棍问题',
  groups: [
    group('trail', '奇点与一笔画', [
      variant('connected', '判断图形能否一笔画', random => {
        const spokes = random.int(2, 6)
        const odd = spokes + spokes % 2
        return {
          text: '图中从圆心到圆周画了 ' + spokes + ' 条半径。这个图形能一笔画吗？',
          answer: (odd === 2 ? '能' : '不能') + '。奇点共有 ' + odd + ' 个。',
          gradingAnswer: odd === 2 ? '能' : '不能',
          figure: wheel(spokes),
        }
      }, ['P1', 'L1', 'L1-1', 'L2', 'W1', 'W2']),
      variant('odd-count', '数奇点与判断', random => {
        const spokes = random.int(2, 7)
        const odd = spokes + spokes % 2
        return {
          text: '数一数图中有多少个奇点。它能一笔画吗？',
          answer: '奇点 ' + odd + ' 个，' + (odd === 2 ? '能' : '不能') + '一笔画。',
          gradingAnswer: '奇点 ' + odd + ' 个；' + (odd === 2 ? '能' : '不能'),
          figure: wheel(spokes),
        }
      }, ['L2-1']),
    ]),
    group('strokes', '最少笔数', [
      variant('grid', '方格路网的笔数', random => {
        const columns = random.int(2, 5)
        const rows = random.int(2, 4)
        const odd = 2 * (columns + rows - 2)
        return {
          text: '观察图中的 ' + columns + ' 列、' + rows + ' 行方格。同一线段不能重复，最少几笔画成？',
          answer: '四个角和内部各点是偶点。边框上的其他点共有 ' + odd + ' 个奇点，最少 ' + (odd / 2) + ' 笔。',
          gradingAnswer: (odd / 2) + '笔',
          figure: grid(columns, rows),
        }
      }, ['P5', 'L4', 'L5', 'W3', 'W4']),
    ]),
    group('modify', '添线与去线', [
      variant('add-edge', '添一条线', random => {
        const width = random.int(68, 122)
        const figure = rectangle(width, ['M' + (width / 2 + 16) + ' 20l-18 -14', 'M' + (width / 2 + 16) + ' 80l18 14'])
        return {
          text: '在长方形上、下两边各有一条向外伸出的短线。添一条线，使图形能一笔画。',
          answer: '连接两条外伸短线上没有接到长方形的两个端点。交叉点连四条线，是偶点。最后只剩长方形上、下两边的两个接线点为奇点。',
          figure,
        }
      }, ['P3']),
      variant('remove-edge', '去一条或几条线', random => {
        const width = random.int(68, 119)
        return {
          text: '长方形里画了两条对角线。最少去掉几条完整的线，使它成为一笔画？',
          answer: '四个角都是奇点。去掉任意一条对角线，两个端点变成偶点，另两个角仍为奇点。最少 1 条。',
          gradingAnswer: '1条',
          figure: rectangle(width, ['M16 20L' + (width + 16) + ' 80', 'M16 80L' + (width + 16) + ' 20']),
        }
      }, ['P4', 'L7', 'W7', 'S2']),
      variant('add-or-remove', '试着添线或去线', random => {
        const width = random.int(70, 110)
        return {
          text: '图形能一笔画吗？可以添加或删除一条线来改造吗？请画出一种办法。',
          answer: '原图四个角都是奇点，不能一笔画。删去任意一条对角线可留下两个奇点；在一条边的两个端点间另添一条弧线也可以。',
          figure: rectangle(width, ['M16 20L' + (width + 16) + ' 80', 'M16 80L' + (width + 16) + ' 20']),
        }
      }, ['W8', 'W9']),
    ]),
    group('route', '路线与出入口', [
      variant('entrances', '选择起点和终点', random => {
        const width = random.int(68, 122)
        const bottomRight = random.int(0, 1) === 0
        return {
          text: '只画一次每条路，起点和终点应选在哪两个字母处？',
          answer: (bottomRight ? 'A、C' : 'B、D') + '。两个端点的连线数是 3，其余两点的连线数是 2。出入口可以互换。',
          gradingAnswer: bottomRight ? 'A、C' : 'B、D',
          figure: rectangle(width, [bottomRight ? 'M16 20L' + (width + 16) + ' 80' : 'M' + (width + 16) + ' 20L16 80'], [
            { x: 8, y: 14, text: 'A' }, { x: width + 15, y: 14, text: 'B' },
            { x: width + 15, y: 95, text: 'C' }, { x: 8, y: 95, text: 'D' },
          ]),
        }
      }, ['P2', 'L3', 'W5']),
      variant('not-possible', '判断路线能否不重复', random => {
        const rows = random.int(2, 4)
        const columns = random.int(2, 4)
        return {
          text: '想要不重复地走遍图中的每一条路，能只设一个入口和一个出口吗？',
          answer: '不能。这个方格路网有 ' + (2 * (columns + rows - 2)) + ' 个奇点，多于两个。',
          gradingAnswer: '不能',
          figure: grid(columns, rows),
        }
      }, ['W6']),
      variant('race', '比较两个出发点', random => {
        const width = random.int(68, 122)
        return {
          text: '两人同时从 A 和 B 出发，都要走遍每条路，并最终到达 C。速度相同，谁能先到？',
          answer: '从 A 出发的人。A、C 是奇点，从 A 到 C 可不重复走完；B 是偶点，从 B 起步至少要补走一段。',
          gradingAnswer: 'A',
          figure: rectangle(width, ['M16 20L' + (width + 16) + ' 80'], [
            { x: 8, y: 14, text: 'A' }, { x: width + 15, y: 14, text: 'B' },
            { x: width + 15, y: 95, text: 'C' }, { x: 8, y: 95, text: 'D' },
          ]),
        }
      }, ['S1']),
      variant('visit-cells', '路线依次经过所有格子', random => {
        const rows = random.int(2, 4)
        const columns = random.int(2, 5)
        return {
          text: '从左上方第一格出发，每步只能走进有共同边的一格。请画路线经过所有格子，每格恰好经过一次。',
          answer: '从左向右走完第一行，向下进入第二行，从右向左走完；逐行交替方向，直到最后一格。',
          figure: grid(columns, rows),
        }
      }, ['L6', 'W10']),
    ]),
    group('distance', '路线长短', [
      variant('longest-grid', '不重复经过线段时的最长路程', random => {
        const length = random.int(2, 15)
        return {
          text: '下图是 3 列、2 行的方格路网，每条小边长 ' + length + ' 米。每条小边只走一次，最多能走多少米？',
          answer: '共有 17 条小边和 6 个奇点。至少去掉 2 条才能只剩两个奇点。去掉上、下边中间的两条后，仍然连通，最多走 15 条。答：' + (15 * length) + ' 米。',
          gradingAnswer: (15 * length) + '米',
          figure: grid(3, 2),
        }
      }, ['S3']),
      variant('longest-cuboid', '长方体棱上的最长路线', random => {
        const height = random.int(3, 9)
        const width = height + random.int(1, 4)
        const length = width + random.int(1, 4)
        return {
          text: '长方体长、宽、高分别为 ' + length + '、' + width + '、' + height + ' 厘米。小虫从 A 点出发，每条棱至多走一次，最多走多少厘米？',
          answer: '8 个顶点都是奇点，至少省掉 3 条棱。去掉另外三条竖棱后，上、下两周由 A 处的竖棱连通。答：' + (4 * (length + width) + height) + ' 厘米。',
          gradingAnswer: (4 * (length + width) + height) + '厘米',
          figure: cuboid(),
        }
      }, ['S5']),
      variant('shortest-return', '走遍所有边并回到出发点', random => {
        const width = 2 * random.int(3, 9)
        const height = 2 * random.int(2, 7)
        return {
          text: '花园道路是长 ' + width + ' 米、宽 ' + height + ' 米的长方形外框和两条中线。从 A 出发走遍所有路线，再回到 A，至少要走多少米？',
          answer: '原路长为周长加两条中线，等于 3 倍的长宽之和。四个奇点要配两对，必补走至少长加宽，沿两条中线补走正好做到。答：' + (4 * (width + height)) + ' 米。',
          gradingAnswer: (4 * (width + height)) + '米',
          figure: rectangle(108, ['M70 20V80 M16 50H124'], [{ x: 7, y: 15, text: 'A' }]),
        }
      }, ['S4']),
    ]),
    group('shape', '火柴棍拼摆', [
      variant('build-shape', '拼成新图形', random => {
        const target = random.pick([
          { text: '用 6 根同样长的火柴拼出 8 个正三角形，怎么摆？', answer: '先用三根摆一个朝上的正三角形，再用三根摆一个中心重合、大小相同且朝下的正三角形。六个小三角形加两个大三角形。' },
          { text: '用 7 根同样长的火柴摆出两个同样大小的正方形，怎么摆？', answer: '两个正方形共用一条边，合计 4＋4−1＝7 根。' },
          { text: '用 5 根同样长的火柴棒拼两个正三角形，怎么摆？', answer: '让两个正三角形共用一条边，拼成菱形。' },
        ])
        return target
      }, ['L8', 'L9', 'L10', 'L12', 'L13', 'W13', 'W14', 'W15', 'S6']),
      variant('equal-area', '改成面积相等的形状', random => {
        const rotated = random.int(0, 1) === 1
        return {
          text: '用 8 根火柴棒摆了边长为两根火柴的正方形。再添 2 根，怎么摆出面积一样但形状不同的图形？',
          answer: '摆成 1×4 的长方形。周长 2×（1＋4）＝10，面积 1×4＝4，与原正方形相同。',
          figure: grid(1, 1),
          answerFigure: rotated
            ? { kind: 'svg', viewBox: '0 0 48 132', paths: [{ d: 'M10 12H37V120H10Z' }] }
            : { kind: 'svg', viewBox: '0 0 132 48', paths: [{ d: 'M12 10H120V37H12Z' }] },
        }
      }, ['W12']),
      variant('add-count', '改变三角形个数', random => {
        const layout = random.int(0, 1)
        return {
          text: '图上是由 6 根火柴摆出的两个各自独立的正三角形。用原来的棒重摆，怎样可以增加三角形个数？',
          answer: '将一正一倒两个三角形叠成六芒星。六个小三角形加两个大三角形，共八个。',
          figure: { kind: 'svg', viewBox: '0 0 157 72', paths: [
            { d: 'M13 55L40 9L67 55Z' }, { d: layout ? 'M89 9L116 55L143 9Z' : 'M89 55L116 9L143 55Z' },
          ] },
        }
      }, ['W11']),
      variant('remove-count', '去掉火柴消除图形', random => {
        const side = random.int(2, 4)
        return {
          text: '把 ' + side + '×' + side + ' 的每个小方格的边都摆上火柴。只取走整个大正方形最上边的火柴，还剩多少个完整的小正方形？只数原来一格大小的正方形。',
          answer: '最上面一行的 ' + side + ' 个小正方形各失去一条边，其余格子完整。答：' + (side * (side - 1)) + ' 个。',
          gradingAnswer: side * (side - 1) + '个',
          figure: grid(side, side),
        }
      }, ['L11']),
      variant('remove-triangles', '拆棒消除三角形', random => {
        const flipped = random.int(0, 1)
        return {
          text: '图中有两个共边的三角形。最少去掉几根火柴能使三角形都消失？',
          answer: '两三角形共用的那一边去掉后，外框只剩四边形。最少 1 根。',
          gradingAnswer: '1根',
          figure: { kind: 'svg', viewBox: '0 0 109 98', paths: [
            { d: 'M12 49L54 11L96 49L54 87Z' }, { d: flipped ? 'M54 11V87' : 'M12 49H96' },
          ] },
        }
      }, ['S7']),
    ]),
    group('equation', '火柴棒算式', [
      variant('move-sign', '移动一棒改两个符号', random => {
        const a = random.int(11, 20)
        const b = random.int(3, 6)
        const c = random.int(1, 2)
        const result = a - b + c
        return {
          text: '移动 1 根火柴棒，使这个等式成立。',
          answer: '把加号的竖棒移到减号上，得到 ' + a + '−' + b + '＋' + c + '＝' + result + '。',
          figure: stickNumber(a + '＋' + b + '−' + c + '＝' + result),
        }
      }, ['L14', 'L16a', 'W16', 'W17a', 'W17b']),
      variant('add-remove', '添或去一根改正算式', random => {
        const pairs: readonly [number, number][] = [[1, 6], [2, 3], [3, 2], [6, 1]]
        const [a, b] = random.pick(pairs)
        return {
          text: '添上或去掉 1 根火柴棒，使等式成立。',
          answer: '去掉 8 的右上棒，变成 6。' + a + '×' + b + '＝6。',
          figure: stickNumber(a + '×' + b + '＝8'),
        }
      }, ['L15a', 'L15b', 'L15c']),
      variant('move-digit', '移动一棒同时改变数字和符号', random => {
        const base = random.int(1, 9)
        const repeat = random.pick([1, 2, 4, 5])
        const result = base + 11 + 2 * repeat
        return {
          text: '移动 1 根火柴棒，使数字和运算符各改变一个，得到正确的等式。',
          answer: '把 17 中 7 顶部的横棒竖放在减号上，得到 ' + base + '＋11＋' + repeat + '＋' + repeat + '＝' + result + '。',
          figure: stickNumber(base + '＋17＋' + repeat + '−' + repeat + '＝' + result),
        }
      }, ['L16b', 'L16c', 'L17a', 'L17b', 'L17c', 'W18a', 'W18b']),
      variant('inequality', '移动一棒改不等式', random => {
        const a = 10 * random.int(6, 9)
        const tens = random.int(2, 4)
        const b = 10 * tens + 9
        const right = a - b + 18
        return {
          text: '移动 1 根火柴棒，使这个不等式成立。',
          answer: '移去 9 的左上棒，使 9 变为 3，再把取出的棒补到减号上。' + a + '＋' + (10 * tens + 3) + '＞' + right + '。',
          figure: stickNumber(a + '−' + b + '＞' + right),
        }
      }, ['S8']),
      variant('two-moves', '移动两棒改等式', random => {
        const a = random.int(12, 24)
        const b = random.int(2, 4)
        const c = random.int(2, 4)
        const d = random.int(5, 7)
        const e = random.int(5, 7)
        const result = a - b - c + d + e
        return {
          text: '移动 2 根火柴棒，使这个等式成立。',
          answer: '两个加号上的竖棒各移一根到一个减号上，得到 ' + a + '−' + b + '−' + c + '＋' + d + '＋' + e + '＝' + result + '。',
          figure: stickNumber(a + '＋' + b + '＋' + c + '−' + d + '−' + e + '＝' + result),
        }
      }, ['S9']),
    ]),
  ],
}

export default LESSON_11
