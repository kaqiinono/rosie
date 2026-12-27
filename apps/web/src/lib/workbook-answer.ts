// 作答保留原有标点、缩进和换行。转录允许保留字母及数字，送评仍只用中文。
export const workbookAnswerLimit = 100
const characters = /^[\p{Script=Han}，。！？、：；“”‘’…—·（）《》〈〉【】「」『』～,.!?:;()"' \t\r\n　-]+$/u

export function validWorkbookAnswer(text: string, transcription = false) {
  if (text.length > workbookAnswerLimit || !text.trim()) return false
  return characters.test(transcription ? text.replace(/[a-zA-Z0-9]/g, ' ') : text)
}

// 分区题共用 sentence 字段。只给需要写句子的语文分区加写字板，保留原题号与原卷操作。
// 键为综合练习页码，值为该页从 0 开始的 regions 下标。
const sentenceRegions: Record<number, number[]> = {
  2: [5], 3: [5], 4: [5], 5: [6], 7: [5], 8: [4], 10: [4], 11: [5], 12: [5],
  14: [4], 15: [5, 6], 16: [5], 17: [4, 5], 18: [5], 19: [4, 5], 20: [5],
  21: [5], 22: [3], 23: [4, 5], 24: [6], 26: [6],
}

export function isSentenceRegion(pageKey: string, index: number) {
  const page = /^g2a-cn-(\d+)$/.exec(pageKey)
  return !!page && !!sentenceRegions[Number(page[1])]?.includes(index)
}
