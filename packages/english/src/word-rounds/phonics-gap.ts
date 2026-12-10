import { getPhonicsChunks, type PhonicsChunk, type PhonicsClass } from '../utils/phonics'
import { phonicsRulesByInitial } from '../utils/phonics-rules'

export interface PhonicsGap {
  mask: string
  options: string[]
  pattern: string
  kind: 'silent' | 'phonics' | 'vowels' | 'letter'
}

interface PhonicsGapSource {
  answer: string
  gaps: PhonicsGap[]
}

const phonicsPriority: PhonicsClass[] = [
  'ph-silent', 'ph-magic', 'ph-digraph', 'ph-r', 'ph-cluster', 'ph-suffix', 'ph-rime', 'ph-blend', 'ph-weak',
]
const rules = [...phonicsRulesByInitial.values()].flat()
const splitVowels = ['ae', 'ee', 'ie', 'oe', 'ue']
const vowels = 'aeiou'
const alphabet = 'abcdefghijklmnopqrstuvwxyz'

function distractors({ cls, sound }: PhonicsChunk, answer: string): string[] {
  if (cls === 'ph-magic') return splitVowels
  return rules
    .filter((rule) => rule.cls === cls && rule.spelling.length === answer.length)
    .sort((a, b) => Number(b.sounds.includes(sound)) - Number(a.sounds.includes(sound)))
    .map((rule) => rule.spelling)
}

function* letterAlternatives(answer: string, letters: string) {
  for (let i = 0; i < answer.length; i++) {
    for (const letter of letters) {
      if (answer[i].toLowerCase() !== letter) yield answer.slice(0, i) + letter + answer.slice(i + 1)
    }
  }
}

export function generatePhonicsGaps(
  word: string,
  syllables: string[] | undefined,
  ipa: string | undefined,
  accepted: readonly string[],
): PhonicsGap[] {
  if (word.includes('_')) return []
  const acceptedLower = new Set([word, ...accepted].map((spelling) => spelling.toLowerCase()))

  function makeGap(
    indices: number[],
    kind: PhonicsGap['kind'],
    candidates: (answer: string) => Iterable<string>,
  ): PhonicsGap | undefined {
    const positions = new Set(indices)
    const mask = word.split('').map((letter, i) => positions.has(i) ? '_' : letter).join('')
    const answer = indices.map((position) => word[position]).join('')
    for (const distractor of candidates(answer)) {
      const option = Array.from(distractor, (letter, i) =>
        answer[i] === answer[i].toUpperCase() ? letter.toUpperCase() : letter.toLowerCase(),
      ).join('')
      let next = 0
      if (!acceptedLower.has(mask.replace(/_/g, () => option[next++]).toLowerCase())) {
        const pattern = indices.map((position, i) =>
          (i > 0 && position !== indices[i - 1] + 1 ? '_' : '') + word[position].toLowerCase(),
        ).join('')
        return { mask, options: [answer, option], pattern, kind }
      }
    }
  }

  const candidates = getPhonicsChunks(word, syllables, ipa)
    .filter(({ cls }) => phonicsPriority.includes(cls))
    .sort((a, b) => phonicsPriority.indexOf(a.cls) - phonicsPriority.indexOf(b.cls) || b.positions.length - a.positions.length)
  const gaps = new Map<string, PhonicsGap>()
  const letterCount = [...word.matchAll(/[a-z]/gi)].length
  for (const chunk of candidates) {
    if (chunk.positions.length === letterCount) continue
    const silent = chunk.silentPositions.length > 0
    const gap = makeGap(chunk.positions, silent ? 'silent' : 'phonics', function* (answer) {
      yield* distractors(chunk, answer)
      if (silent) yield* letterAlternatives(answer, alphabet)
    })
    if (gap && (!gaps.has(gap.mask) || silent)) gaps.set(gap.mask, gap)
  }
  if (gaps.size) return [...gaps.values()]

  const vowelPositions = [...word.matchAll(/[aeiou]/gi)].map(({ index }) => index)
  if (vowelPositions.length) {
    const gap = makeGap(vowelPositions, 'vowels', (answer) => letterAlternatives(answer, vowels))
    if (gap) return [gap]
  }
  return [...word.matchAll(/[a-z]/gi)].flatMap(({ index }) => {
    const gap = makeGap([index], 'letter', (answer) => letterAlternatives(answer, alphabet))
    return gap ? [gap] : []
  })
}

function gapHistoryKey(userId: string) {
  return `rosie:phonics-gap-rotation:${userId}`
}

function readGapHistory(userId: string | undefined): Map<string, string[]> {
  if (!userId) return new Map()
  try {
    const saved: Record<string, unknown> = JSON.parse(localStorage.getItem(gapHistoryKey(userId)) ?? '{}')
    const history = new Map<string, string[]>()
    for (const [word, masks] of Object.entries(saved)) {
      if (Array.isArray(masks)) history.set(word, masks.filter((mask): mask is string => typeof mask === 'string'))
    }
    return history
  } catch {
    return new Map()
  }
}

function moveToEnd(masks: readonly string[], mask: string) {
  return [...masks.filter((previous) => previous !== mask), mask]
}

function preferredGaps(source: PhonicsGapSource, recent: readonly string[]) {
  const unseen = source.gaps.filter((gap) => !recent.includes(gap.mask.toLowerCase()))
  const silent = unseen.filter(({ kind }) => kind === 'silent')
  if (silent.length) return silent
  return unseen.length ? unseen : source.gaps
}

export function rememberPhonicsGap(userId: string, word: string, gap: Pick<PhonicsGap, 'mask'>) {
  const history = readGapHistory(userId)
  const key = word.toLowerCase()
  const mask = gap.mask.toLowerCase()
  const recent = history.get(key) ?? []
  if (recent.at(-1) === mask) return
  history.set(key, moveToEnd(recent, mask))
  try {
    localStorage.setItem(gapHistoryKey(userId), JSON.stringify(Object.fromEntries(history)))
  } catch {
    // Rotation within the current session still works without browser storage.
  }
}

export function schedulePhonicsGaps<T extends PhonicsGapSource>(
  sources: T[],
  userId: string | undefined,
): Map<T, PhonicsGap> {
  const history = readGapHistory(userId)
  const usedPatterns = new Set<string>()
  const scheduled = new Map<T, PhonicsGap>()
  const choices = (source: T) => preferredGaps(source, history.get(source.answer.toLowerCase()) ?? [])

  // Assign words with fewer choices first, then render in the original lesson order.
  for (const source of [...sources].sort((a, b) => choices(a).length - choices(b).length)) {
    const key = source.answer.toLowerCase()
    const recent = history.get(key) ?? []
    const candidates = preferredGaps(source, recent)
    const unusedPatterns = candidates.filter((gap) => !usedPatterns.has(gap.pattern))
    const eligible = unusedPatterns.length ? unusedPatterns : candidates
    const ordered = [...eligible].sort((a, b) =>
      recent.indexOf(a.mask.toLowerCase()) - recent.indexOf(b.mask.toLowerCase()),
    )
    const gap = ordered[0]?.kind === 'letter' && !recent.includes(ordered[0].mask.toLowerCase())
      ? ordered[Math.floor(Math.random() * ordered.length)]
      : ordered[0]
    if (!gap) continue
    scheduled.set(source, gap)
    history.set(key, moveToEnd(recent, gap.mask.toLowerCase()))
    usedPatterns.add(gap.pattern)
  }
  return scheduled
}
