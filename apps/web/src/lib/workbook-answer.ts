// 作答保留原有标点、缩进和换行。转录允许保留字母及数字，送评仍只用中文。
export const workbookAnswerLimit = 100
const characters = /^[\p{Script=Han}，。！？、：；“”‘’…—·（）《》〈〉【】「」『』～,.!?:;()"' \t\r\n　-]+$/u

export function validWorkbookAnswer(text: string, transcription = false) {
  if (text.length > workbookAnswerLimit || !text.trim()) return false
  return characters.test(transcription ? text.replace(/[a-zA-Z0-9]/g, ' ') : text)
}
