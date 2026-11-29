import { group, variant, type WorksheetLesson } from './model'

function calculation(expression: string, result: number) {
  return { text: `用简便方法计算：${expression}。`, answer: String(result) }
}

function addition(terms: number[]) {
  return calculation(terms.join(' ＋ '), terms.reduce((sum, term) => sum + term, 0))
}

function rotations(digits: number[]) {
  return digits.map((_, i) => Number([...digits.slice(i), ...digits.slice(0, i)].join('')))
}

export default {
  seq: 1,
  title: '加减法速算与巧算',
  groups: [
    group('round', '凑整', [
      variant('pair', '交换顺序直接配对', r => {
        const a = r.int(12, 48), b = r.int(53, 85)
        return addition([a, b, 100 - a, 200 - b])
      }, ['L1', 'L4', 'H1']),
      variant('pair-extra', '配对凑整后还有余项', r => {
        const a = r.int(23, 69), b = r.int(11, 78)
        return addition([a, b, 200 - a])
      }, ['L2', 'L3', 'P1']),
      variant('split', '拆开一个加数补整', r => {
        const gap = r.int(2, 8), extra = r.int(11, 39)
        return addition([100 - gap, extra + gap, 200 - extra])
      }),
      variant('compensate', '先补整再减去多加的数', r => {
        const a = r.int(2, 8) * 100, b = r.int(3, 9) * 100
        return addition([a - r.int(1, 5), b - r.int(1, 5), r.int(11, 45)])
      }, ['L9', 'L10', 'L11', 'H4', 'H6', 'H7', 'P3', 'P4']),
      variant('signed', '加减混合带符号配对', r => {
        const a = r.int(40, 90), b = r.int(11, 30), gap = r.int(2, 7) * 100
        return calculation(`${gap + a} − ${b} ＋ ${100 + b} − ${a}`, gap + 100)
      }, ['L5', 'L6', 'L7', 'H2', 'H3', 'P2']),
    ]),
    group('brackets', '添去括号', [
      variant('plus', '去掉加号后的括号', r => {
        const a = r.int(25, 75), b = r.int(80, 170)
        return calculation(`${200 + a} ＋（${b} − ${a}）`, 200 + b)
      }, ['L15', 'L16', 'H9', 'H11']),
      variant('minus', '去掉减号后的括号', r => {
        const a = r.int(48, 95), b = r.int(7, 39)
        return calculation(`${200 + a} −（${a} − ${b}）`, 200 + b)
      }, ['L13', 'L14', 'H8']),
      variant('insert', '给连减算式添括号', r => {
        const a = r.int(11, 89), start = r.int(320, 680)
        return { text: `把后两个数放进同一个括号，使计算简便，并求出结果：${start} − ${a} − ${100 - a}。`, answer: `${start} −（${a} ＋ ${100 - a}）＝ ${start - 100}` }
      }, ['S1']),
      variant('paired', '去掉并列的两个括号', r => {
        const a = r.int(40, 90), b = r.int(10, 30), base = r.int(2, 6) * 100
        return calculation(`（${base + a} ＋ ${100 - b}）−（${a} − ${b}）`, base + 100)
      }, ['L17', 'L18', 'L19', 'L20', 'H10', 'H12', 'P5']),
      variant('nested', '从内到外去掉多层括号', r => {
        const a = r.int(61, 95), b = r.int(20, 49), c = r.int(2, 17)
        return calculation(`${300 + a} −［${a} −（${b} − ${c}）］`, 300 + b - c)
      }),
    ]),
    group('columns', '按位相加', [
      variant('no-carry', '循环数相加不进位', r => {
        const digits = [1, r.int(2, 3), r.int(4, 5)]
        return addition(rotations(r.pick([digits, digits.slice().reverse()])))
      }, ['L21', 'H13']),
      variant('carry', '循环数相加有进位', r => {
        return addition(rotations([r.int(1, 2), r.int(3, 4), r.int(5, 6), r.int(7, 9)]))
      }, ['L22', 'P7']),
      variant('divide', '循环数求和再除', r => {
        const middle = r.int(2, 8)
        const terms = rotations([middle - 1, middle, middle + 1])
        const divisor = r.pick([3, middle, 111])
        return calculation(`（${terms.join(' ＋ ')}）÷ ${divisor}`, 333 * middle / divisor)
      }, ['L23', 'L24', 'H14', 'H15']),
    ]),
    group('baseline', '基准数', [
      variant('below', '各数都在基准以下', r => {
        const base = r.int(2, 8) * 100
        return addition(Array.from({ length: 6 }, () => base - r.int(1, 8)))
      }),
      variant('above', '各数都在基准以上', r => {
        const base = r.int(2, 8) * 100
        return addition(Array.from({ length: 6 }, () => base + r.int(1, 8)))
      }),
      variant('both', '合并基准上下的偏差', r => {
        const base = r.int(2, 8) * 100
        return addition([base - r.int(1, 6), base + r.int(2, 8), base, base - r.int(2, 9), base + r.int(1, 5)])
      }, ['L25', 'L26', 'H16', 'P6']),
    ]),
    group('patterns', '综合巧算', [
      variant('even-pairs', '加减交替恰好配完', r => {
        const pairs = r.int(8, 48)
        return calculation(`${2 * pairs} − ${2 * pairs - 1} ＋ ${2 * pairs - 2} − ${2 * pairs - 3} ＋ … ＋ 2 − 1`, pairs)
      }, ['P8']),
      variant('leftover', '加减交替多一项', r => {
        const pairs = r.int(7, 38)
        return calculation(`1 − 2 ＋ 3 − 4 ＋ … ＋ ${2 * pairs - 1} − ${2 * pairs} ＋ ${2 * pairs + 1}`, pairs + 1)
      }, ['S2', 'S6']),
      variant('symmetric', '对称数首尾配对', r => {
        const a = r.int(111, 199), b = r.int(212, 299), c = r.int(313, 399)
        return addition([a, b, c, 999 - c, 999 - b, 999 - a])
      }, ['L12', 'H5']),
      variant('cancel', '按数位配对抵消', r => {
        const a = r.int(1, 3) * 100, b = r.int(4, 6) * 100, c = r.int(7, 9) * 100
        const x = r.int(12, 37), y = r.int(40, 65), z = r.int(71, 92), extra = r.int(0, 7)
        return calculation(`${a + x} ＋ ${b + y} ＋ ${c + z + extra} − ${a + y} − ${b + z} − ${c + x}`, extra)
      }, ['S3']),
      variant('hundreds-digits', '分段统计百位数字', r => {
        const start = r.int(124, 174), step = r.int(5, 9), count = r.int(24, 36)
        const results = Array.from({ length: count }, (_, i) => start + (i + 1) * step)
        return { text: `写出 ${start} ＋ ${step}、${start} ＋ ${2 * step}、${start} ＋ ${3 * step}，一直到 ${start} ＋ ${count * step}。这 ${count} 个结果的百位数字加起来是多少？`, answer: String(results.reduce((sum, n) => sum + Math.floor(n / 100), 0)) }
      }, ['S5']),
      variant('cycle', '反复加减求首次为零', r => {
        const cycles = r.int(4, 30), step = r.int(2, 7), subtract = r.int(14, 39)
        return { text: `从 ${subtract + cycles * step} 开始，先减 ${subtract}，再加 ${subtract - step}，交替做下去。第几次运算后第一次得到 0？`, answer: `第 ${2 * cycles + 1} 次` }
      }, ['S4']),
    ]),
  ],
} satisfies WorksheetLesson
