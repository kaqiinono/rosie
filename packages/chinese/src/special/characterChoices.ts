import { textbookStrokeNames } from '../utils/strokeName'
import type { SpecialBankData, SpecialQuestion } from './bank'

export type ChoicePool = { fixedStroke?: number; answers: string[]; distractors: string[] }
export type CharacterChoice = { options: string[]; correct: string; strokeNumber?: number }

// 同字的其他检字入口也不能用作干扰项，见 RADICALS.md。
const alternateRadicals: Record<string, string> = {
  同: '口', 市: '巾', 农: '丶', 次: '欠', 初: '刀', 年: '干', 哥: '口', 息: '心', 敌: '攵',
  名: '口', 句: '口', 哭: '口', 条: '木', 灭: '火', 拿: '手', 些: '二', 直: '目',
  季: '子', 事: '亅', 果: '丨', 现: '见', 观: '见', 夹: '大', 失: '大', 志: '心',
}
const variants = ['水氵', '手扌', '人亻', '言讠', '糸纟', '心忄⺗', '犬犭', '金钅', '食饣', '火灬', '口囗', '玉王', '月⺼', '衣衤']
const radicals = [...'氵冫扌亻彳讠纟忄犭钅饣木禾土口日月王艹宀广辶阝女火']
const strokes = ['横', '竖', '撇', '捺', '点', '提', '横折', '横钩', '竖钩', '竖弯钩', '横撇', '横折钩']

export function characterChoicePool(
  kind: 'radical' | 'stroke-order', char: string, profile?: SpecialBankData['chars'][number],
): ChoicePool | undefined {
  if (kind === 'radical') {
    const radical = profile?.radical?.trim()
    if (!radical || !/^\p{Script=Han}$/u.test(radical)) return
    const accepted = radical + (alternateRadicals[char] ?? '')
    const excluded = [...accepted]
      .map(value => variants.find(group => group.includes(value)) ?? value).join('')
    return { answers: [radical], distractors: radicals.filter(value => !excluded.includes(value)) }
  }
  const answers = textbookStrokeNames(char)
  if (!answers.length || answers.length !== profile?.strokeCount || answers.some(name => !name)) return
  return { answers, distractors: [...new Set([...answers, ...strokes])] }
}

// The reservation RPC compares the complete snapshot to resume unfinished work.
// Keep that snapshot stable and use the random attempt UUID to draw from its
// frozen lists. A new round gets a new ID, while retries and history keep theirs.
export function resolveCharacterChoice(question: SpecialQuestion, attemptId: string, preferredStrokes?: readonly number[]): SpecialQuestion {
  if (!question.choicePool) return question
  const { choicePool: { answers, distractors, fixedStroke }, ...prompt } = question
  const seed = attemptId.replaceAll('-', '')
  let offset = 0
  function draw(length: number) {
    const value = Number.parseInt(seed.slice(offset, offset + 4), 16)
    offset += 4
    return value % length
  }
  const saved = prompt.kind === 'stroke-order'
    ? (fixedStroke ? [fixedStroke] : preferredStrokes)?.filter(n => Number.isInteger(n) && n >= 1 && n <= answers.length) : undefined
  const index = saved?.length ? saved[draw(saved.length)] - 1 : draw(answers.length)
  const correct = answers[index]
  const pool = distractors.filter(value => value !== correct)
  const options: string[] = []
  for (let i = 0; i < 3; i++) options.push(pool.splice(draw(pool.length), 1)[0])
  options.splice(draw(4), 0, correct)
  const strokeNumber = prompt.kind === 'stroke-order' ? index + 1 : undefined
  return { ...prompt, choice: { options, correct, strokeNumber } }
}
