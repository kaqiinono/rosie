import type { WordEntry } from '@rosie/core'
import { findPassage, findSentenceForWord } from './reading-data'

const passageCache = new WeakMap<WordEntry, string[]>()

export function adaptivePassageSentence(entry: WordEntry, used = 0): string | undefined {
  let sentences = passageCache.get(entry)
  if (!sentences) {
    const passage = findPassage(entry.stage, entry.unit, entry.lesson)
    const first = passage && findSentenceForWord(passage, entry)?.sentence
    const next = passage && first && findSentenceForWord(passage, entry, first)?.sentence
    sentences = first ? next ? [first, next] : [first] : []
    passageCache.set(entry, sentences)
  }
  return sentences.length ? sentences[used % sentences.length] : undefined
}
