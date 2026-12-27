import { useState } from 'react'
import type { HandwritingStroke } from '@rosie/ui'
import { validPaper, type PaperMark } from './compositionPaper'
import { exerciseOf } from './exerciseBank'
import { validSpelling, type SpellingDraft, type SpellingRow } from './spellingDraft'
import type { ReviewItem } from './types'

export type ReviewInk = Record<number, readonly HandwritingStroke[]>
type Draft = {
  text?: string
  paper?: PaperMark[]
  inputMode?: 'board' | 'paper'
  photo?: string
  workId?: string
  parentId?: string
  archived?: boolean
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
    if (item.write || item.topic === 'reading' || item.topic === 'sentence') {
      if (typeof saved.text === 'string') draft.text = saved.text
      if (validPaper(saved.paper)) draft.paper = saved.paper
      if (saved.inputMode === 'board' || saved.inputMode === 'paper') draft.inputMode = saved.inputMode
    }
    if (item.story || item.topic === 'reading') {
      if (typeof saved.parentId === 'string' && /^[0-9a-f-]{36}$/.test(saved.parentId)) draft.parentId = saved.parentId
      const photo = localStorage.getItem(key + ':photo')
      if (photo?.startsWith('data:image/jpeg;base64,') && photo.length <= 2_000_023) draft.photo = photo
      if (typeof saved.workId === 'string' && /^[0-9a-f-]{36}$/.test(saved.workId)) {
        draft.workId = saved.workId
        draft.archived = saved.archived === true
      }
    }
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
      // 照片单独存放，输入文字时只更新小份草稿。
      const { photo, ...fields } = next
      if (item.story && (photo !== draft.photo || failed)) {
        if (photo) localStorage.setItem(key + ':photo', photo)
        else localStorage.removeItem(key + ':photo')
      }
      localStorage.setItem(key, JSON.stringify({ id: item.id, ...fields }))
      setFailed(false)
    } catch {
      // 空间不足时避免恢复上一次的照片与本次文字组合。
      if (item.story) {
        try { localStorage.removeItem(key + ':photo'); localStorage.removeItem(key) } catch { /* Storage disabled. */ }
      }
      setFailed(true)
    }
  }
  return { draft, update, failed }
}
