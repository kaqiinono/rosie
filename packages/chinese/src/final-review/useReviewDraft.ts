import { useState } from 'react'
import type { HandwritingStroke } from '@rosie/ui'
import { exerciseOf } from './exerciseBank'
import { validSpelling, type SpellingDraft, type SpellingRow } from './spellingDraft'
import type { ReviewItem } from './types'

export type ReviewInk = Record<number, readonly HandwritingStroke[]>
type Draft = {
  text?: string
  ink?: ReviewInk
  picked?: string
  values?: string[]
  checked?: boolean
  spelling?: SpellingDraft
}

function restore(item: ReviewItem, key?: string, rows?: SpellingRow[]): Draft {
  if (!key || typeof window === 'undefined') return {}
  try {
    const saved: (Draft & { id: string }) | null = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (saved?.id !== item.id) return {}
    if (rows) return saved.spelling && validSpelling(rows, saved.spelling) ? { spelling: saved.spelling } : {}
    const draft: Draft = {}
    if (item.write && typeof saved.text === 'string') draft.text = saved.text
    if (item.ink && saved.ink && typeof saved.ink === 'object' &&
      Object.values(saved.ink).every(lines => Array.isArray(lines) && lines.length <= 64 &&
        lines.every(line => Array.isArray(line) && line.length > 0 && line.length <= 2000 &&
          line.every(point => Number.isFinite(point?.x) && Number.isFinite(point?.y))))) {
      draft.ink = saved.ink
    }
    if (saved.picked && item.choices?.includes(saved.picked)) draft.picked = saved.picked
    const exercise = exerciseOf(item)
    if (exercise && Array.isArray(saved.values) && saved.values.length === exercise.expected.length &&
      saved.values.every(value => value === '' || exercise.options.includes(value))) {
      draft.values = saved.values
      draft.checked = saved.checked === true && saved.values.every(Boolean)
    }
    return draft
  } catch {
    return {}
  }
}

export function useReviewDraft(item: ReviewItem, key?: string, rows?: SpellingRow[]) {
  const [draft, setDraft] = useState(() => restore(item, key, rows))
  const [failed, setFailed] = useState(false)

  // 只在作答时写入。提交成功清除后，组件卸载不能再回写旧稿。
  function update(change: Draft) {
    const next = { ...draft, ...change }
    setDraft(next)
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify({ id: item.id, ...next }))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }
  return { draft, update, failed }
}
