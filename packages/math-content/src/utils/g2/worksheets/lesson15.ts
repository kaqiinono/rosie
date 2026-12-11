import { group, shuffled, variant, type Original, type WorksheetFigure, type WorksheetLesson, type WorksheetRandom } from './model'

type Point = [number, number]
type Path = { d: string; fill?: string; stroke?: string; dash?: string }
type Label = { x: number; y: number; text: string }
const svg = (viewBox: string, paths: Path[], labels: Label[] = []): WorksheetFigure => ({ kind: 'svg', viewBox, paths, labels })
const polygon = (points: Point[]) => 'M' + points.map(p => p.join(' ')).join('L') + 'Z'
const cell = (x: number, y: number, size: number) => `M${x} ${y}h${size}v${size}h-${size}Z`
const STAIRCASE_NET: Point[] = [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]]

function samples(r: WorksheetRandom) {
  const shapes: [string, Point[]][] = [
    ['正方形', [[-14, -14], [14, -14], [14, 14], [-14, 14]]],
    ['长方形', [[-21, -12], [21, -12], [21, 12], [-21, 12]]],
    ['菱形', [[-21, 0], [0, -12], [21, 0], [0, 12]]],
    ['平行四边形', [[-21, 13], [5, 13], [21, -13], [-5, -13]]],
    ['梯形', [[-21, 13], [21, 13], [12, -13], [-7, -13]]],
    ['三角形', [[-20, 13], [18, 13], [-4, -15]]],
  ]
  for (let i = shapes.length - 1; i > 0; i--) {
    const j = r.int(0, i)
    ;[shapes[i], shapes[j]] = [shapes[j], shapes[i]]
  }
  const target = r.pick(['三角形', '平行四边形', '菱形', '长方形', '正方形'])
  const classes: Record<string, string[]> = {
    三角形: ['三角形'], 菱形: ['菱形', '正方形'], 平行四边形: ['正方形', '长方形', '菱形', '平行四边形'],
    长方形: ['正方形', '长方形'], 正方形: ['正方形'],
  }
  const matches = shapes.flatMap(([name], i) => classes[target].includes(name) ? [i + 1] : [])
  return {
    text: `哪些编号的图形属于${target}？写出所有符合的编号。`,
    figure: svg('0 0 300 65', shapes.map(([, vertices], i) => ({ d: polygon(vertices.map(([x, y]) => [25 + i * 50 + x, 25 + y])) })), shapes.map((_, i) => ({ x: 25 + i * 50, y: 57, text: String(i + 1) }))),
    answer: matches.join('、') + '号',
  }
}

function net(r: WorksheetRandom, target: 'opposite' | 'adjacent') {
  const upper = r.int(0, 3), lower = r.int(0, 3)
  const coords = [[0, 1], [1, 1], [2, 1], [3, 1], [upper, 0], [lower, 2]]
  const letters = 'ABCDEF'.split('')
  for (let i = 5; i > 0; i--) {
    const j = r.int(0, i)
    ;[letters[i], letters[j]] = [letters[j], letters[i]]
  }
  const face = r.int(0, 5), opposite = [2, 3, 0, 1, 5, 4][face]
  const isOpposite = target === 'opposite'
  return {
    text: `把图中的展开图折成正方体。与${letters[face]}面${isOpposite ? '相对的是哪一面' : '有公共棱的是哪四个面'}？`,
    figure: svg('0 0 108 82', coords.map(([x, y]) => ({ d: cell(4 + 25 * x, 4 + 25 * y, 25) })), coords.map(([x, y], i) => ({ x: 17 + x * 25, y: 20 + y * 25, text: letters[i] }))),
    answer: isOpposite ? letters[opposite] + '面' : letters.filter((_, i) => i !== face && i !== opposite).sort().join('、') + '面',
  }
}

function netCandidate(r: WorksheetRandom, folds: boolean) {
  const upper = r.int(0, 3), other = r.int(0, 2)
  const positions = [[0, 1], [1, 1], [2, 1], [3, 1], [upper, 0], [folds ? other : (upper + other + 1) % 4, folds ? 2 : 0]]
  return {
    text: '沿图中相邻方格的边折叠，这张纸能围成正方体吗？说明你的判断。',
    figure: svg('0 0 108 82', positions.map(([x, y]) => ({ d: cell(4 + 25 * x, 4 + 25 * y, 25) }))),
    answer: folds ? '能。四格长条围成一圈，其余两格分别封住上、下两面。' : '不能。四格长条围成一圈后，同侧两格会盖住同一个面。',
  }
}

function chooseInvalidNet(r: WorksheetRandom) {
  const upper = r.int(0, 3)
  const base: Point[] = [[0, 1], [1, 1], [2, 1], [3, 1]]
  const invalid = r.pick<Point[]>([
    [...base, [upper, 0], [(upper + r.int(1, 3)) % 4, 0]],
    [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [3, 2]],
  ])
  const options = shuffled([
    [...base, [upper, 0], [r.int(0, 3), 2]] satisfies Point[],
    [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [2, 2]] satisfies Point[],
    [[0, 0], [1, 0], [1, 1], [2, 1], [3, 1], [3, 2]] satisfies Point[],
    STAIRCASE_NET,
    invalid,
  ], r)
  const figure = svg('0 0 400 72',
    options.flatMap((points, index) => points.map(([x, y]) => ({ d: cell(7 + index * 80 + x * 16, 5 + y * 16, 16) }))),
    options.map((_, index) => ({ x: 39 + index * 80, y: 67, text: String(index + 1) })),
  )
  const answer = `${options.indexOf(invalid) + 1}号`
  return {
    text: '图中五个图形都由六个方格组成，哪一个不是正方体的展开图？',
    figure,
    answer: `${answer}。沿相邻方格的边折起，图中的两个方格会盖住同一个面。`,
    gradingAnswer: answer,
  }
}

function staircaseNet(r: WorksheetRandom) {
  const numbers = shuffled(['1', '2', '3', '4', '5', '6'], r)
  const index = r.int(0, 5)
  const opposite = [3, 4, 5, 0, 1, 2][index]
  return {
    text: `把图中的六个方格折成正方体，数字都朝外。${numbers[index]}号面的对面是几号？`,
    figure: svg('0 0 108 82',
      STAIRCASE_NET.map(([x, y]) => ({ d: cell(4 + x * 25, 4 + y * 25, 25) })),
      STAIRCASE_NET.map(([x, y], i) => ({ x: 17 + x * 25, y: 21 + y * 25, text: numbers[i] })),
    ),
    answer: numbers[opposite] + '号',
  }
}

function cubeViews(r: WorksheetRandom) {
  const numbers = shuffled(['1', '2', '3', '4', '5', '6'], r)
  const views = [[0, 1, 5], [2, 4, 1], [3, 5, 4]]
  const paths = views.map((_, i) => ({
    d: `M${8 + i * 69} 24l13 -13h38v38l-13 13h-38Z M${8 + i * 69} 24h38l13 -13 M${46 + i * 69} 24v38`,
  }))
  const labels = views.flatMap(([top, front, right], i) => [
    { x: 33 + i * 69, y: 22, text: numbers[top] },
    { x: 27 + i * 69, y: 48, text: numbers[front] },
    { x: 52 + i * 69, y: 43, text: numbers[right] },
  ])
  const opposites = [numbers[4], numbers[3], numbers[2]]
  return {
    text: '同一个正方体摆成图中的三种样子。请按第一幅图的上面、正面、右面的顺序，写出各自对面的编号。',
    figure: svg('0 0 214 69', paths, labels),
    answer: `上面对${opposites[0]}号，正面对${opposites[1]}号，右面对${opposites[2]}号。每个面都与四个面相邻，剩下的一个面与它相对。`,
    gradingAnswer: opposites.join('、'),
  }
}

function cutCubeCorners(r: WorksheetRandom) {
  const count = r.int(2, 8)
  const cut = new Set(shuffled([0, 1, 2, 3, 4, 5, 6, 7], r).slice(0, count))
  // The three bits select right, back and top. Clip a quarter of each incident edge.
  const point = (v: number): Point => [8 + 54 * (v & 1) + 23 * ((v >> 1) & 1), 79 - 17 * ((v >> 1) & 1) - 54 * (v >> 2)]
  function along(v: number, w: number): Point {
    const [x, y] = point(v), [u, t] = point(w)
    return [(3 * x + u) / 4, (3 * y + t) / 4]
  }
  const paths: Path[] = [[0, 1, 5, 4], [1, 3, 7, 5], [4, 5, 7, 6]].map(face => ({
    d: polygon(face.flatMap((v, i) => cut.has(v)
      ? [along(v, face[(i + 3) % 4]), along(v, face[(i + 1) % 4])]
      : [point(v)])),
  }))
  for (const v of cut) {
    if (!(v & 2)) paths.push({ d: polygon([along(v, v ^ 1), along(v, v ^ 2), along(v, v ^ 4)]), fill: '#e2e8f0' })
  }
  return {
    text: `从正方体的${count}个顶点各切去一个小角，每个切口都是三角形，切口之间不相碰。图为切好后的样子。新的立体有几个面、几个顶点？`,
    figure: svg('0 0 94 88', paths),
    answer: `每切一个角，多1个三角形面；去掉1个旧顶点，增加3个新顶点。共有6＋${count}＝${6 + count}个面，8＋2×${count}＝${8 + 2 * count}个顶点。`,
    gradingAnswer: `面${6 + count}个；顶点${8 + 2 * count}个`,
  }
}

function rollLeft(r: WorksheetRandom) {
  const [up, down, front, back, right, left] = shuffled([1, 2, 3, 4, 5, 6], r)
  const turns = r.int(17, 98), rem = turns % 4
  const result = [up, right, down, left][rem]
  return {
    text: `如图，正方体上${up}与${down}、${front}与${back}、${right}与${left}分别相对。朝图中左方连续翻滚${turns}次，每次翻滚四分之一圈。最后朝上的是哪个数字？`,
    figure: svg('0 0 76 75', [{ d: 'M8 24L26 8H66V50L48 66H8Z M8 24H48L66 8 M48 24V66' }],
      [{ x: 37, y: 20, text: String(up) }, { x: 28, y: 49, text: String(front) }, { x: 57, y: 41, text: String(right) }]),
    answer: `每4次回到原样。翻滚0、1、2、3次时上面依次是${[up, right, down, left].join('、')}。${turns}除以4的余数是${rem}，朝上的数字是${result}。`,
    gradingAnswer: String(result),
  }
}

function diceBottomSum(r: WorksheetRandom) {
  // Relabel a single physical die in all five views, preserving both adjacency and handedness.
  const [a, b, c, d, e, f] = shuffled([1, 2, 3, 4, 5, 6], r)
  const tops = [e, b, a, c, e], fronts = [b, c, d, e, f], bottoms = [d, f, c, a, d]
  const paths: Path[] = [{ d: 'M22 24L6 8V42L22 58Z' }]
  const labels: Label[] = [{ x: 14, y: 37, text: String(a) }]
  tops.forEach((top, i) => {
    const x = 22 + i * 34
    paths.push({ d: cell(x, 24, 34) }, { d: `M${x} 24l-16 -16h34l16 16Z` })
    labels.push({ x: x + 9, y: 20, text: String(top) }, { x: x + 17, y: 45, text: String(fronts[i]) })
  })
  const sum = bottoms.reduce((s, n) => s + n, 0)
  return {
    text: '五个完全相同的骰子并排放在桌上，图中数字表示该面的点数。根据图中相邻的面判断，五个骰子底面的点数之和是多少？',
    figure: svg('0 0 199 65', paths, labels),
    answer: `${e}与${[a, b, c, f].join('、')}都相邻，故${e}对${d}。${b}与${a}、${e}、${c}相邻，又不能与已配对的${d}相对，所以${b}对${f}，余下${a}对${c}。底面之和是${bottoms.join('＋')}＝${sum}。`,
    gradingAnswer: String(sum),
  }
}

function trapezoidRejoin(r: WorksheetRandom) {
  const short = r.int(14, 27), long = r.int(36, 54), height = r.int(27, 47)
  const width = short + long, seam = long + 8
  return {
    text: '沿长方形中的虚线剪开，把两片纸拼成一个等腰梯形，纸片不能重叠。请画出外框和拼缝。',
    figure: svg(`0 0 ${width + 16} ${height + 16}`, [
      { d: `M8 8h${width}v${height}h-${width}Z` },
      { d: `M${8 + short} 8L${8 + long} ${8 + height}`, dash: '3 2' },
    ]),
    answer: '将右边一片上下翻面，移到左边一片的左侧，把两条原来的竖直边对齐。两条剪开的斜边在外侧，成为等腰梯形的两条腰。',
    answerFigure: svg(`0 0 ${2 * seam} ${height + 16}`, [
      { d: polygon([[seam - short, 8], [seam + short, 8], [seam + long, 8 + height], [seam - long, 8 + height]]) },
      { d: `M${seam} 8v${height}` },
    ]),
  }
}

function isoscelesWaists(perimeter: number) {
  const waists: number[] = []
  for (let waist = Math.floor(perimeter / 4) + 1; waist * 2 < perimeter; waist++) {
    waists.push(waist)
  }
  return waists
}

function perimeterLists(r: WorksheetRandom) {
  const half = r.int(5, 12)
  const perimeter = 2 * half
  const triangles = isoscelesWaists(perimeter).map(waist => `（${waist}、${waist}、${perimeter - 2 * waist}）`)
  const rectangles = Array.from({ length: Math.floor(half / 2) }, (_, i) => `（${half - i - 1}、${i + 1}）`)
  return {
    text: `周长为${perimeter}，各边长都是整数的等腰三角形有几种？长方形有几种？在草稿上列出每种的边长。等边三角形和正方形也算。`,
    answer: `等腰三角形${triangles.length}种，三边分别是${triangles.join('、')}。长方形${rectangles.length}种，长和宽分别是${rectangles.join('、')}。`,
    gradingAnswer: `等腰三角形${triangles.length}种；长方形${rectangles.length}种`,
  }
}

function fragments(r: WorksheetRandom) {
  const pieces: Record<string, Point[]> = {
    L: [[0, 0], [0, 1], [0, 2], [1, 2]],
    T: [[0, 0], [1, 0], [2, 0], [1, 1]],
    Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
  }
  const names = r.pick([['L', 'T', 'Z'], ['T', 'Z', 'L'], ['Z', 'L', 'T']])
  const which = r.int(0, 2), hole = pieces[names[which]], rotated = r.int(0, 3)
  let positions = hole.map(([x, y]): Point => [x, y])
  for (let i = 0; i < rotated; i++) positions = positions.map(([x, y]) => [2 - y, x])
  const paths: Path[] = [], labels: Label[] = []
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) {
    const blank = positions.some(([a, b]) => x === a && y === b)
    paths.push({ d: cell(5 + x * 14, 5 + y * 14, 14), fill: blank ? 'white' : '#aab4c0' })
  }
  names.forEach((name, i) => {
    pieces[name].forEach(([x, y]) => paths.push({ d: cell(67 + i * 56 + x * 14, 5 + y * 14, 14) }))
    labels.push({ x: 84 + i * 56, y: 62, text: 'ABC'[i] })
  })
  return { text: '左边正方形中的灰色格子已经铺好。右边哪一块能刚好盖住所有白格？可以转动纸片。', figure: svg('0 0 226 68', paths, labels), answer: `${'ABC'[which]}块` }
}

type PaintPattern = 'all' | 'five' | 'corner'
function paintGrid(length: number, width: number, height: number) {
  const longest = Math.max(length, width, height)
  const front = 58 * length / longest, rise = 58 * height / longest
  const depthX = 20 * width / longest, depthY = 16 * width / longest
  const projection = (x: number, y: number, z: number): Point => [
    10 + front * x + depthX * y,
    10 + depthY * (1 - y) + rise * (1 - z),
  ]
  const paths: Path[] = []
  const faces: [number, number, (a: number, b: number) => Point][] = [
    [length, height, (a, b) => projection(a, 0, b)],
    [width, height, (a, b) => projection(1, a, b)],
    [length, width, (a, b) => projection(a, b, 1)],
  ]
  const line = (a: Point, b: Point) => 'M' + a.join(' ') + 'L' + b.join(' ')
  for (const [across, up, side] of faces) {
    paths.push({ d: polygon([side(0, 0), side(1, 0), side(1, 1), side(0, 1)]), fill: '#f4b9b9' })
    for (let i = 1; i < across; i++) {
      paths.push({ d: line(side(i / across, 0), side(i / across, 1)), stroke: '#8a6767' })
    }
    for (let i = 1; i < up; i++) {
      paths.push({ d: line(side(0, i / up), side(1, i / up)), stroke: '#8a6767' })
    }
  }
  return svg('0 0 99 93', paths)
}

function painted(r: WorksheetRandom, faces: number, pattern: PaintPattern) {
  const n = r.int(3, 9)
  const layers = n - 2
  const counts = {
    all: [layers ** 3, 6 * layers ** 2, 12 * layers, 8],
    five: [layers ** 2 * (n - 1), 5 * layers ** 2 + 4 * layers, 8 * layers + 4, 4],
    corner: [(n - 1) ** 3, 3 * (n - 1) ** 2, 3 * (n - 1), 1],
  }[pattern]
  const dimensions = r.int(1, 3)
  const paintRule = { all: '六个面都涂红', five: '除了底面，其余五个面都涂红', corner: '只把相交于同一顶点的三个面（上面、正面、右面）涂红' }[pattern]
  return { text: `把棱长${n * dimensions}厘米的正方体${paintRule}，再切成棱长${dimensions}厘米的小正方体。${faces ? `恰有${faces}个面涂红` : '完全没有涂色'}的小正方体有多少块？`, answer: `${counts[faces]}块`, figure: paintGrid(n, n, n) }
}

function paintedCuboid(r: WorksheetRandom) {
  const length = r.int(3, 6), width = length + r.int(1, 2), height = width + r.int(1, 2)
  const a = length - 2, b = width - 2, c = height - 2
  const edges = 4 * (a + b + c), faces = 2 * (a * b + a * c + b * c), inside = a * b * c
  return {
    text: `给长、宽、高分别为${length}、${width}、${height}厘米的长方体六面涂红，再锯成棱长1厘米的小正方体。恰好有3面、2面、1面涂红，以及完全没涂红的小正方体各有多少块？`,
    figure: paintGrid(length, width, height),
    answer: `三面涂红在顶点，有8块。两面涂红在棱的中间，有4×（${a}＋${b}＋${c}）＝${edges}块。一面涂红在面的中间，有2×（${a * b}＋${a * c}＋${b * c}）＝${faces}块。未涂红在内部，有${a}×${b}×${c}＝${inside}块。`,
    gradingAnswer: `三面涂红8块；两面涂红${edges}块；一面涂红${faces}块；完全未涂红${inside}块`,
  }
}

function paintVariant(faces: number, pattern: PaintPattern, originals: Original[] = []) {
  const name = { all: '六面全染', five: '五个面染色', corner: '同一顶点的三个面染色' }[pattern]
  return variant(pattern + '-' + faces, name + '，求' + faces + '面染色块数', r => painted(r, faces, pattern), originals)
}

export default {
  seq: 15, title: '几何图形认知',
  groups: [
    group('plane', '平面图形', [
      variant('classify', '按边和角辨认图形', samples, [{ id: 'L1', answer: '三角形④⑦，正方形①，平行四边形①②③⑥，菱形①⑥。' }]),
      variant('positive', '举正例并说明性质', r => {
        const [question, reason] = r.pick([
          ['画一个既是菱形又是长方形的图形。', '画正方形。它四边等长，四个角都是直角。'],
          ['画一个既是三角形又有两条等长边的图形。', '画等腰三角形，并在两条等长边上标记。'],
          ['画一个既是四边形又只有一组对边平行的图形。', '画梯形，例如上下底长度不同、互相平行的直角梯形。'],
        ])
        return { text: question + '说明它为什么符合条件。', answer: reason }
      }),
      variant('counterexample', '画反例推翻说法', r => {
        const length = r.int(4, 9), short = r.int(1, 3)
        const [statement, example] = r.pick([
          ['只要有四个直角，就一定是正方形', `画长${length}厘米、宽${short}厘米的长方形。它有四个直角，但邻边不等。`],
          ['梯形上面的底一定比较短', `画上底${length}厘米、下底${short}厘米的梯形。`],
          ['两组对边分别平行的四边形四边一定一样长', `画长${length}厘米、宽${short}厘米的长方形。两组对边平行，邻边不等。`],
        ])
        return { text: `小明说：“${statement}。”请画一个图形推翻这种说法，并说明理由。`, answer: example }
      }, [{ id: 'S1', answer: '①× 长底可以朝上；②× 梯形可转动使两底位于左右；③× 斜腰两端可一锐一钝；④× 平行四边形有两组对边平行；⑤√ ⑥√ ⑦√ ⑧√ ⑨√；⑩× 非矩形的平行四边形可有相邻的锐角和钝角。' }]),
      variant('angles', '数公共顶点处的角', r => {
        const rays = r.int(3, 7)
        const paths = Array.from({ length: rays }, (_, i) => {
          const angle = (15 + i * 145 / (rays - 1)) * Math.PI / 180
          return { d: `M68 65L${68 + 58 * Math.cos(angle)} ${65 - 58 * Math.sin(angle)}` }
        })
        return { text: '从同一个顶点引出下图中的射线。任取两条作为角的两边，一共能找到多少个小于180°的角？', figure: svg('0 0 136 76', paths), answer: `${rays * (rays - 1) / 2}个` }
      }, ['L2']),
      variant('cut-corner', '剪掉四边形一角后数角', r => {
        const [shape, outline] = r.pick([
          ['平行四边形', 'M8 52L26 10H98L80 52Z'],
          ['长方形', 'M14 10H94V52H14Z'],
          ['梯形', 'M8 52L26 10H78L98 52Z'],
        ])
        return {
          text: `如图，用一条直线剪掉${shape}的一个角，可能剩几个角？写出所有可能的角数。`,
          figure: svg('0 0 108 62', [{ d: outline }]),
          answer: '沿对角线剪可剩3个角。从一个顶点剪到对边内部可剩4个角。剪线两端都落在相邻边内部可剩5个角。',
          gradingAnswer: '3、4、5个',
        }
      }, [{ id: 'H1', answer: '可能剩3个、4个或5个角。' }]),
      variant('polygon-series', '按边数补画图形', r => {
        const first = r.int(3, 6), paths: Path[] = []
        for (let k = 0; k < 3; k++) {
          const n = first + k
          paths.push({ d: polygon(Array.from({ length: n }, (_, i) => [22 + k * 46 + 16 * Math.sin(i * 2 * Math.PI / n), 22 - 16 * Math.cos(i * 2 * Math.PI / n)])) })
        }
        return { text: '图形的边数每次增加同样多。请接着画一个图形，并写出它有几条边。', figure: svg('0 0 192 46', paths, [{ x: 160, y: 26, text: '？' }]), answer: `画一个${first + 3}边形，有${first + 3}条边。` }
      }, ['L1-1']),
    ]),
    group('compose', '图形剪拼', [
      variant('fit', '选择能填补缺口的碎片', fragments),
      variant('rearrange', '用两块三角形拼成目标', r => {
        const a = r.int(2, 4), b = r.int(5, 8)
        const width = b * 6, height = a * 6
        const isRectangle = r.int(0, 1) === 1
        const target = isRectangle ? '长方形' : '等腰三角形'
        return { text: `图中两块相同纸片的直角边分别长${a}厘米和${b}厘米。请用完两块纸片拼成一个${target}，画出外框和拼缝。`,
          figure: svg('0 0 145 45', [8, 83].map(x => ({ d: `M${x} 35h${width}l-${width} -${height}Z` }))),
          answer: isRectangle ? `把两条斜边重合，两直角顶点分居斜边两侧，得到${a}厘米×${b}厘米长方形，拼缝是对角线。` : `以一条${a}厘米直角边为拼缝镜像拼合，可得底长${2 * b}厘米、高${a}厘米的等腰三角形。以另一条直角边为拼缝也可以。` }
      }, [{ id: 'L4', answer: '等腰三角形2种，分别沿两种直角边镜像拼合。平行四边形3种，分别以三条边为拼缝半转拼合。' }]),
      variant('draw-cut', '在原图上画切线', r => {
        const n = r.int(2, 6), vertical = r.int(0, 1) === 1
        const w = vertical ? 2 * n : n, h = vertical ? n : 2 * n
        const paths: Path[] = [{ d: `M5 5h${w * 8}v${h * 8}h-${w * 8}Z` }]
        for (let i = 1; i < w; i++) paths.push({ d: `M${5 + i * 8} 5v${h * 8}`, stroke: '#bec4cb' })
        for (let i = 1; i < h; i++) paths.push({ d: `M5 ${5 + i * 8}h${w * 8}`, stroke: '#bec4cb' })
        return { text: '每小格边长1厘米。在图上画一条直切线，把纸片剪成两个完全相同的正方形。每个正方形的边长是几厘米？', figure: svg(`0 0 ${w * 8 + 10} ${h * 8 + 10}`, paths), answer: `连接两条长边的中点，画一条${vertical ? '竖' : '横'}线。小正方形边长${n}厘米。` }
      }),
      variant('cut-and-rejoin', '沿虚线剪开再重新拼合', r => {
        const n = r.int(2, 8)
        return { text: `图中等腰直角三角形的两条直角边各长${2 * n}厘米。虚线从底边的中点连到斜边的中点。沿虚线剪开，再移动小三角形，拼成一个长方形。画出拼法并标出长和宽。`,
          figure: svg('0 0 90 85', [{ d: 'M8 8V72H72Z' }, { d: 'M40 40V72', dash: '3 2' }]),
          answer: `将右边的小三角形绕虚线上端转半圈，补到梯形右上方。长方形的长为${2 * n}厘米，宽为${n}厘米。` }
      }, [{ id: 'L3', answer: '①②③④，可以拼成等腰直角三角形、长方形、斜平行四边形和等腰梯形。' }]),
      variant('rectangle-to-trapezoid', '长方形剪拼成等腰梯形', trapezoidRejoin, ['H2']),
      variant('fold-cut-perimeter', '对折剪开后求周长增量', r => {
        const side = r.int(2, 10) * 2
        const fold = r.pick(['M8 38H68', 'M38 8V68'])
        return {
          text: `把边长${side}厘米的正方形沿图中的虚线对折，再剪成两个长方形。两个长方形的周长之和比原来多几厘米？`,
          figure: svg('0 0 76 76', [{ d: cell(8, 8, 60) }, { d: fold, dash: '3 2' }]),
          answer: `剪开后多出两条长${side}厘米的剪边，所以增加了2×${side}＝${2 * side}厘米。`,
          gradingAnswer: `${2 * side}厘米`,
        }
      }, ['H3']),
    ]),
    group('triangle', '三角形边长', [
      variant('valid', '验证三边能围成', r => {
        const a = r.int(2, 8), b = r.int(a + 1, a + 6), c = r.int(b, a + b - 1)
        return { text: `三根小棒分别长${a}、${b}、${c}厘米。首尾相接能围成三角形吗？为什么？`, answer: `能。两条较短边的和${a + b}厘米大于最长边${c}厘米。` }
      }),
      variant('invalid', '识别两边和等于或小于第三边', r => {
        const a = r.int(2, 8), b = r.int(a, a + 5), c = a + b + r.int(0, 4)
        return { text: `三根小棒长${b}、${c}、${a}厘米。它们能围成三角形吗？写出理由。`, answer: `不能。两短边之和为${a + b}厘米，${c === a + b ? '等于' : '小于'}第三边。` }
      }),
      variant('swap', '腰底互换，两种都成立', r => {
        const a = r.int(3, 8), b = r.int(a + 1, 2 * a - 1)
        return { text: `等腰三角形有两条边长分别为${a}和${b}厘米。它的周长可能是多少？写出全部可能。`, answer: `${2 * a + b}厘米或${a + 2 * b}厘米` }
      }, [
        { id: 'L5', answer: '第一组13厘米或14厘米，第二组只有25厘米。' },
        { id: 'H5', answer: '第一组10或11，第二组只有20，因为4＋4＝8时不能围成三角形。' },
      ]),
      variant('reject-short-waist', '腰底互换，排除一种', r => {
        const a = r.int(2, 7), b = 2 * a + r.int(0, 4)
        return { text: `等腰三角形有两条边分别长${b}厘米和${a}厘米。试一试哪条边可以作腰，并求周长。`, answer: `只有${b}厘米可作腰，周长${2 * b + a}厘米。两条${a}厘米长的腰之和不大于${b}厘米。`, gradingAnswer: `腰长${b}厘米；周长${2 * b + a}厘米` }
      }, ['P12-2']),
      variant('integer-side', '枚举整数第三边', r => {
        const a = r.int(2, 7), b = r.int(a + 1, a + 6)
        return { text: `三角形的两条边长为${a}和${b}厘米，第三边是整厘米数。最短和最长各是多少厘米？共有几种可能？`, answer: `最短${b - a + 1}厘米，最长${a + b - 1}厘米，${2 * a - 1}种。` }
      }, ['L7']),
      variant('perimeter', '按周长枚举整数腰', r => {
        const perimeter = r.int(12, 30)
        return { text: `等腰三角形周长${perimeter}厘米，三边都是整厘米数（包括等边三角形）。写出所有可能的腰长。`, answer: isoscelesWaists(perimeter).join('、') + '厘米' }
      }, ['L6']),
      variant('perimeter-lists', '按周长列举等腰三角形和长方形', perimeterLists, [
        { id: 'H4', answer: '等腰三角形2种，三边为（4、4、4）、（2、5、5）。长方形3种，长宽为（5、1）、（4、2）、（3、3）。' },
      ]),
      variant('third-side-limits', '求整数第三边的最短和最长值', r => {
        const a = r.int(2, 9), b = r.int(a + 1, a + 8)
        return {
          text: `三角形的两条边分别长${a}厘米、${b}厘米，第三边的长度是整厘米数。第三边最短、最长分别是多少厘米？`,
          answer: `第三边要大于两边之差${b - a}厘米、小于两边之和${a + b}厘米。最短${b - a + 1}厘米，最长${a + b - 1}厘米。`,
          gradingAnswer: `最短${b - a + 1}厘米；最长${a + b - 1}厘米`,
        }
      }, ['P12-1']),
    ]),
    group('solid', '立体图形', [
      variant('prism', '数棱柱的面、棱与顶点', r => {
        const sides = r.int(3, 7)
        return { text: `一个棱柱有两个相同的${sides}边形底面，中间用长方形连接。这个棱柱有几个面、几条棱、几个顶点？`, answer: `${sides + 2}个面，${3 * sides}条棱，${2 * sides}个顶点` }
      }),
      variant('pyramid', '数棱锥的面、棱与顶点', r => {
        const sides = r.int(3, 8)
        return { text: `一个棱锥的底是${sides}边形，从底面每个顶点都连一条棱到同一个塔尖。它有几个顶点、几条棱、几个面？`, answer: `${sides + 1}个顶点，${2 * sides}条棱，${sides + 1}个面` }
      }, [{ id: 'L8', answer: '金字塔有5个顶点、8条棱、5个面。正八面体有6个顶点、12条棱、8个面。' }]),
      variant('paper-model', '从展开纸片数立体的面、棱与顶点', r => {
        const n = r.int(3, 7)
        const vertices: Point[] = Array.from({ length: n }, (_, i) => [58 + 21 * Math.sin(i * 2 * Math.PI / n), 58 - 21 * Math.cos(i * 2 * Math.PI / n)])
        const paths: Path[] = [{ d: polygon(vertices), dash: '3 2' }]
        vertices.forEach(([x, y], i) => {
          const [u, v] = vertices[(i + 1) % n]
          const tip: Point = [58 + 2.3 * ((x + u) / 2 - 58), 58 + 2.3 * ((y + v) / 2 - 58)]
          paths.push({ d: `M${x} ${y}L${tip.join(' ')}L${u} ${v}` })
        })
        return { text: '沿虚线把四周的三角形向上折，使它们的尖端碰到同一点，再贴合相邻的边。折成的立体有几个面、几条棱和几个顶点？', figure: svg('0 0 116 116', paths), answer: `${n + 1}个面，${2 * n}条棱，${n + 1}个顶点。` }
      }, ['L9']),
      variant('combined', '两棱锥底面对接', r => {
        const sides = r.int(3, 8)
        return { text: `两个底面完全相同的${sides}棱锥底对底粘好，上下各一个尖顶，中间的${sides}条底边仍是外棱。新模型的外表有几个面、几条棱、几个顶点？`, answer: `${2 * sides}个面，${3 * sides}条棱，${sides + 2}个顶点` }
      }),
      variant('cap-prism', '棱柱与棱锥贴合后数顶点、棱与面', r => {
        const sides = r.int(3, 7)
        const result = `顶点${2 * sides + 1}个；棱${4 * sides}条；面${2 * sides + 1}个`
        return {
          text: `一个棱柱和一个棱锥的底面是完全相同的${sides}边形。把棱锥的底面对齐粘在棱柱的一个底面上，接缝仍是一圈外棱。新多面体有几个顶点、几条棱、几个面？`,
          answer: `在棱柱上多了1个尖顶和${sides}条斜棱。粘合处藏起棱柱的1个底面，外面多出${sides}个三角形面。结果是${result}。`,
          gradingAnswer: result,
        }
      }, ['H6']),
      variant('cut-cube-corners', '截去正方体顶点后数面和顶点', cutCubeCorners, ['P12-3']),
    ]),
    group('cube', '正方体展开与转动', [
      variant('valid-net', '辨认能折成的展开图', r => netCandidate(r, true)),
      variant('invalid-net', '识别重叠的伪展开图', r => netCandidate(r, false), [{ id: 'L11', answer: '第10幅和第12幅。' }]),
      variant('choose-invalid-net', '从五个图形中找出伪展开图', chooseInvalidNet, [
        { id: 'H9', answer: '3号。最上方和最右方的方格折起来会重叠。' },
      ]),
      variant('opposite', '从展开图找对面', r => net(r, 'opposite'), [{ id: 'S2', answer: 'A面（编号1）' }]),
      variant('staircase-opposite', '从阶梯形展开图找对面', staircaseNet, [{ id: 'H8', answer: '3号面。' }]),
      variant('adjacent', '从展开图找四个邻面', r => net(r, 'adjacent')),
      variant('opposite-colors', '根据相邻颜色找对面', r => {
        const colors = ['红', '黄', '蓝', '绿', '白', '黑'], face = r.int(0, 5), opposite = (face + r.int(1, 5)) % 6
        return { text: `一个正方体六个面分别涂红、黄、蓝、绿、白、黑。观察到${colors[face]}面分别与${colors.filter((_, i) => i !== face && i !== opposite).join('、')}面共棱。与${colors[face]}面相对的面是什么颜色？`, answer: colors[opposite] + '色' }
      }, [{ id: 'L12', answer: '红对绿（6），黄对蓝（3），黑对白（4）。' }]),
      variant('opposite-views', '从三种摆法找三对相对面', cubeViews, [
        { id: 'H7', answer: 'A对E，B对D，C对F。依次填5、4、6。' },
      ]),
      variant('rolling', '改变方向连续滚动', r => {
        const east = r.int(1, 5), north = r.int(1, 4), west = r.int(1, 4)
        let [up, down, e, w, n, s] = 'ABCDEF'.split('')
        for (let i = 0; i < east; i++) [up, down, e, w] = [w, e, up, down]
        for (let i = 0; i < north; i++) [up, down, n, s] = [s, n, up, down]
        for (let i = 0; i < west; i++) [up, down, e, w] = [e, w, down, up]
        return { text: `方块最初上A、下B、东C、西D、北E、南F。贴着桌面向东滚${east}格，再向北滚${north}格，最后向西滚${west}格。每格滚动四分之一圈，最终哪个面朝上？`, answer: up + '面' }
      }, [{ id: 'L10', answer: 'F面（编号6）' }]),
      variant('roll-left-cycle', '用周期求连续向左翻滚后的顶面', rollLeft, ['P12-4']),
      variant('dice-bottom-sum', '由一排相同骰子的可见面求底面和', diceBottomSum, ['P12-5']),
    ]),
    group('paint', '立体染色', [
      paintVariant(0, 'all'), paintVariant(1, 'all'), paintVariant(2, 'all'),
      paintVariant(3, 'all', [{ id: 'L13', answer: '三面8块，两面24块，一面24块，零面8块。' }]),
      variant('all-cuboid', '长方体六面全染，求四类块数', paintedCuboid, [
        { id: 'H10', answer: '三面涂红8块，两面涂红36块，一面涂红52块，未涂红24块。' },
      ]),
      ...[0, 1, 2, 3].map(faces => paintVariant(faces, 'five')),
      ...[0, 1, 2, 3].map(faces => paintVariant(faces, 'corner')),
      variant('terraces', '台阶模型的外露面', r => {
        const layers = r.int(3, 6), sizes = Array.from({ length: layers }, (_, i) => 2 * (layers - i) - 1)
        const target = r.int(2, 3)
        let count = 0
        const paths: Path[] = []
        sizes.forEach((side, i) => {
          const offset = i * 8 + 6, y = 8 * (layers - i)
          for (let j = 0; j < side; j++) paths.push({ d: cell(offset + j * 8, y, 8) })
          for (let x = 0; x < side; x++) for (let y = 0; y < side; y++) {
            const borderX = Number(x === 0) + Number(x === side - 1)
            const borderY = Number(y === 0) + Number(y === side - 1)
            const top = Number(borderX + borderY > 0), bottom = Number(i === 0)
            if (borderX + borderY + top + bottom === target) count++
          }
        })
        return { text: `用单位小方块摆台阶模型。每层都厚一块，从底层到顶层依次摆${sizes.map(side => side + '×' + side).join('、')}的正方形，上层居中。图是正面看到的台阶轮廓。将所有外露面（包括底面）涂红后拆开，恰有${target}面红的有几块？`, figure: svg(`0 0 ${sizes[0] * 8 + 12} ${layers * 8 + 16}`, paths), answer: `${count}块` }
      }, ['L14']),
      variant('reverse', '由两面染色反推棱长', r => {
        const n = r.int(4, 10), k = n - 2
        return { text: `正方体除顶面外五面都涂红，切成棱长1厘米的小正方体。恰有两面涂红的有${8 * k + 4}块。原来的棱长是多少厘米？恰好一面涂红的有多少块？`, answer: `棱长${n}厘米，恰有一面涂红的有${5 * k * k + 4 * k}块。` }
      }, ['S3']),
      variant('adjacent-faces', '长方体相邻两面染色求最大值', r => {
        const a = r.int(2, 5), b = a + r.int(1, 3), c = b + r.int(1, 3)
        const choices = [a * (b + c - 2), b * (a + c - 2), c * (a + b - 2)]
        return { text: `一个${a}×${b}×${c}厘米的长方体，只选相邻的两个面染红。再切成棱长1厘米的小块，恰好一面红的小块最多有多少块？`, answer: `${Math.max(...choices)}块` }
      }, ['S4']),
      variant('corners-and-edges', '六面全染，分别求三面和两面染色块数', r => {
        const n = r.int(3, 8), unit = r.int(1, 3)
        return {
          text: `把棱长${unit * n}厘米的正方体六面都染红，再切成棱长${unit}厘米的小正方体。恰有三面染红、恰有两面染红的小正方体各有多少块？`,
          figure: paintGrid(n, n, n),
          answer: `三面染红的在8个顶点，共8块。两面染红的在12条棱上，每条棱去掉两端还有${n - 2}块，共12×${n - 2}＝${12 * (n - 2)}块。`,
          gradingAnswer: `三面染红8块；两面染红${12 * (n - 2)}块`,
        }
      }, ['P12-6']),
    ]),
  ],
} satisfies WorksheetLesson
