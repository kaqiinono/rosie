import type { QuestionContent } from './model'

export type ExtraAnswerField = {
  label: string
  expected: string
  kind: 'number' | 'choice' | 'sequence' | 'set'
  unit?: string
}

const NUMBER = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)'
const UNITS = '平方厘米|平方分米|平方米|厘米|分米|毫米|千米|公里|千克|公斤|分钟|小时|元钱|种金额|个数|cm²|cm|kg|个|只|人|条|枚|本|袋|箱|筐|盒|棵|株|张|辆|间|次|道|页|根|段|份|件|颗|架|盘|支|朵|块|盏|排|位|种|双|对|杯|串|列|步|楼|层|天|周|秒|米|克|吨|元|角|分|倍|岁|节|笔|圆|度|°|%'
const scalar = new RegExp(`^(${NUMBER})(${UNITS})?$`, 'u')
const plainNumber = new RegExp(`^${NUMBER}$`, 'u')
const trailingUnit = new RegExp(`(${UNITS})$`, 'u')
const labeled = new RegExp(`^([\\p{Script=Han}A-Za-z][\\p{Script=Han}A-Za-z0-9 ]{0,14}?)\\s*(?:是|为|=|:)?\\s*(${NUMBER})\\s*(${UNITS})?$`, 'u')
const numberList = new RegExp(`^${NUMBER}(?:[、,和及 ]+${NUMBER})+(?:${UNITS})?$`, 'u')
const figureChoice = /^([A-Z0-9]+(?:[、,和及 ]+[A-Z0-9]+)*)(?:号|面|图|块)?$/u
const qualitative = /^(能|不能|是|不是|对|不对|正确|错误|可以|不可以|够|不够|相等|一样|不相等|一样大|不一样大|大于|小于|等于|[<>=])$/u

function clean(value: string) {
  return value.normalize('NFKC').replace(/−/g, '-').replace(/[。；;，,\s]+$/u, '').trim()
}

function numberField(value: string, label = '答案'): ExtraAnswerField | null {
  const match = scalar.exec(value.replace(/\s/g, ''))
  if (!match) return null
  return { kind: 'number', label: match[2] ? `${label}（${match[2]}）` : label, expected: match[1], unit: match[2] }
}

function makeField(value: string, label: string): ExtraAnswerField | null {
  const number = numberField(value, label)
  if (number) return number
  if (qualitative.test(value)) return { kind: 'choice', label, expected: value }
  const named = labeled.exec(value)
  if (named) return numberField(named[2] + (named[3] ?? ''), named[1].trim())
  return null
}

// Only use answer forms with an unambiguous representation. Explanations and drawings use self-review.
export function buildExtraAnswerFields({ text, answer, answerFigure, gradingAnswer, verticalPuzzle }: QuestionContent): ExtraAnswerField[] {
  if (answerFigure && !(verticalPuzzle?.readonly && gradingAnswer)) return []
  if (/为什么|(?:说明|写出)(?:你的)?(?:理由|思路|原因)|说明(?:它|这样)|解释|证明|举例|反例|(?:请|再|并|试着|分别)画|画出|画一[个条幅张]|把.+画成|(?:怎样|怎么)(?:拼|剪|画|折|摆|分割)|(?:请|并)写出(?:算式|过程|方法)/u.test(text)) return []

  const explicitAnswer = gradingAnswer ?? answer.split(/(?:^|\n)答[：:]/u).at(-1) ?? answer
  const value = clean(explicitAnswer).replace(/^依次(?:为|是)\s*/u, '')
  const chooseFigures = /哪(?:一|几)?(?:[个些幅张块种面号]|一面)|哪个|哪两个|哪些|几号/u.test(text)
  if (chooseFigures) {
    const choice = figureChoice.exec(value.toUpperCase())
    if (choice && (/[A-Z]/.test(choice[1]) || /(?:号|面|图)$/.test(value))) {
      return [{ kind: 'set', label: '编号或字母', expected: choice[1] }]
    }
  }
  const single = makeField(value, '答案')
  if (single) return [single]
  if (numberList.test(value)) {
    const unit = trailingUnit.exec(value)?.[1]
    const ordered = !/哪些|哪几|分别是哪些|列出所有|写出所有|可能是哪些/u.test(text)
    return [{ kind: ordered ? 'sequence' : 'set', label: ordered ? '按顺序填写' : '填写所有答案', expected: value, unit }]
  }
  const parts = value.split(/[，,；;。\n]+/u).map(clean).filter(Boolean)
  if (parts.length > 1) {
    const fields = parts.map((part, index) => makeField(part, `第 ${index + 1} 空`))
    if (fields.every(field => field !== null)) return fields
  }
  // Some reference answers start with the actual result and then give a derivation.
  const first = numberField(clean(parts[0] ?? ''))
  if (first && parts.length > 1 && !/[?？].+[?？]/u.test(text) && /^(?:因为|若|每种|计算|例如|理由|验算)/u.test(parts[1])) return [first]
  return []
}

function normalizedChoice(value: string) {
  const cleanValue = clean(value).replace(/\s/g, '').toUpperCase()
  if (['对', '正确', '√', '✓'].includes(cleanValue)) return '对'
  if (['错', '错误', '不对', '×', '✗'].includes(cleanValue)) return '错'
  if (['能', '可以'].includes(cleanValue)) return '能'
  if (['不能', '不可以'].includes(cleanValue)) return '不能'
  return cleanValue
}

function stripUnit(value: string, unit: string | undefined) {
  const normalizedUnit = unit?.normalize('NFKC')
  return normalizedUnit && value.endsWith(normalizedUnit) ? value.slice(0, -normalizedUnit.length) : value
}

function listItems(value: string, field: ExtraAnswerField) {
  const cleanValue = clean(value).toUpperCase().replace(/第(?=\d)/g, '')
  const tokens = cleanValue.split(/[、,;和及\s]+/u).filter(Boolean)
  return tokens.map(token => {
    const item = stripUnit(token, field.unit).replace(/([A-Z0-9])(?:号|面|图|块)$/u, '$1')
    return plainNumber.test(item) ? String(Number(item)) : item
  })
}

export function gradeExtraAnswers(fields: readonly ExtraAnswerField[], answers: readonly string[]) {
  if (!fields.length || fields.length !== answers.length) return false
  return fields.every((field, index) => {
    const value = clean(answers[index])
    if (!value) return false
    if (field.kind === 'choice') return normalizedChoice(value) === normalizedChoice(field.expected)
    if (field.kind === 'number') {
      const digits = stripUnit(value.replace(/\s/g, ''), field.unit)
      return plainNumber.test(digits) && Number(digits) === Number(field.expected)
    }
    const actual = listItems(value, field)
    const expected = listItems(field.expected, field)
    if (field.kind === 'set') {
      actual.sort()
      expected.sort()
    }
    return actual.length === expected.length && actual.every((item, i) => item === expected[i])
  })
}
