// 题面中的【】只标记原卷留空位置。选项、诗句均按原下标判分。
type Base = { unit: number; prompt: string; explanation: string }
export type Question = Base & (
  | { kind: 'pick'; options: string[]; correct: number; labels: '①' | 'A' }
  | { kind: 'line'; options: string[]; correct: number }
  | { kind: 'fill'; parts: string[]; blanks: string[] }
)

export function pick(unit: number, prompt: string, options: string[], explanation: string,
  correct = 0, labels: '①' | 'A' = '①'): Question {
  return { kind: 'pick', unit, prompt, options, correct, labels, explanation }
}

export function line(unit: number, prompt: string, options: string[], correct: number, explanation: string): Question {
  return { kind: 'line', unit, prompt, options, correct, explanation }
}

export function fill(unit: number, source: string, explanation: string): Question {
  const segments = source.split(/【([^】]+)】/)
  const parts = segments.filter((_, i) => i % 2 === 0)
  const blanks = segments.filter((_, i) => i % 2 === 1)
  return { kind: 'fill', unit, prompt: parts.join('____'), parts, blanks, explanation }
}
