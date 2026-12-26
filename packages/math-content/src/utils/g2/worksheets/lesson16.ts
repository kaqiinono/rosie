import { arithmeticLines, writtenPuzzle } from '../lesson16-arithmetic'
import { lessons, pretest, supplements, type Lesson16Source } from '../lesson16-sources'
import { homeworkMultiply } from '../lesson16-homework-multiply'
import { homeworkDivide } from '../lesson16-homework-divide'
import { extraHomework } from '../lesson16-homework-extra'
import { generatedExtraHomework } from './lesson16-homework-extra'
import { generatedHomework, originalAnswer, rowAnswers } from './lesson16-homework'
import { longArithmeticFigure } from './long-arithmetic-figure'
import { group, shuffled, variant, type WorksheetLesson, type WorksheetRandom } from './model'

// Each pair has a unique completion for the printed row widths, alignment and digit clues.
// In the two exclusion puzzles the third parameter is the digit forbidden in all empty cells.
type Seed = readonly [number, number, number?]
const seeds: Record<string, readonly Seed[]> = {
  P2: [[569,8],[749,7],[479,9],[659,6],[319,8]],
  P5: [[13,78],[13,79],[14,78],[14,79],[15,68],[16,67],[16,68],[16,69]],
  L1: [[30672,8],[37399,9],[79668,7],[40825,8],[18186,8],[46040,9]],
  L2: [[47,22],[19,53],[33,32],[13,77],[19,55],[49,22]],
  L3: [[44,82],[24,82],[23,62],[18,63],[12,95],[14,85]],
  L4: [[552,17],[245,18],[235,37],[521,19],[488,18],[596,12]],
  'L4-1': [[790,13],[182,59],[303,36],[891,17],[789,14],[295,35]],
  L5: [[452,25],[745,16],[818,16],[316,35],[417,27],[877,14]],
  L6: [[176,3],[168,3],[354,2],[182,3],[152,4],[453,2]],
  L7: [[367,9],[946,7],[374,6],[375,6],[595,2]],
  L8: [[7,49],[7,23],[9,25],[5,73],[3,68],[7,59],[4,47],[8,98]],
  L9: [[49382716,9],[86419753,9],[61728395,9],[24691358,9],[98765432,9]],
  L10: [[142857,2],[142857,3],[142857,4],[142857,5],[285714,2],[285714,3]],
  L11: [[54,54],[46,46],[86,86],[68,68],[58,58],[93,93]],
  L12: [[3,89],[8,78],[8,84],[8,36],[7,33],[5,99]],
  'L12-1': [[3,98],[6,95],[7,59],[7,84],[2,99],[9,85]],
  L13: [[93,104],[50,107],[85,103],[70,107],[77,107],[62,103]],
  L14: [[31,63],[44,72],[79,51],[21,82],[94,61],[46,42]],
  L15: [[56,19],[38,27],[36,28],[39,27],[58,18],[18,59]],
  L16: [[23,1209],[24,3109],[82,1104],[23,4309],[57,1109],[70,1108]],
  L17: [[12,9803],[12,9608],[12,9802],[12,9308],[12,9808],[12,9806]],
  L18: [[8,83],[9,92],[8,84],[9,98],[7,75],[4,47]],
  L19: [[9,89],[8,38]],
  L20: [[75,308],[75,508],[75,708]],
  S1: [[49,964,4],[82,432,2],[71,846,6],[77,792,9],[85,976,5],[90,992,8]],
  S2: [[264,225],[244,225],[258,238],[295,225],[283,229],[234,245]],
  S3: [[123,284,4],[121,186,2],[122,686,2],[107,295,3],[190,454,6],[314,233,2]],
  S4: [[147,643],[104,411],[120,438],[175,435],[171,144],[191,451]],
}
const sources = new Map([...pretest, ...lessons, ...supplements, ...homeworkMultiply, ...homeworkDivide, ...extraHomework].map(source => [source.id, source]))

function generated(s: Lesson16Source, r: WorksheetRandom) {
  const [a, b, banned] = r.pick(seeds[s.id])
  const multiply = s.op === '×'
  const lines = arithmeticLines(s.op, a, b, s.rem)
  const base = s.masks.split(' ')
  const alphabet = s.id === 'L7' || s.id === 'L19' ? '△○◇☆▽◎●▲◆★'
    : s.id === 'S4' ? '红橙黄绿青蓝紫黑白灰' : '春夏秋冬梅兰竹菊松柏'
  const names = shuffled([...alphabet], r)
  const symbols = new Map<string, string>()
  function symbol(d: string) {
    if (!symbols.has(d)) symbols.set(d, names[symbols.size])
    return symbols.get(d)!
  }
  // With a cyclic permutation, exposing the moved block determines the other block by multiplication.
  const shift = s.id === 'L10' ? (String(a) + a).indexOf(String(a * b)) : 0
  const masks = lines.map(({ digits }, i) => [...digits].map((d, j) => {
    if (d === '/') return '/'
    if (banned !== undefined) return d === String(banned) || (!multiply && i === lines.length - 1) ? d : '?'
    const c = base[i][j]
    // 乘数十位换成6或7后，补给积的个位以确定唯一解。原题十位为8，无需补给。
    if (s.id === 'P5' && i === lines.length - 1 && j === digits.length - 1) return d
    if (s.id === 'L10' && i === 0 && (shift <= 3 ? j < shift : j >= shift)) return d
    if (s.id === 'L20' && (c === 'A' || c === 'B')) return c
    return c === '?' ? '?' : /[0-9]/.test(c) ? d : symbol(d)
  }).join(''))
  let instruction = ''
  if (banned !== undefined) instruction = '空方框中都不能填' + banned + '。'
  if (s.id === 'L6') instruction = '竖式中' + [...lines.map(l => l.digits).join('')].sort().join('、') + '这七个数字各用一次。'
  if (s.id === 'L20') instruction = '标出的数字满足 A＜B。'
  if (symbols.size) instruction = '相同符号代表相同数字，不同符号代表不同数字。'
  if (s.id === 'L10') instruction += '将第一个因数的前' + shift + '位按原顺序移到末尾，就得到乘积。'
  if (!multiply && !s.rem && s.id !== 'L18') instruction += '这个除法恰好除尽。'
  const rows = rowAnswers(multiply, lines)
  const mapping = Array.from(symbols, ([d, c]) => c + '=' + d)
  let ask = '在方框内填入数字，使竖式成立。'
  let grading = rows.join('，')
  if (s.id === 'L7') { ask = '第一个三位乘数是多少？'; grading = String(a) }
  else if (s.symbols) {
    ask = Array.from(symbols.values()).join('、') + '各表示几？'
    grading = Array.from(symbols.keys()).join('、')
  } else if (s.id === 'L20') { ask = '除数与商的和是多少？'; grading = String(a + b) }
  else if (s.id === 'S3') { ask = '被除数是多少？'; grading = String(a * b) }
  else if (s.fields) { ask = '乘积是多少？'; grading = String(a * b) }
  else if (symbols.size) ask = '还原每个符号，补全竖式。'
  const answer = [...mapping, ...rows, ...(s.id === 'L20' ? ['除数与商的和=' + (a + b)] : [])].join('，')
  const verticalPuzzle = writtenPuzzle(s.op, lines, masks)
  if (s.symbols || s.fields) verticalPuzzle.readonly = true
  return { text: instruction + ask, answer, gradingAnswer: grading, verticalPuzzle, figure: longArithmeticFigure(verticalPuzzle), answerFigure: longArithmeticFigure(verticalPuzzle, true) }
}

function extraItem(id: string, label: string, key: string) {
  const source = sources.get(key)!
  return variant(id, label, r => generatedExtraHomework(source, r), [originalAnswer(source)])
}

// The first source supplies the generated template. Every listed source can be selected in bank mode.
function item(id: string, label: string, template: string, ...alsoMatches: string[]) {
  const s = sources.get(template)!
  return variant(id, label, r => template.startsWith('H') ? generatedHomework(s, r) : generated(s, r),
    [s, ...alsoMatches.map(key => sources.get(key)!)].map(originalAnswer))
}
export default {
  seq: 16, title: '乘除法数字谜',
  groups: [
    group('multiply', '乘法填框', [
      item('range-fill', '由积的范围和末位补全竖式', 'P2'),
      item('partial-widths', '由两行部分积的位数求积', 'P5'),
      item('carry', '从个位追踪进位', 'L1', 'H1'), item('short-parts', '两个两位部分积', 'L2'),
      item('length', '用部分积的位数试乘数', 'L3', 'H2'), item('units', '由两行部分积确定末位', 'L4'),
      item('two-digits', '从积的末两位倒推', 'L4-1'),
      item('middle-digits', '从部分积中间两位反推因数', 'L5', 'H4'), item('once', '给定数字各用一次', 'L6'),
      item('exclude', '禁用数字求积', 'S1'), item('all-completions', '找全两位数乘法竖式的所有解', 'H3'),
      extraItem('units-to-factor', '由个位确定乘数再逐列填框', 'H21'),
      extraItem('estimate-factor', '从最高位估计一位乘数', 'H22'),
      extraItem('free-carry', '任选一种进位补全长乘法', 'H23'),
      extraItem('partial-endings', '由两行末位和进位推因数', 'H24'),
      extraItem('tens-from-sum', '由积的十位倒推部分积', 'H25'),
      extraItem('missing-tens', '根据错位还原四位数乘三位数', 'H26'),
      extraItem('product-range', '用积的范围和末位求积', 'H27'),
      extraItem('missing-tens-choice', '乘数中间有零的多解竖式', 'H28'),
      extraItem('three-widths', '由三行部分积的位数求积', 'H29'),
      extraItem('factor-and-product', '同时求第一个因数与乘积', 'H31'),
      extraItem('shifted-hundreds', '根据两行部分积的百位求积', 'H32'),
      extraItem('three-parts', '交叉使用三个部分积的线索', 'H33'),
      extraItem('given-multiplicand', '已知被乘数补全两行部分积', 'H34'),
    ]),
    group('multiply-symbols', '乘法换数字', [
      item('shapes', '从图形还原三位乘数', 'L7'), item('partial-symbols', '在两行部分积中追踪汉字', 'L8'),
      item('repeated', '积的各位相同', 'L9'), item('rotation', '积与乘数的数位循环移动', 'L10'),
      item('square', '两位数的平方', 'L11'), item('mixed', '汉字与方框混排求积', 'S2'),
      item('square-parts', '从三个部分积的末位还原平方数的因数', 'H5'),
      item('repeated-product-digit', '从两个部分积求积中重复的数字', 'H6'),
      item('factor-from-product', '由已知积和相同的个位还原因数', 'H7', 'H9'),
      item('factor-from-repdigit', '积的各位与因数末位相同', 'H8'),
      item('reversed-digits', '积和因数的数字顺序相反', 'H10', 'H30'),
      extraItem('nonzero-square', '方框非零的三位数平方', 'H35'),
      extraItem('bounded-letters', '根据首位范围和重复字母求各位', 'H36'),
      extraItem('bounded-factor', '根据首位范围与积求三位数', 'H37'),
    ]),
    group('divide', '除法填框', [
      item('both-products', '根据两次乘积反推除数', 'L12', 'H11'),
      item('first-product', '由首个部分积确定除数', 'L12-1'), item('ends', '由两个末位反推商', 'L14', 'H13'),
      item('zero-remainder', '商中间有零且有余数', 'L13', 'H14'), item('remainder', '用位数和余数估计除数', 'L15'),
      item('dividend', '还原含零商和五位被除数', 'L16'), item('quotient', '用不同部分积的位数估商', 'L17'),
      item('ordered', '用数字大小关系求除数与商的和', 'L20'), item('exclude', '禁用数字求被除数', 'S3'),
      item('known-remainder', '用首个部分积和已知余数补全除法', 'H12'),
      item('hidden-remainder', '由两位余数和末次减法倒推', 'H15'),
      item('divisor-bound', '从余数的大小确定两位除数', 'H16'),
      item('skipped-place', '还原有余数的四位商及中间缺位', 'H17'),
    ]),
    group('divide-symbols', '除法换数字', [
      item('remainder-symbol', '用末次相减确定余数对应的字', 'L18'),
      item('square', '从除数的平方辨认图形', 'L19'), item('three-steps', '追踪三次乘减中的颜色字', 'S4'),
      item('symbol-divisor', '根据余数和最后一个部分积求各字母', 'H18'),
      item('compose-digits', '用相同的部分积推求字母组合数', 'H19'),
      item('three-symbol-steps', '从末次相减还原三次乘减的字母竖式', 'H20'),
    ]),
  ],
} satisfies WorksheetLesson
