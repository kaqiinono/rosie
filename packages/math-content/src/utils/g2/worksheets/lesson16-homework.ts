import { arithmeticLines, writtenPuzzle, type ArithmeticOp, type WorkLine } from '../lesson16-arithmetic'
import type { Lesson16Source } from '../lesson16-sources'
import { longArithmeticFigure } from './long-arithmetic-figure'
import { shuffled, type QuestionContent, type WorksheetRandom } from './model'

const ordinal = ['一', '二', '三', '四']

export function rowAnswers(multiply: boolean, lines: WorkLine[]) {
  return lines.flatMap(({ digits }, i) => {
    if (!multiply && i === 1) {
      const [divisor, dividend] = digits.split('/')
      return ['除数=' + divisor, '被除数=' + dividend]
    }
    const last = i === lines.length - 1
    const name = multiply ? (i === 0 ? '被乘数' : i === 1 ? '乘数' : last ? '积' : '第' + ordinal[i - 2] + '个部分积')
      : i === 0 ? '商' : last ? '余数' : (i % 2 === 0 ? '第' + ordinal[i / 2 - 1] + '次减去' : '第' + ordinal[(i - 3) / 2 + 1] + '次参与除法的数')
    return [name + '=' + digits]
  })
}

export function originalAnswer(s: Lesson16Source) {
  const lines = arithmeticLines(s.op, s.a, s.b, s.rem)
  const values = new Map<string, string>()
  s.masks.split(' ').forEach((mask, i) => [...mask].forEach((c, j) => {
    if (!/[0-9?/]/.test(c)) values.set(c, lines[i].digits[j])
  }))
  const rows = rowAnswers(s.op === '×', lines)
  const answer = s.otherFactorPairs?.length ? [rows, ...s.otherFactorPairs.map(([a, b]) =>
    rowAnswers(true, arithmeticLines('×', a, b)))].map((group, i) => '第' + ordinal[i] + '组：' + group.join('，')).join('。')
    : [...Array.from(values, ([c, d]) => c + '=' + d), ...rows,
      ...(s.fields ?? []).filter(([label]) => !values.has(label)).map(([label, value]) => label + '=' + value)].join('，')
  return { id: s.id, answer: s.alternatives
    ? answer + '。其他填法还有' + s.alternatives.map(([a, b]) => a + '×' + b + '＝' + a * b).join('、')
    : answer }
}

type Seed = readonly [number, number, number?]
type Pair = readonly [number, number]
type Mask = (lines: WorkLine[]) => string[]
type Ask = 'rows' | 'all-symbols' | 'repeated-digit' | 'factor' | 'compose' | 'symbols-and-rows'
const symbolRule = '相同字母表示相同数字，不同字母表示不同数字。'
const rowQuestion = '在方框内填入数字，使竖式成立。'

// Each # exposes the new seed's digit. Each letter represents the digit in its
// position, so generated copies preserve equalities across rows after renaming.
function question(op: ArithmeticOp, [a, b, rem]: Seed, r: WorksheetRandom, mask: Mask, ask: Ask): QuestionContent {
  const lines = arithmeticLines(op, a, b, rem)
  const names = shuffled([...'ABCDEFGHIJ'], r)
  const byDigit = new Map<string, string>()
  const pattern = mask(lines)
  const masks = pattern.map((line, i) => [...line].map((c, j) => {
    if (c === '?' || c === '/') return c
    const digit = lines[i].digits[j]
    if (/[0-9#]/.test(c)) return digit
    if (!byDigit.has(digit)) byDigit.set(digit, names[byDigit.size])
    return byDigit.get(digit)!
  }).join(''))
  const verticalPuzzle = writtenPuzzle(op, lines, masks)
  if (ask !== 'rows' && ask !== 'symbols-and-rows') verticalPuzzle.readonly = true
  const figure = longArithmeticFigure(verticalPuzzle)
  const rows = rowAnswers(op === '×', lines)
  const pairs = [...byDigit].sort((a, b) => a[1].localeCompare(b[1]))
  const symbolAnswers = pairs.map(([digit, name]) => name + '=' + digit)
  let askText = rowQuestion
  let grading = rows
  if (ask === 'all-symbols') {
    askText = pairs.map(([, name]) => name).join('、') + '分别是几？'
    grading = symbolAnswers
  } else if (ask === 'repeated-digit') {
    const digit = lines[lines.length - 1].digits[0]
    askText = '积中重复的字母' + byDigit.get(digit) + '表示几？'
    grading = [digit]
  } else if (ask === 'factor') {
    askText = '还原第一个因数' + masks[0] + '，它是多少？'
    grading = [String(a)]
  } else if (ask === 'compose') {
    const ordered = shuffled(pairs, r)
    askText = '这些字母组成的四位数' + ordered.map(([, name]) => name).join('') + '是多少？'
    grading = [ordered.map(([digit]) => digit).join('')]
  } else if (ask === 'symbols-and-rows') {
    askText = '找出每个字母代表的数字，补全竖式。'
    grading = [...symbolAnswers, ...rows]
  }
  return { text: (byDigit.size ? symbolRule : '') + askText, figure, verticalPuzzle, answerFigure: longArithmeticFigure(verticalPuzzle, true),
    answer: [...symbolAnswers, ...rows, ...(ask === 'compose' ? ['所求四位数=' + grading[0]] : [])].join('，'),
    gradingAnswer: grading.join('，') }
}

const originalMask = (s: Lesson16Source): Mask => () => s.masks.split(' ')
const letters = (s: string) => s.replace(/\d/g, 'X')
const clues = (s: string) => s.replace(/\d/g, '#')

// The clue positions in H3 admit exactly these two completions for each pair.
// Both printed grids have identical givens. Print the partial products for both.
const doubleSolutions: readonly (readonly [Pair, Pair])[] = [
  [[14, 88], [64, 83]], [[26, 87], [76, 82]], [[35, 69], [55, 27]],
  [[44, 43], [64, 93]], [[55, 59], [95, 55]], [[64, 78], [74, 28]],
]

function bothSolutions(s: Lesson16Source, r: WorksheetRandom): QuestionContent {
  const pairs = r.pick(doubleSolutions)
  const groups = pairs.map(([a, b], i) => rowAnswers(true, arithmeticLines('×', a, b))
    .map(row => '第' + ordinal[i] + '组' + row))
  const lines = arithmeticLines('×', ...pairs[0])
  const masks = s.masks.split(' ').map((line, i) =>
    [...line].map((c, j) => c === '?' ? c : lines[i].digits[j]).join(''))
  const spec = writtenPuzzle('×', lines, masks, [arithmeticLines('×', ...pairs[1])])
  const answer = groups.flat().join('，')
  return { text: '补全两个竖式，找出所有不同的填法。两组答案的顺序不限。',
    answer, gradingAnswer: answer, verticalPuzzle: spec, figure: longArithmeticFigure(spec), answerFigure: longArithmeticFigure(spec, true) }
}

// The printed clues, shifted row widths and symbol equalities determine the
// requested values for these seeds. H7 and H9 use the same units-digit test.
const seeds: Record<string, readonly Seed[]> = {
  H5: [[349, 349], [479, 479], [589, 589], [683, 683], [759, 759], [837, 837], [867, 867]],
  H6: [[6, 37], [6, 74], [9, 37]],
  H7: [[142857, 7], [2857, 7], [42857, 7], [45679, 9], [345679, 9], [2345679, 9]],
  H8: [[74, 6], [79365, 7]],
  H10: [[2178, 4], [21978, 4], [1089, 9], [10989, 9]],
  H12: [[7, 55, 5], [7, 87, 3], [8, 75, 6], [9, 48, 8], [9, 68, 8], [9, 85, 4]],
  H15: [[12, 87, 10], [14, 74, 12], [16, 63, 11], [16, 65, 15], [24, 41, 20], [49, 21, 48]],
  H17: [[12, 9106, 4], [13, 8304, 5], [13, 9507, 7], [14, 9406, 8], [16, 8304, 9], [23, 7403, 2]],
  H18: [[40, 41], [90, 91]],
  H19: [[37, 333], [37, 999]],
  H20: [[12, 176], [14, 687], [17, 124], [19, 496], [25, 375], [34, 182], [43, 142], [59, 121]],
}

export function generatedHomework(s: Lesson16Source, r: WorksheetRandom): QuestionContent {
  if (s.id === 'H3') return bothSolutions(s, r)
  if (s.id === 'H16') {
    // Remainder 98 forces divisor 99. Every two-digit partial product forces a 1 in the quotient.
    const quotient = Number('1'.repeat(r.int(2, 4)))
    return question('÷', [99, quotient, 98], r, lines => lines.map(({ digits }, i) =>
      i === lines.length - 1 ? clues(digits) : digits.replace(/\d/g, '?')), 'rows')
  }
  const seed = r.pick(seeds[s.id])
  switch (s.id) {
    case 'H6': return question('×', seed, r, lines => lines.map(l => letters(l.digits)), 'repeated-digit')
    case 'H7': return question('×', seed, r, lines => lines.map((l, i) => i === 2 ? clues(l.digits) : letters(l.digits)), 'factor')
    case 'H8': case 'H10':
      return question('×', seed, r, lines => lines.map((l, i) => i === 1 ? clues(l.digits) : letters(l.digits)),
        s.id === 'H8' ? 'factor' : 'all-symbols')
    case 'H5': return question('×', seed, r, originalMask(s), 'all-symbols')
    case 'H18': return question('÷', seed, r, lines => lines.map(l => letters(l.digits)), 'all-symbols')
    case 'H19': return question('÷', seed, r, lines => lines.map((l, i) =>
      i === lines.length - 1 ? clues(l.digits) : letters(l.digits)), 'compose')
    case 'H20': return question('÷', seed, r, lines => lines.map((l, i) =>
      i === 1 ? '#' + letters(l.digits.slice(1)) : letters(l.digits)), 'symbols-and-rows')
    default: return question('÷', seed, r, originalMask(s), 'rows')
  }
}
