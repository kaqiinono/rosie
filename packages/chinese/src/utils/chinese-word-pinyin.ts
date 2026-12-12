/** 每个汉字一格。儿化词的「儿」保留写字格，与前一字合读，不单独标音。 */
export function alignWordPinyin(word: string, pinyin: string): string[] | null {
  if (!/^[\u3400-\u9fff]+$/.test(word)) return null
  const syllables = pinyin.normalize('NFC').trim().split(/\s+/)
  const slots: string[] = []
  for (const syllable of syllables) {
    if (!/^[a-zāáǎàēéěèīíǐìōóǒòūúǔùüǖǘǚǜ]+$/i.test(syllable)) return null
    slots.push(syllable)
    if (/r$/i.test(syllable) && !/^[eēéěè]r$/i.test(syllable)) {
      if (word[slots.length] !== '儿') return null
      slots.push('')
    }
  }
  return slots.length === word.length ? slots : null
}
