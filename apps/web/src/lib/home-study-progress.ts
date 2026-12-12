import type { CharMasteryMap, ChineseLessonCharRow } from '@rosie/chinese'

// 一下的历史字键有三种形式。其他册的练习只能匹配本册仍可练的认读字位。
export function canonicalChineseCharKey(key: string) {
  return key.replace(/^(?:g1b|g1-下)::/, '')
}

export function homeRecognitionStats(
  rows: readonly Pick<ChineseLessonCharRow, 'track' | 'char' | 'charKey'>[],
  mastery: CharMasteryMap,
) {
  const available = new Map<string, string>()
  for (const row of rows) {
    if (row.track === 'recognize') available.set(canonicalChineseCharKey(row.charKey), row.char)
  }
  const practiced = new Set<string>()
  for (const [key, row] of Object.entries(mastery)) {
    if (!key.endsWith('::recognize')) continue
    const char = available.get(canonicalChineseCharKey(key.slice(0, -'::recognize'.length)))
    if (char && (row.correct + row.incorrect > 0 || row.lastSeen)) practiced.add(char)
  }
  return { chineseRecognized: practiced.size, chineseRecognizeTotal: new Set(available.values()).size }
}

export function summarizeToday(subjects: { practiced: boolean; done: boolean }[]) {
  const practiced = subjects.filter(subject => subject.practiced).length
  return { practiced, allDone: practiced > 0 && subjects.every(subject => subject.practiced && subject.done) }
}

export function completedChineseBatch(runs: readonly { startedAt: string; completed: boolean; source?: string }[]) {
  const batches = new Map<string, boolean>()
  for (const run of runs) {
    if (run.source && run.source !== 'plan') continue
    batches.set(run.startedAt, (batches.get(run.startedAt) ?? true) && run.completed)
  }
  return [...batches.values()].some(Boolean)
}
