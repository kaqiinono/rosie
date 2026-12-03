import { group, variant, type WorksheetLesson } from './model'

function calc(expression: string, answer: number) {
  return { text: `巧算：${expression}＝（　　　　）`, answer: String(answer) }
}

export default {
  seq: 9, title: '乘除法巧算',
  groups: [
    group('round', '乘法凑整', [
      variant('pair', '调换顺序找凑整搭档', r => {
        const [a, b] = r.pick([[25, 4], [125, 8], [5, 2]]), k = r.int(11, 69)
        return calc(`${a} × ${k} × ${b}`, a * b * k)
      }, ['L1', 'L2', 'H1']),
      variant('split', '拆一个因数，造出凑整搭档', r => {
        const [a, b] = r.pick([[25, 4], [125, 8], [5, 2]]), k = r.int(5, 29)
        return calc(`${a} × ${b * k}`, a * b * k)
      }, ['L3', 'L5', 'L6', 'L7', 'L8', 'L9']),
      variant('two-pairs', '拆出两组搭档', r => {
        const k = r.int(2, 18)
        return calc(`25 × ${k} × 32 × 125`, 100000 * k)
      }, ['L4', 'H3', 'H4', 'P1']),
    ]),
    group('cancel', '乘除抵消', [
      variant('reorder', '带着乘除号调换顺序', r => {
        const a = r.int(2, 8), b = r.int(2, 7), k = r.int(3, 9), n = r.int(3, 8)
        return calc(`${a * k} × ${b * n} ÷ ${k} ÷ ${n}`, a * b)
      }, ['L10', 'L11', 'H6']),
      variant('div-product', '除以一个积', r => {
        const a = r.int(2, 8), b = r.int(3, 9), k = r.int(2, 7), n = r.int(2, 8)
        return calc(`${a * k} × ${b * n} ÷（${k} × ${n}）`, a * b)
      }, ['L12']),
      variant('div-quotient', '除以一个商', r => {
        const a = r.int(3, 9), b = r.int(2, 7), k = r.int(2, 8)
        return calc(`${a * b * k} ÷（${b * k} ÷ ${k}）`, a * k)
      }, ['L13', 'P2']),
      variant('chain', '相邻因数连续抵消', r => {
        const a = r.int(2, 6), b = a * r.int(2, 4), c = b * r.int(2, 3), d = c * r.int(2, 4)
        return calc(`${d} ÷（${d} ÷ ${c}）÷（${c} ÷ ${b}）÷（${b} ÷ ${a}）`, a)
      }, ['L14', 'L15', 'H5', 'H7', 'P3']),
    ]),
    group('distribute', '分配律拆算', [
      variant('split-sum', '乘括号里的和', r => {
        const a = r.pick([25, 50, 125]), base = r.pick([20, 40, 80, 100]), extra = r.int(2, 9)
        return calc(`${a} ×（${base} ＋ ${extra}）`, a * (base + extra))
      }, ['L16', 'P4']),
      variant('split-difference', '乘括号里的差', r => {
        const a = r.pick([25, 50, 125]), base = r.pick([40, 80, 100]), less = r.int(2, 8)
        return calc(`${a} ×（${base} － ${less}）`, a * (base - less))
      }, ['L17']),
      variant('near-power', '把一串9拆成整十整百整千减1', r => {
        const k = r.int(12, 97), multiplier = r.pick([9, 99, 999])
        return calc(`${k} × ${multiplier}`, k * multiplier)
      }, ['L18', 'L19', 'L21', 'H10', 'P5']),
      variant('create-nines', '从一个因数拆出3，凑出一串9', r => {
        const k = r.int(4, 26), base = r.pick([33, 333])
        return calc(`${base} × ${3 * k}`, base * 3 * k)
      }, ['L20', 'H11']),
      variant('division', '拆被除数后分别除', r => {
        const divisor = r.pick([5, 25, 125]), quotient = r.int(2, 8) * 10 + r.int(2, 9)
        return calc(`${divisor * quotient} ÷ ${divisor}`, quotient)
      }, ['L22', 'L23', 'L24', 'L25', 'P6']),
    ]),
    group('common-factor', '提取公因数', [
      variant('direct', '两项里直接找相同因数', r => {
        const k = r.int(3, 24), a = r.int(11, 49), b = 100 - a
        return calc(`${k} × ${a} ＋ ${b} × ${k}`, 100 * k)
      }, ['L26', 'L27', 'H13']),
      variant('twice', '连续提取两次', r => {
        const a = r.int(6, 17), b = r.int(4, 16), k = r.int(2, 8)
        return calc(`${a} × ${k} ＋ ${b} × ${k} ＋ ${a + b} × ${10 - k}`, 10 * (a + b))
      }, ['L28', 'L29']),
      variant('build-multiple', '拆开倍数构造公因数', r => {
        const k = r.int(4, 19), b = r.int(8, 27), a = 100 - 2 * b
        return calc(`${a} × ${k} ＋ ${b} × ${2 * k}`, 100 * k)
      }, ['L30', 'L31', 'L32', 'H14', 'H15', 'P7']),
      variant('nearby', '把相近的数改写成相同因数', r => {
        const base = r.int(19, 55), n = r.int(11, 39)
        return calc(`${base} × ${100 - n} ＋ ${base + 1} × ${n}`, 100 * base + n)
      }, ['L34', 'L35', 'H17']),
      variant('shared-divisor', '合并除数相同的各项', r => {
        const d = r.int(3, 9), a = r.int(3, 14), b = r.int(4, 15)
        return calc(`${d * a} ÷ ${d} ＋ ${d * b} ÷ ${d}`, a + b)
      }, ['L36', 'L37', 'L38', 'H23', 'P10']),
    ]),
    group('combined-challenge', '综合巧算', [
      variant('cancel-products', '拆分多个除数并成组抵消', r => {
        const a = r.int(3, 10), b = r.int(3, 8), c = r.int(3, 7), left = r.int(3, 8)
        return calc(`(${2*a} × ${3*b} × ${5*c} × ${left}) ÷ (${2*b} × ${3*c} × ${5*a})`, left)
      }, ['S1']),
      variant('two-stage-common', '先合并两项，再提取公因数', r => {
        const a = r.int(11, 48), b = r.int(12, 39), c = r.int(16, 45)
        return calc(`${a} × ${b} ＋ ${a} × ${c} ＋ ${b+c} × ${100-a}`, (b+c)*100)
      }, ['P8']),
      variant('shared-product', '提取两个相同因数', r => {
        const a = r.int(31, 98), b = r.int(5, 9), c = r.int(100, 190), d = r.pick([25, 50, 125])
        return calc(`${a} × ${b} × ${c+d} − ${a} × ${b} × ${c}`, a*b*d)
      }, ['P9']),
      variant('special-common', '特殊积和构造相同因数', r => {
        const n = r.int(12, 48)
        return calc(`77 × 13 ＋ ${n} × 999 ＋ ${2*n}`, 1001*(n+1))
      }, ['S2']),
      variant('square-sum', '连续倍数的平方和提公因数', r => {
        const factor = r.int(3, 12), start = r.int(2, 6)
        const numbers = [start, start+1, start+2, start+3, start+4].map(n => factor*n)
        return calc(numbers.map(n => `${n} × ${n}`).join(' ＋ '), numbers.reduce((sum, n) => sum+n*n, 0))
      }, ['S3']),
      variant('factor-across-terms', '不同形式的乘积提取共同因数', r => {
        const a = r.int(8, 24), b = r.int(21, 38), c = r.int(2, 8)
        return calc(`7 × 11 × ${a} ＋ 11 × 7 × ${b} − ${11*c} × 7`, 77*(a+b-c))
      }, ['S4']),
    ]),
    group('cyclic', '走马灯数 142857', [
      variant('cycle-product', '乘1至6，移动数字的位置', r => {
        const k = r.int(1, 6)
        return calc(`142857 × ${k}`, 142857 * k)
      }, ['L49', 'L50', 'L51', 'L52', 'L53', 'L54']),
      variant('cycle-inverse', '从轮换结果找乘数', r => {
        const k = r.int(1, 6)
        return { text: `142857 ×（　）＝${142857 * k}。括号里是 1 至 6 中的哪个数？`, answer: String(k) }
      }),
      variant('cycle-test', '判断乘积是否只轮换六个数字', r => {
        const k = r.int(2, 9), product = 142857 * k
        return { text: `计算 142857 × ${k}。结果能由 142857 循环移动得到吗？`, answer: `${product}，${k <= 6 ? '能' : '不能'}` }
      }, ['L55']),
    ]),
    group('missing-eight', '缺8数 12345679', [
      variant('repdigit', '乘9的倍数得到九个相同数字', r => {
        const k = r.int(1, 9)
        return calc(`12345679 × ${9 * k}`, 111111111 * k)
      }, ['L56', 'L57']),
      variant('repdigit-inverse', '由九个相同数字反推乘数', r => {
        const k = r.int(1, 9)
        return { text: `要得到九个 ${k} 连写的数，12345679 应当乘几？`, answer: String(9 * k) }
      }),
      variant('after-nine', '先乘9，再算两位数的倍数', r => {
        const k = r.int(11, 19)
        return calc(`12345679 × ${9 * k}`, 111111111 * k)
      }, ['L58']),
    ]),
    group('blocks', '椅子数', [
      variant('copy', '位数刚好，整组复制', r => {
        const times = r.pick([101, 1001]), n = times === 101 ? r.int(10, 99) : r.int(100, 999)
        return calc(`${n} × ${times}`, n * times)
      }, ['L80', 'L82', 'H32']),
      variant('three-blocks', '把同一组数复制三次', r => {
        const n = r.int(100, 999)
        return calc(`${n} × 1001001`, n * 1001001)
      }, ['L81', 'P11b', 'P12b']),
      variant('pad', '组内位数不足时补零', r => {
        const n = r.int(10, 99)
        return calc(`${n} × 1001`, n * 1001)
      }),
      variant('overlap', '重叠时改用加法', r => {
        const n = r.int(111, 899)
        return { text: `${n} × 101 能直接写成两个 ${n} 连在一起吗？算出正确的积。`, answer: `不能。101＝100＋1，积是 ${n * 101}。` }
      }),
      variant('recover-blocks', '由重复数块找乘数', r => {
        const n = r.int(11, 98), multiplier = r.pick([101, 10101])
        return { text: `${n} ×（　）＝${n * multiplier}。括号里是多少？`, answer: String(multiplier) }
      }),
    ]),
    group('eleven', '乘11', [
      variant('no-carry', '相邻数字相加，不用进位', r => {
        const a = r.int(1, 6), b = r.int(1, 9 - a), c = r.int(0, 9 - b), n = 100 * a + 10 * b + c
        return calc(`${n} × 11`, n * 11)
      }, ['L84', 'L85', 'H36', 'H37']),
      variant('carry', '相邻数字相加需要进位', r => {
        const n = 10 * r.int(5, 9) + r.int(5, 9)
        return calc(`${n} × 11`, n * 11)
      }, ['H38']),
      variant('carry-chain', '从右向左连续进位', r => {
        const b = r.int(3, 8), n = 100 * (9 - b) + 10 * b + r.int(10 - b, 9)
        return calc(`${n} × 11`, n * 11)
      }, ['L86']),
      variant('inverse', '从积还原原来的数', r => {
        const n = r.int(14, 98)
        return { text: `一个两位数乘 11 后是 ${n * 11}。这个两位数是多少？`, answer: String(n) }
      }),
    ]),
    group('complements', '头同尾合十与尾同头合十', [
      variant('same-head', '头相同，尾数之和为10', r => {
        const head = r.int(1, 16), end = r.int(2, 4), a = head * 10 + end, b = head * 10 + 10 - end
        return calc(`${a} × ${b}`, a * b)
      }, ['L59', 'L60', 'L62', 'L63', 'H30', 'H31']),
      variant('tail-pad', '头相同，尾数的积不足两位', r => {
        const head = r.int(1, 20), a = 10 * head + 1, b = 10 * head + 9
        return calc(`${a} × ${b}`, a * b)
      }, ['L61', 'L64']),
      variant('same-tail', '尾相同，两头之和为10', r => {
        const h = r.int(1, 4), tail = r.int(4, 9), a = 10 * h + tail, b = 10 * (10 - h) + tail
        return calc(`${a} × ${b}`, a * b)
      }),
      variant('same-tail-pad', '尾相同，个位自乘后补零', r => {
        const h = r.int(1, 4), tail = r.int(1, 3), a = 10 * h + tail, b = 10 * (10 - h) + tail
        return calc(`${a} × ${b}`, a * b)
      }),
      variant('construct', '根据口诀补齐另一个因数', r => {
        const h = r.int(1, 9), tail = r.int(1, 9)
        const sameTail = r.pick([true, false])
        return { text: `第一个因数是 ${10 * h + tail}。要用“${sameTail ? '尾同头合十' : '头同尾合十'}”的口诀，另一个两位数应该是多少？`, answer: String(sameTail ? 10 * (10 - h) + tail : 10 * h + 10 - tail) }
      }),
      variant('check-rule', '从三个算式中辨认适用口诀', r => {
        const h = r.int(1, 3), t = r.int(2, 4), a = 10 * h + t
        const opts = [10 * h + 10 - t, 10 * (10 - h) + t, 10 * (h + 1) + t + 1]
        const offset = r.int(0, 2)
        const list = opts.slice(offset).concat(opts.slice(0, offset))
        return { text: `把 ${a} 分别乘以 ${list.join('、')}。哪个搭档能用“头同尾合十”？哪个能用“尾同头合十”？`, answer: `头同尾合十配 ${opts[0]}，尾同头合十配 ${opts[1]}。` }
      }),
    ]),
    group('special', '特殊数 111、999、1001', [
      variant('make-111', '用3×37凑出111', r => {
        const k = r.int(2, 12)
        return calc(`${3 * k} × 37`, k * 111)
      }, ['L76', 'H39']),
      variant('make-999', '用27×37凑出999', r => {
        const k = r.int(2, 8), m = r.int(1, 5)
        return calc(`${27 * k} × ${37 * m}`, k * m * 999)
      }, ['L77', 'L78', 'H40', 'P12a']),
      variant('make-1001', '用7×11×13凑出1001', r => {
        const a = r.int(2, 6), b = r.int(2, 6)
        return calc(`${7 * a} × 11 × ${13 * b}`, 1001 * a * b)
      }, ['L75', 'L79', 'H41', 'P11a']),
      variant('recover-factor', '补出凑成特殊数的因数', r => {
        const k = r.int(2, 12)
        const [known, missing, last] = r.pick([[7, 11, 13], [11, 13, 7], [13, 7, 11]])
        return { text: `${known * k} ×（　）× ${last}＝${1001 * k}。括号里应填几？`, answer: String(missing) }
      }),
    ]),
    group('squares', '平方巧算', [
      variant('small-square', '计算两个相同数的积', r => {
        const n = r.int(11, 26)
        return calc(`${n} × ${n}`, n ** 2)
      }, ['L39', 'L40', 'L41', 'L42', 'L43', 'L44', 'L45', 'L46', 'L47', 'L48', 'H25', 'H26', 'H27', 'H28']),
      variant('ends-five', '个位是5的数自乘', r => {
        const n = r.int(1, 19) * 10 + 5
        return calc(`${n} × ${n}`, n ** 2)
      }, ['L65', 'L66', 'L67', 'L68', 'L69', 'L70', 'L71', 'L72', 'L73', 'L74']),
      variant('near-round', '在整十整百附近求平方', r => {
        const base = r.pick([30, 40, 50, 100]), d = r.pick([-2, -1, 1, 2]), n = base + d
        return calc(`${n} × ${n}`, n ** 2)
      }),
      variant('difference-squares', '一大一小离中间数同样远', r => {
        const n = r.pick([10, 20, 30, 50, 100]), d = r.int(1, 5)
        return calc(`${n - d} × ${n + d}`, n ** 2 - d ** 2)
      }),
      variant('inverse-square', '从平方还原正整数', r => {
        const n = r.int(11, 25)
        return { text: `两个相同的正整数相乘，积是 ${n * n}。这两个数各是多少？`, answer: `都是 ${n}` }
      }),
    ]),
  ],
} satisfies WorksheetLesson
