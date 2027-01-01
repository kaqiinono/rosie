import type { EnglishPlanExtraQuestion, WordEntry } from '@rosie/core'
import { acceptedSpellings, normalizeSpelling } from '../utils/spellingAnswers'
import { shuffle } from '../utils/seededShuffle'
import { getWordFormCandidates, type WordFormCandidate } from '../utils/word-forms'

type Extension = Extract<EnglishPlanExtraQuestion, { type: 'F' }>
type Stem = Pick<Extension, 'prompt' | 'answer' | 'clue'> & { formTypes: WordFormCandidate['formTypes'] }
const cache = new WeakMap<WordEntry, { stems: Stem[]; forms: Set<string> }>()

function exampleMaterial(entry: WordEntry) {
  const cached = cache.get(entry)
  if (cached) return cached
  const stems: Stem[] = []
  const forms = new Map<string, WordFormCandidate['formTypes']>()
  if (entry.example?.trim()) {
    for (const form of getWordFormCandidates(entry)) forms.set(normalizeSpelling(form.text, true), form.formTypes)
    for (const alias of acceptedSpellings(entry)) {
      const key = normalizeSpelling(alias, true)
      if (!forms.has(key) && !/[()]/.test(key)) forms.set(key, [])
    }
    const pattern = [...forms.keys()].filter(value => /[a-z]/i.test(value)).sort((a, b) => b.length - a.length)
      .map(value => value.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace(/'/g, "['‘’]").replace(/ /g, '\\s+')).join('|')
    if (pattern) {
      const matcher = new RegExp("(?<![\\p{L}\\p{N}])(?<![\\p{L}]['’-])(?:" + pattern +
        ")(?![\\p{L}\\p{N}]|['’-][\\p{L}])", entry.caseSensitiveSpelling ? 'gu' : 'giu')
      const clue = [entry.chineseDef, entry.explanation].map(value => value?.trim())
        .find(value => value && !value.match(matcher))
      for (const sentence of entry.example.trim().split(/[\r\n]+|(?<=[.!?])\s+/)) {
        const [first] = sentence.matchAll(matcher)
        if (!first) continue
        const answer = first[0]
        const key = normalizeSpelling(answer, entry.caseSensitiveSpelling)
        const prompt = sentence.trim().replace(matcher, text =>
          normalizeSpelling(text, entry.caseSensitiveSpelling) === key ? '______' : text)
        const formTypes = [...forms].find(([text]) => normalizeSpelling(text, entry.caseSensitiveSpelling) === key)?.[1] ?? []
        stems.push({ prompt, answer, clue, formTypes })
      }
    }
  }
  const result = { stems, forms: new Set([...forms.keys()].map(form => normalizeSpelling(form))) }
  cache.set(entry, result)
  return result
}

export function hasExampleQuestion(entry: WordEntry) {
  return exampleMaterial(entry).stems.length > 0
}

/** Freeze the sentence, its actual surface form, and the shuffled choices together. */
export function createExampleQuestionPicker(vocabulary: WordEntry[], seed: number) {
  const byStage = new Map<string | undefined, WordEntry[]>()
  for (const word of shuffle(vocabulary, seed)) {
    const peers = byStage.get(word.stage) ?? []
    peers.push(word)
    byStage.set(word.stage, peers)
  }
  return (entry: WordEntry, index: number, sentenceIndex?: number): Extension | undefined => {
    const { stems, forms } = exampleMaterial(entry)
    if (!stems.length) return
    const { prompt, answer, clue, formTypes } = sentenceIndex == null
      ? shuffle(stems, seed + index)[0] : stems[sentenceIndex % stems.length]
    const options = [answer]
    const excluded = new Set(forms)
    function addOption(text?: string) {
      if (!text || options.length >= 3) return
      const key = normalizeSpelling(text)
      if (!key || excluded.has(key)) return
      excluded.add(key)
      options.push(/^[A-Z]/.test(answer) ? text[0].toUpperCase() + text.slice(1) : text)
    }
    const peers = byStage.get(entry.stage) ?? []
    for (let i = 0; i < peers.length && options.length < 3; i++) {
      const peer = peers[(index + i) % peers.length]
      if (peer === entry || (entry.headwordId && peer.headwordId === entry.headwordId) ||
        (entry.practiceSenseId && peer.practiceSenseId === entry.practiceSenseId)) continue
      const aliases = acceptedSpellings(peer).filter(alias => !/[()]/.test(alias))
      if (aliases.some(alias => forms.has(normalizeSpelling(alias)))) continue
      const inflected = formTypes.flatMap(type => peer.wordForms?.[type] ?? [])
      addOption(inflected[0] ?? aliases[0])
    }
    // A one-word lesson can still use its example. Prefer words from that sentence
    // before using common vocabulary for a very short sentence such as “Run!”.
    for (const token of (prompt.match(/[a-z]+(?:['’-][a-z]+)*/gi) ?? [])) addOption(token)
    for (const token of ['window', 'carry', 'quiet', 'often']) addOption(token)
    return { type: 'F', prompt, answer, ...(clue ? { clue } : {}), options: shuffle(options, seed + index + 1) }
  }
}
