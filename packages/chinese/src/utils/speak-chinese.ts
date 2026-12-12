import { chiLeReading } from './g2a/poems'

/** Speak Chinese text using the browser speechSynthesis API. */
export function speakChinese(text: string, rate = 0.9): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
  // 仅调整语音合成的输入，保留显示和默写的教材用字。
  const { phrase, char, modern } = chiLeReading
  const utt = new SpeechSynthesisUtterance(text.replaceAll(phrase, phrase.replace(char, modern)))
  utt.lang = 'zh-CN'
  utt.rate = rate
  window.speechSynthesis.speak(utt)
}
