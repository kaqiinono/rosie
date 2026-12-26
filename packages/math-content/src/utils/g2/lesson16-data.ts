import type { Problem, ProblemSet } from '@rosie/core'
import { makeVerticalPuzzleChecker } from '@rosie/math-kit/utils/vertical-digit-puzzle'
import { arithmeticLines, writtenPuzzle } from './lesson16-arithmetic'
import { homeworkMultiply } from './lesson16-homework-multiply'
import { homeworkDivide } from './lesson16-homework-divide'
import { extraHomework } from './lesson16-homework-extra'
import { lesson16OriginalFigure } from './lesson16-original-figure'
import { lessons, pretest, supplements, type Lesson16Source } from './lesson16-sources'

export const LESSON_TIP = '乘法从末位和部分积的位数入手。除法先把每个乘积对准商的那一位，再检查余数。'
export const PROBLEM_TYPES = [
  { tag: 'multiply', label: '乘法填框', icon: '✖️', desc: '利用末位、进位和错位相加补出部分积' },
  { tag: 'multiply-symbols', label: '乘法换数字', icon: '🔠', desc: '根据同字同数、异字异数还原算式' },
  { tag: 'divide', label: '除法填框', icon: '➗', desc: '根据试商、余数与落位还原除法' },
  { tag: 'divide-symbols', label: '除法换数字', icon: '🔎', desc: '在乘、减、落位中追踪同一个符号' },
] as const
export const TAG_STYLE: Record<string, string> = {
  multiply: 'bg-teal-100 text-teal-800', 'multiply-symbols': 'bg-amber-100 text-amber-800',
  divide: 'bg-sky-100 text-sky-800', 'divide-symbols': 'bg-violet-100 text-violet-800',
}
function makeProblem(s: Lesson16Source): Problem {
  const product = s.op === '×'
  const lines = arithmeticLines(s.op, s.a, s.b, s.rem)
  const masks = s.masks.split(' ')
  const pairs = s.alternatives ?? s.otherFactorPairs
  const puzzle = writtenPuzzle(s.op, lines, masks, pairs?.map(([a, b]) => arithmeticLines('×', a, b)),
    s.alternatives ? 'any' : 'all')
  const values = new Map<string, number>()
  masks.forEach((mask, i) => [...mask].forEach((symbol, j) => {
    if (!/[0-9?/]/.test(symbol)) values.set(symbol, Number(lines[i].digits[j]))
  }))
  const fields = s.fields ?? (s.symbols ? [...s.symbols].map((c): [string, number] => [c, values.get(c)!]) : [])
  const tag = (product ? 'multiply' : 'divide') + (values.size && s.id !== 'L20' ? '-symbols' : '')
  const label = s.id.startsWith('P') ? '第13次课前测第' + s.id.slice(1) + '题' :
    s.id.startsWith('H') ? '练习' + s.id.slice(1) : s.id.startsWith('S') ? '附加题' + s.id.slice(1) :
    s.id.endsWith('-1') ? '例题' + s.id.slice(1, -2) + ' · 练一练' : '例题' + s.id.slice(1)
  const n = s.a * s.b + (s.rem ?? 0)
  const steps = product
    ? (s.b < 10 ? '' : '从个位起，各行部分积依次为' + lines.slice(2, -1).map(l => l.digits).join('、') + '。')
    : '各次相减依次为' + lines.slice(2, -1).filter((_, i) => i % 2 === 0).map((part, i) => {
        const before = i === 0 ? Math.floor(n / 10 ** part.shift) : Number(lines[2 * i + 1].digits)
        return before + '－' + part.digits + '＝' + (before - Number(part.digits))
      }).join('，') + '。'
  const equation = product ? s.a + '×' + s.b + '＝' + n : n + '÷' + s.a + '＝' + s.b + (s.rem ? '余' + s.rem : '')
  const hints = Array.isArray(s.hint) ? s.hint : [s.hint]
  const analysis = s.otherFactorPairs?.length ? hints : [...hints, ...(steps ? [steps] : []),
    ...(values.size ? [Array.from(values, ([key, value]) => key + '＝' + value).join('，') + '。'] : []),
    equation + '。' + (s.id === 'L20' ? '除数与商的和是75＋908＝983。' : ''),
  ]
  if (s.alternatives) analysis.push('其他填法还有' + s.alternatives.map(([a, b]) => a + '×' + b + '＝' + a * b).join('、') + '。')
  if (fields.length) puzzle.readonly = true
  const figureNode = lesson16OriginalFigure(s.id, label)
  return {
    id: '2-16-' + s.id, title: label + ' · ' + s.title, tag, tagLabel: PROBLEM_TYPES.find(t => t.tag === tag)!.label,
    type: 'none', difficulty: s.level, analysis,
    text: s.text ?? (s.symbols ? '相同汉字同数，不同汉字异数。' + [...s.symbols].map(c => '“' + c + '”').join('、') + '分别代表什么数字？' :
      '在方框内填入合适的数字，使' + (product ? '乘法' : '除法') + '竖式成立。'),
    verticalPuzzle: puzzle,
    ...(figureNode && { figureNode, requiresFigure: true }),
    finalQ: fields[0]?.[0] ?? (s.otherFactorPairs?.length ? '一组解的积' : product ? '积' : '被除数'),
    finalAns: fields[0]?.[1] ?? n, finalUnit: '',
    ...(fields.length > 1 && { additionalQuestions: fields.slice(1).map(([finalQ, finalAns]) => ({ finalQ, finalAns, finalUnit: '' })) }),
    ...(s.otherFactorPairs?.length && { additionalQuestions: s.otherFactorPairs.map(([a, b]) =>
      ({ finalQ: '另一组解的积', finalAns: a * b, finalUnit: '' })) }),
    ...(!puzzle.readonly && { checkAnswer: makeVerticalPuzzleChecker(puzzle, s.otherFactorPairs?.length
      ? '两组竖式都要成立，并且填法不能重复。' : '检查方框的数字，并对齐每一行的数位。') }),
  }
}
export const PROBLEMS: ProblemSet = {
  pretest: pretest.map(makeProblem), lesson: lessons.map(makeProblem),
  homework: [...homeworkMultiply, ...homeworkDivide, ...extraHomework].map(makeProblem),
  workbook: [], supplement: supplements.map(makeProblem),
}
