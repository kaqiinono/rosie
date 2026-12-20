import { arithmeticLines, writtenPuzzle } from '../lesson16-arithmetic'
import type { Lesson16Source } from '../lesson16-sources'
import { originalAnswer } from './lesson16-homework'
import { longArithmeticFigure } from './long-arithmetic-figure'
import type { QuestionContent, WorksheetRandom } from './model'

type Pair = [number, number]

// The original mask determines which positions reveal digits from each new multiplication.
const seeds: Record<string, Pair[]> = {
  H21: [[108303, 7], [131301, 7], [166744, 3], [213744, 3], [260744, 3]],
  H22: [[346, 9], [605, 7], [697, 3], [788, 8], [841, 9], [972, 7]],
  H24: [[31, 65], [45, 35], [58, 35], [69, 85], [82, 85], [94, 85]],
  H25: [[61, 17], [72, 18], [81, 14], [86, 13], [92, 12], [97, 14]],
  H26: [[2111, 507], [3111, 905], [4138, 907], [5136, 207], [7288, 207], [9429, 703]],
  H27: [[242, 6], [383, 8], [493, 9], [658, 6], [793, 6], [941, 6]],
  H29: [[12, 928], [12, 938], [12, 958], [12, 978], [12, 982], [12, 986]],
  H31: [[35886, 7], [50172, 7], [64457, 7], [78743, 7], [93029, 7]],
  H32: [[204, 907], [287, 807], [392, 607], [484, 805], [617, 805], [716, 709]],
  H33: [[213, 852], [286, 442], [343, 852], [388, 862], [433, 872], [478, 892]],
  H34: [[157, 39], [214, 16], [261, 27], [319, 25], [371, 24], [542, 17]],
  H35: [[439, 439], [537, 537], [623, 623], [694, 694], [823, 823], [869, 869]],
  H36: [[564, 89], [582, 59], [673, 39], [682, 89], [782, 59], [891, 39]],
  H37: [[372, 91], [479, 61], [572, 31], [647, 51], [736, 21], [892, 61]],
}

export function generatedExtraHomework(s: Lesson16Source, r: WorksheetRandom): QuestionContent {
  // H23 changes only the leading digit. H28 keeps the last digit coprime to 10,
  // so the same five even tens digits still give every possible completion.
  const delta = s.id === 'H23' ? (r.int(2, 8) - 9) * 100000 : s.id === 'H28' ? r.pick([2, 6, 8]) : 0
  const [a, b] = s.alternatives ? [s.a + delta, s.b] : r.pick(seeds[s.id])
  const alternatives = s.alternatives?.map<Pair>(([x, y]) => [x + delta, y])
  const lines = arithmeticLines('×', a, b)
  const masks = s.masks.split(' ').map((mask, i) =>
    [...mask].map((c, j) => /\d/.test(c) ? lines[i].digits[j] : c).join(''))
  const verticalPuzzle = writtenPuzzle('×', lines, masks,
    alternatives?.map(([x, y]) => arithmeticLines('×', x, y)), 'any')
  const fields = s.fields?.map<[string, number]>(([label]) => [label, label === '乘积' ? a * b : a])
  const symbols = [...(s.symbols ?? '')].map((letter, i) => letter + '=' + String(a)[i])
  if (fields || symbols.length) verticalPuzzle.readonly = true
  const { answer } = originalAnswer({ ...s, a, b, alternatives, fields, masks: masks.join(' ') })
  const gradingAnswer = fields ? fields.map(([label, n]) => label + '=' + n).join('，')
    : symbols.length ? symbols.join('，') : answer
  return {
    text: s.text ?? '在方框内填入合适的数字，使乘法竖式成立。',
    answer, gradingAnswer, verticalPuzzle,
    figure: longArithmeticFigure(verticalPuzzle), answerFigure: longArithmeticFigure(verticalPuzzle, true),
  }
}
