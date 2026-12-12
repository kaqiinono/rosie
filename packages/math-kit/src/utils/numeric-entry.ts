// Keep partial input such as "-" and "0." editable, but never grade it as a number.
export function isNumberDraft(value: string) {
  return /^-?\d*(?:\.\d*)?$/.test(value)
}

export function isCompleteNumber(value: string) {
  return /^-?(?:\d+|\d*\.\d+)$/.test(value) && Number.isFinite(Number(value))
}

export function isNumericAnswerComplete(answer: string, count: number) {
  const parts = answer.split('|')
  return parts.length === count && parts.every(isCompleteNumber)
}
