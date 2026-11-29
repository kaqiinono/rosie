import { group, variant, type WorksheetLesson } from './model'

type Row = number | string
function layout(op: '+' | '-', numbers: Row[], result: Row) {
  const entries = [...numbers, result].map(String)
  const width = Math.max(...entries.map(row => row.length))
  const row = (value: string, sign = ' ') => sign + ' ' + value.padStart(width).split('').join(' ')
  return [
    ...entries.slice(0, -1).map((value, i) => row(value, i === numbers.length - 1 ? op : ' ')),
    '-'.repeat(2 * width + 1),
    row(String(result)),
  ]
}

function puzzle(text: string, lines: string[], answer: string) {
  return { text, figure: { kind: 'text' as const, lines }, answer }
}

function digitSum(n: number) {
  return [...String(n)].reduce((sum, d) => sum + Number(d), 0)
}

const fill = '每个问号各填一位数字。写出完整的竖式。'

export default {
  seq: 7, title: '数字谜',
  groups: [
    group('addition', '加法竖式', [
      variant('no-carry', '没有进位，补两个加数', r => {
        const a = r.int(11, 45), t = Math.floor(a / 10), u = a % 10
        const b = 10 * r.int(1, 9 - t) + r.int(0, 9 - u)
        return puzzle(fill, layout('+', [t + '?', '?' + b % 10], a + b), `${a}＋${b}＝${a + b}`)
      }),
      variant('single-carry', '个位进位，补结果和加数', r => {
        const a = 10 * r.int(1, 4) + r.int(5, 9), b = 10 * r.int(1, 3) + r.int(5, 9)
        return puzzle(fill, layout('+', [Math.floor(a / 10) + '?', b], '?' + (a + b) % 10), `${a}＋${b}＝${a + b}`)
      }),
      variant('chain-carry', '连续进位，推算多个空格', r => {
        const a = 10 * r.int(5, 9) + r.int(5, 9), b = 10 * r.int(5, 9) + r.int(5, 9)
        const sum = a + b
        return puzzle(fill, layout('+', [Math.floor(a / 10) + '?', '?' + b % 10], '?' + String(sum).slice(1)), `${a}＋${b}＝${sum}`)
      }, [{ id: 'L1', answer: '459＋393＝852' }, { id: 'L2', answer: '384＋667＝1051' }]),
      variant('three-addends', '三个加数，反推一个加数', r => {
        const a = r.int(18, 47), b = r.int(24, 68), c = r.int(11, 59)
        return puzzle(fill, layout('+', [a, '??', c], a + b + c), `${a}＋${b}＋${c}＝${a + b + c}`)
      }, [{ id: 'L5', answer: '39＋92＋869＝1000' }]),
      variant('missing-result', '补出和的各位', r => {
        const a = r.int(125, 460), b = r.int(110, 499)
        return puzzle(fill, layout('+', [a, b], '???'), `${a}＋${b}＝${a + b}`)
      }),
    ]),
    group('subtraction', '减法竖式', [
      variant('no-borrow', '不借位，补被减数与减数', r => {
        const t = r.int(5, 9), u = r.int(3, 9), a = t * 10 + u
        const b = 10 * r.int(1, t - 1) + r.int(1, u)
        return puzzle(fill, layout('-', [t + '?', '?' + b % 10], a - b), `${a}－${b}＝${a - b}`)
      }, [{ id: 'L15', answer: '78－52＝26' }]),
      variant('borrow', '个位借位，补差与被减数', r => {
        const t = r.int(5, 9), a = 10 * t + r.int(0, 4), b = 10 * r.int(1, t - 2) + r.int(5, 9)
        return puzzle(fill, layout('-', [t + '?', b], '?' + (a - b) % 10), `${a}－${b}＝${a - b}`)
      }, [{ id: 'L16', answer: '290－82＝208' }]),
      variant('borrow-through-zero', '隔着零向百位借位', r => {
        const a = 100 * r.int(2, 9) + r.int(0, 3), b = 10 * r.int(2, 7) + r.int(4, 9)
        return puzzle('十位是 0，个位不够减。请把差补完整。', layout('-', [a, b], '???'), `${a}－${b}＝${a - b}`)
      }, [{ id: 'L17', answer: '1011－938＝73' }]),
      variant('recover-subtrahend', '从差倒推整个减数', r => {
        const a = r.int(180, 375), b = r.int(22, 97)
        return puzzle(fill, layout('-', [a, '??'], a - b), `${a}－${b}＝${a - b}`)
      }),
      variant('recover-minuend', '由差和减数还原被减数', r => {
        const a = r.int(101, 361), b = r.int(25, 94)
        return puzzle(fill, layout('-', ['???', b], a - b), `${a}－${b}＝${a - b}`)
      }),
    ]),
    group('symbols', '相同符号的竖式', [
      variant('cross-column', '同一字母跨数位', r => {
        const a = r.int(1, 8), b = r.int(1, 9)
        const sum = 11 * a + b
        return puzzle('相同的 A 表示同一个数字。A 是几？写出完整算式。', layout('+', ['AA', b], sum), `A＝${a}，${11 * a}＋${b}＝${sum}`)
      }),
      variant('repeated-addend', '相同的两位数重复相加', r => {
        const a = r.int(1, 4), b = r.int(5, 9), n = 10 * a + b, copies = r.int(2, 4)
        return puzzle('相同字母表示相同数字。补出两位数 AB。', layout('+', Array<string>(copies).fill('AB'), copies * n), `A＝${a}，B＝${b}，AB 是 ${n}`)
      }, [{ id: 'L10', answer: '兴＝2，趣＝3，高＝9；23＋23＋23＋23＝92' }]),
      variant('shared-ending', '不同加数共用末两位', r => {
        const a = r.int(1, 3), b = r.int(5, 9), end = 10 * a + b
        const leads = [r.int(1, 2), r.int(3, 4), r.int(5, 6)]
        const sum = leads.reduce((total, head) => total + head * 100 + end, 0)
        return puzzle('三个三位数的末两位相同。A、B 各表示几？', layout('+', leads.map(head => head + 'AB'), sum), `A＝${a}，B＝${b}`)
      }, [{ id: 'L11', answer: '□＝4，△＝9，◇＝7；149＋349＋449＝947' }]),
      variant('symbol-subtract', '减法中重复出现的字母', r => {
        const a = r.int(2, 8), b = r.int(2, 9), value = 101 * a
        return puzzle('A0A 是一个三位数，两个 A 相同。A 是几？', layout('-', ['A0A', b], value - b), `A＝${a}，${value}－${b}＝${value - b}`)
      }, [{ id: 'L19', answer: 'A＝1，B＝0，C＝9，101－93＝8' }]),
      variant('linked', '用两个算式共同确定字母', r => {
        const a = r.int(4, 9), b = r.int(1, a - 1)
        const lines = [...layout('+', ['A', 'B'], a + b), '', ...layout('-', ['A', 'B'], a - b)]
        return puzzle('两道竖式里的 A 都相同，B 也都相同。A、B 各是几？', lines, `A＝${a}，B＝${b}`)
      }, [{ id: 'L14', answer: 'A＝6，B＝4，C＝1，D＝2，E＝3；641＋23＝664，146＋32＝178；五个字母之和为16' }]),
      variant('all-symbols', '交换数字找出全部字母解', r => {
        const gap = r.int(2, 6), pairs: string[] = []
        for (let b = 1; b + gap <= 9; b++) pairs.push(`(${b + gap}, ${b})`)
        return puzzle('AB 和 BA 都是两位数，不同字母表示不同数字。按（A，B）写出所有答案。', layout('-', ['AB', 'BA'], 9 * gap), pairs.join('、'))
      }),
    ]),
    group('digit-sums', '竖式里的数字和', [
      variant('sum-known', '由结果推回加数的数字和', r => {
        const less = r.int(1, 8), sum = 198 - less
        // Both tens must be 9 and the units add to 18 - less.
        return puzzle('两个两位数相加。四个问号里的数字相加是多少？每个问号可以填不同的数字。', layout('+', ['??', '??'], sum), String(36 - less))
      }, [{ id: 'L8', answer: '53（999＋998＝1997，两加数的各位数字之和为53）' }, { id: 'P4', answer: '47' }]),
      variant('carry-count', '跟踪进位对数字和的影响', r => {
        const a = 10 * r.int(1, 4) + r.int(5, 9), b = 10 * r.int(1, 3) + r.int(5, 9)
        return puzzle('先补出和，再比较：两个加数的各位数字之和，比结果的各位数字之和大多少？', layout('+', [a, b], '??'), `和是 ${a + b}，相差 9`)
      }),
      ...(['maximum', 'minimum'] as const).map(mode => variant('sum-' + mode, mode === 'maximum' ? '两位加数的数字和最大' : '两位加数的数字和最小', r => {
        const total = r.int(60, 89), sums: number[] = []
        for (let a = 10; a <= total - 10; a++) sums.push(digitSum(a) + digitSum(total - a))
        const maximum = mode === 'maximum'
        return puzzle(`每个问号填一位，首位不能是 0。四个问号里的数字相加，最${maximum ? '大' : '小'}是多少？`, layout('+', ['??', '??'], total), String(maximum ? Math.max(...sums) : Math.min(...sums)))
      }, mode === 'maximum' ? ['L23'] : [])),
      variant('sum-multiple', '给定数字和倍数求最小加数', r => {
        const add = r.pick([1, 3, 5, 7])
        // The carry reduces the sum of the written digits by 9.
        // If the original digit sum is twice the new one, it must be 2 × (9 − add).
        const requiredSum = 2 * (9 - add)
        const tens = Math.max(1, requiredSum - 9)
        const smallest = 10 * tens + requiredSum - tens
        return puzzle('第一个加数与结果都是两位数。第一个加数的数字和恰好是结果数字和的 2 倍。它最小是多少？', layout('+', ['??', add], '??'), `${smallest}（${smallest}＋${add}＝${smallest + add}）`)
      }, [{ id: 'L24', answer: '18（18＋3＝21，9＝3×3）' }]),
    ]),
    group('conditions', '限制与综合', [
      variant('parity', '按奇偶条件列出全部解', r => {
        const oddSum = r.pick([5, 7, 9, 11, 13]), pairs: string[] = []
        for (let a = 0; a <= 8; a += 2) {
          const b = oddSum - a
          if (b >= 1 && b <= 9) pairs.push(`(${a}, ${b})`)
        }
        return puzzle('A 是偶数（可以是 0），B 是奇数。按（A，B）列出全部填法。', layout('+', ['A', 'B'], oddSum), pairs.join('、'))
      }),
      variant('all-different', '不同数字各用一次求最大加数', r => {
        const a = r.int(2, 4), b = r.int(5, 7), c = r.int(8, 9)
        // The chosen sum always has at least a solution with three distinct digits.
        const total = 10 * b + a + c, candidates: number[] = []
        for (let small = 0; small <= 9; small++) {
          const two = total - small
          if (two >= 10 && two <= 99 && new Set([Math.floor(two / 10), two % 10, small]).size === 3) candidates.push(two)
        }
        return puzzle('三个问号填三个不同的数字（可以用 0）。上面的两位加数最大是多少？', layout('+', ['??', '?'], total), String(Math.max(...candidates)))
      }),
      variant('chained', '先加后减，补中间数和结果', r => {
        const a = r.int(25, 49), b = r.int(20, 45), c = r.int(11, 30), s = a + b
        const lines = [...layout('+', [a, b], '??'), '', ...layout('-', ['??', c], '??')]
        return puzzle('先补出第一道的和，再把这个和放到第二道的第一行。写出第二道的差。', lines, `${a}＋${b}＝${s}，${s}－${c}＝${s - c}`)
      }, [{ id: 'L18', answer: '一组填法：91＋999＝1090，1090－996＝94' }]),
    ]),
  ],
} satisfies WorksheetLesson
