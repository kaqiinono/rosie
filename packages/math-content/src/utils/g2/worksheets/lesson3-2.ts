import { calculationGrid } from '../../g3/lesson2-grid'
import { group, variant, type WorksheetLesson } from './model'

function calc(expression: string, result: number, steps: string) {
  return {
    text: `用简便方法计算：${expression}＝（　　　　）`,
    answer: `${steps}＝${result}`,
    gradingAnswer: String(result),
  }
}

export default {
  grade: 3,
  seq: 2,
  title: '数形结合学乘除法巧算',
  groups: [
    group('review', '加减巧算复习', [
      variant('add-swap', '交换加数，先凑整百或整千', r => {
        const round = r.pick([100, 200, 300, 1000])
        const complement = r.int(1, 9)
        const extra = r.int(103, 897)
        return calc(`${round - complement}＋${extra}＋${complement}`, round + extra, `(${round - complement}＋${complement})＋${extra}＝${round}＋${extra}`)
      }, ['P1']),
      variant('add-group', '先把后两个加数结合起来', r => {
        const middle = r.int(31, 69)
        const first = r.int(105, 790)
        return calc(`${first}＋${middle}＋${100 - middle}`, first + 100, `${first}＋(${middle}＋${100 - middle})＝${first}＋100`)
      }, ['P2']),
      variant('subtract-sum', '连续减去两个数，减去它们的和', r => {
        const round = r.pick([100, 200, 300])
        const a = r.int(20, round - 20)
        const n = r.int(round + 37, 990)
        return calc(`${n}－${a}－${round - a}`, n - round, `${n}－(${a}＋${round - a})＝${n}－${round}`)
      }, ['P3']),
      variant('subtract-swap', '交换减数，先减成整百', r => {
        const round = 100 * r.int(2, 8)
        const one = r.int(35, 75)
        const two = r.int(11, 34)
        return calc(`${round + one}－${two}－${one}`, round - two, `${round + one}－${one}－${two}＝${round}－${two}`)
      }, ['P4']),
    ]),
    group('product-grid', '看图理解乘法', [
      variant('grid-count', '按行、按列、按组列式', r => {
        const rows = r.int(3, 5)
        const groups = 2
        const size = r.int(2, 4)
        const columns = groups * size
        const total = rows * columns
        return {
          text: '观察图中小正方形。按行数、按列数、按组数，各有多少个？分别写出算式，并说明为什么得数相同。',
          figure: calculationGrid(rows, groups, size),
          answer: `按行：${columns}×${rows}＝${total}。按列：${rows}×${columns}＝${total}。按组：${size}×(${groups}×${rows})＝${total}。交换因数或改变乘法的结合方式，积不变。`,
        }
      }, [{
        id: 'L1',
        answer: '（1）① 6×4＝24，② 4×6＝24，交换因数位置，积不变。\n（2）① (3×2)×4＝24，② 3×(2×4)＝24，改变结合方式，积不变。\n（3）① 3×8＝24，② 3×2×4＝24，可把 8 拆成 2×4，积不变。',
      }]),
      variant('grid-factor', '把图中的组数拆成两个因数', r => {
        const rows = r.int(3, 5)
        const groups = r.int(2, 3)
        const size = r.int(2, 4)
        const total = rows * groups * size
        return {
          text: `一组有 ${size} 个方格。先从图中数出一共有几组，再把组数写成两个数相乘。请用两种算式求方格总数，说明为什么结果相同。`,
          figure: calculationGrid(rows, groups, size),
          answer: `共有 ${groups * rows} 组，${size}×${groups * rows}＝${total}。每行 ${groups} 组，共 ${rows} 行，所以也可写成 ${size}×(${groups}×${rows})＝${total}。`,
        }
      }),
    ]),
    group('product', '乘法凑整', [
      variant('swap', '交换因数找凑整搭档', r => {
        const [left, right] = r.pick([[5, 2], [25, 4], [125, 8]])
        const n = r.int(17, 91)
        return calc(`${left}×${n}×${right}`, left * right * n, `(${left}×${right})×${n}＝${left * right}×${n}`)
      }, ['L2a']),
      variant('associate', '先算后两个因数', r => {
        const [left, right] = r.pick([[5, 2], [25, 4], [125, 8]])
        const n = r.int(17, 91)
        return calc(`${n}×${left}×${right}`, left * right * n, `${n}×(${left}×${right})＝${n}×${left * right}`)
      }, ['L2b']),
      variant('pair-groups', '重组多对凑整搭档', r => {
        const groups = r.pick([
          { expression: '2×25×5×4', grouped: '(2×5)×(25×4)', product: 1000 },
          { expression: '4×8×25×125', grouped: '(4×25)×(8×125)', product: 100000 },
          { expression: '8×5×2×125×4×25', grouped: '(8×125)×(5×2)×(4×25)', product: 1000000 },
        ])
        const n = r.int(1, 9)
        return calc(`${groups.expression}×${n}`, groups.product * n, `${groups.grouped}×${n}＝${groups.product}×${n}`)
      }, ['L3a', 'S1']),
      variant('factor-split', '拆一个因数，配出整百和整千', r => {
        const n = r.int(2, 9)
        const extra = r.int(2, 7)
        return calc(`125×${32 * n}×25×${extra}`, 100000 * n * extra, `拆出 8 和 4，得 (125×8)×(25×4)×${n}×${extra}＝100000×${n}×${extra}`)
      }, ['L3b', 'S2']),
      variant('why-round', '说明为什么交换或结合', r => {
        const a = r.int(30, 95)
        const b = r.int(11, 34)
        return {
          text: `观察 5×${a}×2＝5×2×${a} 和 ${b}×25×4＝${b}×(25×4)。这两道算式为什么要这样变形？`,
          answer: '第一式用交换律使 5 和 2 相邻，先算出 10。第二式用结合律先算 25×4＝100。变成乘整十或整百更容易计算。',
        }
      }, [{
        id: 'L1-1',
        answer: '用交换律把 5 和 2 放在一起，先凑出 10。用结合律先算 25×4，凑出 100。乘整十或整百更容易计算。',
      }]),
    ]),
    group('special', '特殊数巧算', [
      variant('triple-37', '先凑出 3×37＝111', r => {
        const n = r.int(2, 9)
        return calc(`37×${3 * n}`, 111 * n, `(37×3)×${n}＝111×${n}`)
      }, ['L4a']),
      variant('skip-eight', '先把缺 8 数乘 9', r => {
        const n = r.int(2, 9)
        return calc(`12345679×${9 * n}`, 111111111 * n, `(12345679×9)×${n}＝111111111×${n}`)
      }, ['L4b']),
      variant('build-1001', '构造 1001 的倍数，再做抵消', r => {
        const multiplier = r.int(2, 4)
        const a = r.int(3, 8)
        const b = r.int(4, 9)
        const diff = r.int(2, 9)
        return calc(`${multiplier}×${a}×${b}×7×11×13÷(${multiplier * 1001 + diff}－${diff})`, a * b,
          `7×11×13＝1001，括号里的差为 ${multiplier}×1001，抵消后得 ${a}×${b}`)
      }, ['L4c']),
    ]),
    group('divide-grid', '看图理解除法', [
      variant('grid-divide', '先分行或先分边，比较两种分法', r => {
        const rows = r.int(3, 5)
        const size = r.int(2, 4)
        const total = rows * size * 2
        return {
          text: `图中有 ${total} 个小正方形。先平均分成 ${rows} 行再把每行平均分成 2 组，或者先平分到左右再把每边平均分成 ${rows} 组，每组各有几个？分别写出算式。`,
          figure: calculationGrid(rows, 2, size, true),
          answer: `先分行：${total}÷${rows}÷2＝${size}。先平分左右：${total}÷2÷${rows}＝${size}。两种分法每组都一样多。`,
          gradingAnswer: `先分行${size}个，先分左右${size}个`,
        }
      }, [{
        id: 'L5',
        answer: '（1）① 24÷4÷2＝3，② 24÷(4×2)＝3。\n（2）① 24÷4÷2＝3，② 24÷2÷4＝3。\n（3）① 12÷4×2＝6，② 12×2÷4＝6。连续除以两个数等于除以两数的积。连续除法可以交换两个除数。乘除同级时可以带着运算符号换位置。',
      }]),
      variant('grid-combine-divisors', '比较连续除和一次除以总组数', r => {
        const rows = r.int(3, 5)
        const groups = r.int(2, 3)
        const size = r.int(2, 4)
        const total = rows * groups * size
        return {
          text: `图中有 ${total} 个方格。一种分法是先分成 ${rows} 行，再把每行分成 ${groups} 组。另一种分法是直接分成 ${rows * groups} 组。每组有几个方格？说说为什么两种分法相同。`,
          figure: calculationGrid(rows, groups, size),
          answer: `${total}÷${rows}÷${groups}＝${total}÷(${rows}×${groups})＝${size}。每行 ${groups} 组、共 ${rows} 行，先按行分与直接分成 ${rows * groups} 组的总组数相同。`,
        }
      }),
      variant('grid-mixed-order', '先翻倍或先平均分行', r => {
        const rows = r.int(3, 5)
        const size = r.int(2, 4)
        const half = rows * size
        return {
          text: `图中左右两边各有 ${half} 个方格。先算左边每行几个再乘 2，或者先算两边一共有几个再平均分成 ${rows} 行，每行各有几个？比较两种算式，说说为什么可以变换乘除顺序。`,
          figure: calculationGrid(rows, 2, size, true),
          answer: `${half}÷${rows}×2＝${half}×2÷${rows}＝${size * 2}。乘除同级，这里可把 ×2 和 ÷${rows} 连同符号一起调换位置。`,
        }
      }),
    ]),
    group('divide', '连除巧算', [
      variant('combine', '把两个除数合成整百', r => {
        const n = r.int(13, 92)
        return calc(`${100 * n}÷25÷4`, n, `${100 * n}÷(25×4)＝${100 * n}÷100`)
      }, ['L6a']),
      variant('reorder', '先除以方便得到整千的数', r => {
        const a = r.int(11, 42)
        const n = r.int(1, 9)
        return calc(`${a * 1000 * n}÷125÷${a}`, 8 * n, `${a * 1000 * n}÷${a}÷125＝${1000 * n}÷125`)
      }, ['L6b']),
      variant('round-and-cancel', '连续三个除数中先整除，再合并剩下两个', r => {
        const d = r.int(11, 47)
        const n = r.int(11, 70)
        return calc(`${100 * d * n}÷25÷${d}÷4`, n, `(${100 * d * n}÷${d})÷(25×4)＝${100 * n}÷100`)
      }, ['L7a']),
      variant('split-divisor', '拆除数，凑成整千与整十', r => {
        const n = r.int(3, 15)
        return calc(`${10000 * n}÷125÷16÷5`, n, `16＝8×2，三个除数的积是 (125×8)×(2×5)＝10000，因此原式＝${10000 * n}÷10000`)
      }, ['L7b']),
    ]),
    group('mixed', '乘除混算', [
      variant('move-multiplication', '把乘数移到容易整除的位置', r => {
        const a = r.int(2, 10)
        const k = r.int(3, 9)
        const n = r.int(2, 9)
        return calc(`${a}÷${k}×${k * n}`, a * n, `${a}×(${k * n}÷${k})＝${a}×${n}`)
      }, ['L8a']),
      variant('cancel-identical', '带着除号把相同数移到一起', r => {
        const k = r.int(3, 9)
        const a = r.int(4, 15)
        const b = r.int(2, 9)
        return calc(`${k}×${a}÷${k}×${b}`, a * b, `(${k}÷${k})×${a}×${b}＝${a}×${b}`)
      }, ['L8b']),
      variant('same-level', '没有括号时，正确处理乘除同级', r => {
        const n = r.int(4, 19)
        const k = r.int(2, 7)
        const result = n * k
        const distractors = [n, result, result * k]
        const correct = r.int(0, 2)
        ;[distractors[1], distractors[correct]] = [distractors[correct], distractors[1]]
        return {
          text: `计算 ${25 * n}÷25×${k}。正确的结果是多少？ A. ${distractors[0]}　B. ${distractors[1]}　C. ${distractors[2]}`,
          answer: `先算 ${25 * n}÷25＝${n}，再乘 ${k}，得 ${result}。选 ${'ABC'[correct]}。`,
          gradingAnswer: String(result),
        }
      }, ['S3']),
      variant('pair-quotients', '交错的乘除式可拆成两个整数商', r => {
        const a = r.int(3, 12)
        const b = r.int(2, 9)
        const d = r.int(31, 95)
        const k = r.int(3, 9)
        return calc(`${a * d}×${b * k}÷${d}÷${k}`, a * b, `(${a * d}÷${d})×(${b * k}÷${k})＝${a}×${b}`)
      }, ['S4a']),
      variant('multiply-first', '先移动乘号，再用整千除', r => {
        const n = r.int(21, 94)
        return calc(`${100 * n}÷8÷125×10`, n, `${100 * n}×10÷(8×125)＝${1000 * n}÷1000`)
      }, ['S4b']),
    ]),
  ],
} satisfies WorksheetLesson
