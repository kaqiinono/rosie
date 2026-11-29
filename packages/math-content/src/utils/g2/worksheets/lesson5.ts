import { group, variant, type WorksheetLesson } from './model'

function blanks(rule: string, numbers: number[], missing: number[]) {
  const shown = numbers.map((n, i) => missing.includes(i) ? '（　）' : n)
  return { text: rule + '按顺序填空。' + shown.join('，'), answer: missing.map(i => numbers[i]).join('，') }
}

function grid(rows: (string | number)[][]) {
  return { kind: 'text' as const, lines: rows.map(row => row.map(cell => String(cell).padStart(3)).join('  ')) }
}

function triangle(rows: (number | '?')[][]) {
  const longest = Math.max(...rows.map(row => row.length))
  const lines = rows.map(row => '  '.repeat(longest - row.length) + row.map(n => String(n).padStart(2)).join('  '))
  return { kind: 'text' as const, lines }
}

const shapes = ['△', '○', '□'] as const

export default {
  seq: 5, title: '找规律',
  groups: [
    group('fixed', '固定差与倍数', [
      variant('add-next', '每次加同一个数，续写两项', r => {
        const start = r.int(2, 24), step = r.int(2, 9)
        return blanks('相邻两数的差相同。', Array.from({ length: 6 }, (_, i) => start + step * i), [4, 5])
      }, [{ id: 'H1', answer: '26，30' }, { id: 'L1', answer: '23，27' }]),
      variant('subtract-middle', '每次减同一个数，补中间项', r => {
        const start = r.int(68, 98), step = r.int(3, 10)
        return blanks('每次减去同一个数。', Array.from({ length: 6 }, (_, i) => start - step * i), [2, 3])
      }),
      variant('back-first', '用后面的数逆推起点', r => {
        const first = r.int(2, 30), step = r.int(3, 9)
        return blanks('每次加同一个数。', [first, first + step, first + 2 * step, first + 3 * step], [0])
      }),
      variant('far-step', '按固定差求远处的项', r => {
        const first = r.int(1, 12), step = r.int(2, 7), n = r.int(9, 18)
        return { text: `第一面小旗写着 ${first}，往后每一面都比前一面大 ${step}。第 ${n} 面写着多少？`, answer: String(first + (n - 1) * step) }
      }),
      variant('multiply', '按相同倍数填数', r => {
        const first = r.int(1, 6), times = r.int(2, 4)
        return blanks('每个数都是前一个数的相同倍数。', Array.from({ length: 5 }, (_, i) => first * times ** i), [2])
      }, ['L2']),
      variant('divide', '不断等分，逆推首项', r => {
        const last = r.int(1, 6), divisor = r.int(2, 4)
        return blanks(`每次除以 ${divisor}。`, [last * divisor ** 3, last * divisor ** 2, last * divisor, last], [0])
      }),
    ]),
    group('differences', '差的规律', [
      variant('growing-gap', '相邻的差依次增大', r => {
        const initial = r.int(1, 15), d = r.int(2, 6), inc = r.int(1, 4)
        const nums = Array.from({ length: 6 }, (_, i) => initial + i * d + inc * i * (i - 1) / 2)
        return blanks(`每一步加的数都比上一步多 ${inc}。`, nums, [4])
      }, ['L4']),
      variant('doubling-gap', '相邻的差按倍数变化', r => {
        const first = r.int(1, 12), d = r.int(1, 4), times = r.int(2, 3)
        const nums = [first]
        for (let i = 0; i < 5; i++) nums.push(nums[i] + d * times ** i)
        return blanks(`每次都往上跳。从第二跳起，每次跳的格数是上一跳的 ${times} 倍。`, nums, [4])
      }, ['L5']),
      variant('sum-gaps', '后一个差等于前两个差之和', r => {
        const first = r.int(2, 15), a = r.int(1, 4), b = r.int(2, 6)
        const gaps = [a, b, a + b, a + 2 * b, 2 * a + 3 * b]
        const nums = [first]
        for (const gap of gaps) nums.push(nums[nums.length - 1] + gap)
        return blanks('从第三次开始，每次增加的数等于前两次增加的数之和。', nums, [5])
      }, ['L8']),
      variant('squares', '正方形点阵逐层扩大', r => {
        const side = r.int(2, 8), step = r.pick([1, 2])
        return blanks(`每个数都是一个实心正方形点阵的点数，每边的点数依次增加 ${step}。`, Array.from({ length: 5 }, (_, i) => (side + i * step) ** 2), [3])
      }, ['L3', 'H4']),
    ]),
    group('recurrence', '根据前面的数递推', [
      variant('sum-previous', '把前两个数相加，向后推', r => {
        const a = r.int(1, 8), b = r.int(2, 10)
        return blanks('从第三个数起，每个数都等于前两个数的和。', [a, b, a + b, a + 2 * b, 2 * a + 3 * b, 3 * a + 5 * b], [4, 5])
      }, [{ id: 'H2', answer: '34，55' }]),
      variant('recover-first', '已知末两项，向前推', r => {
        const a = r.int(1, 8), b = r.int(2, 9)
        return { text: `六张数卡，从第三张起，每张的数是前两张之和。第五张是 ${2 * a + 3 * b}，第六张是 ${3 * a + 5 * b}。第一张是多少？`, answer: String(a) }
      }, ['H9']),
      variant('times-minus', '先乘再减，重复同一规则', r => {
        const a = r.int(4, 10), less = r.int(1, 3)
        const nums = [a]
        for (let i = 0; i < 4; i++) nums.push(2 * nums[i] - less)
        return blanks(`每一步都把前一个数乘 2，再减 ${less}。`, nums, [3])
      }, ['L9']),
      variant('times-previous', '把前两个数相乘', r => {
        const a = r.int(1, 3), b = r.int(2, 4)
        return blanks('从第三个数起，每个数都是前两个数的积。', [a, b, a * b, a * b ** 2, a ** 2 * b ** 3], [4])
      }, ['H3']),
      variant('add-digits', '把各位数字的和加回原数', r => {
        const nums = [r.int(11, 69)]
        for (let i = 0; i < 5; i++) {
          const n = nums[i]
          nums.push(n + [...String(n)].reduce((sum, digit) => sum + Number(digit), 0))
        }
        return blanks('每次先把一个数的各位数字相加，再把这个和加到原数上。', nums, [4, 5])
      }, [{ id: 'S2', answer: '210，213' }]),
    ]),
    group('alternating', '交错与周期', [
      variant('alternating-constant', '隔一个看，一列不变', r => {
        const a = r.int(2, 16), b = r.int(20, 35), d = r.int(2, 6)
        return blanks('第 2、4、6、8 个数相同，其余位置每次增加同样多。', [a, b, a + d, b, a + 2 * d, b, a + 3 * d, b], [6, 7])
      }, [{ id: 'H5', answer: '72，3' }, { id: 'H6', answer: '13，4' }]),
      variant('alternating-steps', '奇数位与偶数位各按自己的规律', r => {
        const a = r.int(2, 13), b = r.int(50, 80), up = r.int(1, 6), down = r.int(2, 7)
        return blanks('奇数位每次增加同样多，偶数位每次减少同样多。', [a, b, a + up, b - down, a + 2 * up, b - 2 * down, a + 3 * up, b - 3 * down], [6, 7])
      }, [{ id: 'H7', answer: '28，9' }]),
      variant('alternating-double', '一列等差，另一列翻倍', r => {
        const a = r.int(1, 12), b = r.int(2, 6), step = r.int(1, 4)
        return blanks('奇数位按固定的差增加，偶数位每次翻倍。', [a, b, a + step, 2 * b, a + 2 * step, 4 * b, a + 3 * step, 8 * b, a + 4 * step], [7, 8])
      }, [{ id: 'H8', answer: '64，6' }]),
      variant('paired-operations', '两种运算轮流做', r => {
        const a = r.int(1, 7), d = r.int(1, 4)
        const nums = [a]
        for (let i = 0; i < 6; i++) nums.push(i % 2 === 0 ? nums[i] + d : nums[i] * 2)
        return blanks(`先加 ${d}，再乘 2，这两步一直轮流做。`, nums, [5, 6])
      }, [{ id: 'L14', answer: '31，62' }]),
      variant('cycle-far', '找出一组，推远处的位置', r => {
        const cycle = r.pick([['红', '黄', '蓝'], ['蓝', '红', '红', '黄'], ['黄', '蓝', '蓝', '红', '白']])
        const n = r.int(16, 52)
        return { text: `从第一颗开始，珠子按“${cycle.join('、')}”循环穿。第 ${n} 颗是什么颜色？`, answer: cycle[(n - 1) % cycle.length] }
      }),
    ]),
    group('tables', '数表推数', [
      variant('row-column', '横行与竖列按固定步长', r => {
        const a = r.int(3, 19), across = r.int(2, 6), down = r.int(7, 12)
        const rows = Array.from({ length: 3 }, (_, i) => Array.from({ length: 3 }, (_, j) => i === 1 && j === 2 ? '?' : a + down * i + across * j))
        return { text: '向右每走一格都增加同样多，向下也是。问号处是多少？', figure: grid(rows), answer: String(a + down + 2 * across) }
      }, [{ id: 'H10', answer: '表①右上角是13；同图表②右上角是34' }]),
      variant('diagonal', '斜上方两数相加', r => {
        const a = r.int(2, 8), b = r.int(1, 9), c = r.int(3, 9)
        return { text: '每个下层数等于它左上、右上两个数的和。顶层中间缺了哪个数？', figure: triangle([[a, '?', c], [a + b, b + c], [a + 2 * b + c]]), answer: String(b) }
      }, [{ id: 'L18', answer: '第6行的三个问号从左到右为16，16，6' }]),
      variant('triangle-edges', '数三角的两边与中间', r => {
        const edge = r.int(1, 7)
        return { text: `三角形每行两端都是 ${edge}，中间每个数等于它斜上方两个数之和。第四行从左数第二个是多少？`, figure: triangle([[edge], [edge, edge], [edge, 2 * edge, edge], [edge, '?', '?', edge]]), answer: String(3 * edge) }
      }, [{ id: 'H15', answer: '第6行第2个是5，第7行第4个是20' }]),
      variant('snake', '顺着往返的路线填数', r => {
        const a = r.int(1, 9), d = r.int(1, 4)
        const rows = [[a, a + d, a + 2 * d, a + 3 * d], [a + 7 * d, '?', a + 5 * d, a + 4 * d], [a + 8 * d, a + 9 * d, a + 10 * d, a + 11 * d]]
        return { text: `从左上开始，第一行往右，第二行往左，第三行往右。每步加 ${d}，问号里填几？`, figure: grid(rows), answer: String(a + 6 * d) }
      }),
    ]),
    group('shapes', '图形编码', [
      variant('decode', '用图形读出数字', r => {
        const digits = [r.int(1, 3), r.int(4, 6), r.int(7, 9)]
        const first = r.int(0, 2), second = (first + r.int(1, 2)) % 3
        return { text: `每个图形只表示一个数字。△○ 表示 ${digits[0]}${digits[1]}，○□ 表示 ${digits[1]}${digits[2]}。那么 ${shapes[first]}${shapes[second]} 表示多少？`, answer: `${digits[first]}${digits[second]}` }
      }, ['H20']),
      variant('nested', '读懂内外两层图形', r => {
        const digits = [r.int(1, 3), r.int(4, 6), r.int(7, 9)]
        const outer = r.int(0, 2), inner = (outer + r.int(1, 2)) % 3
        return { text: `外层图形记在十位，内层记在个位。△套○记作 ${digits[0]}${digits[1]}，○套□记作 ${digits[1]}${digits[2]}。${shapes[outer]}套${shapes[inner]}记作多少？`, answer: String(10 * digits[outer] + digits[inner]) }
      }),
      variant('clover', '从四个方向的数找出缺数', r => {
        const left = r.int(2, 12), right = r.int(3, 15), down = r.int(4, 16)
        return { text: '四叶草上方的数等于另外三个方向的数相加。右边叶片的数被挡住了，填几？', figure: { kind: 'text', lines: [`     ${left + right + down}`, `${left}         ?`, `     ${down}`] }, answer: String(right) }
      }, ['L19']),
      variant('encode', '从数字反推图形', r => {
        const digits = [r.int(1, 3), r.int(4, 6), r.int(7, 9)]
        const order = [r.int(0, 2), r.int(0, 2), r.int(0, 2)]
        return { text: `图形密码中，○△ 表示 ${digits[1]}${digits[0]}，□○ 表示 ${digits[2]}${digits[1]}。请把 ${order.map(i => digits[i]).join('')} 写成一串图形。`, answer: order.map(i => shapes[i]).join('') }
      }),
    ]),
  ],
} satisfies WorksheetLesson
