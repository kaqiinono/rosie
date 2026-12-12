'use client'

import { useEffect } from 'react'
import { createUserSessionStore } from '@rosie/core'
import type { UnlistedExamAttempt } from '../types/attempts'
import type { ExamCatalogEntry, ExamPracticePage } from '../types/catalog'
import { examRequest } from './examApi'

export const examCatalogStore = createUserSessionStore<{ items: ExamCatalogEntry[]; hasMore: boolean }>('exams-catalog', {
  empty: { items: [], hasMore: false }, fetch: userId => examRequest(userId, '/api/exams/catalog?pageSize=100'),
})

export const unlistedAttemptStore = createUserSessionStore<{ items: UnlistedExamAttempt[] }>('exams-unlisted-attempts', {
  empty: { items: [] }, fetch: userId => examRequest(userId, '/api/exams/attempts?scope=unlisted'),
})

const stores = new Map<string, ReturnType<typeof createUserSessionStore<ExamPracticePage>>>()
export function practiceCatalogStore(query: string) {
  let store = stores.get(query)
  if (!store) {
    store = createUserSessionStore<ExamPracticePage>(`exam-practice:${query}`, {
      empty: { items: [], page: 1, pageSize: 25, hasMore: false, catalogLimited: false, optionsLimited: false,
        options: { revisions: [], sections: [], parts: [], domains: [], questionTypes: [], knowledgePoints: [], words: [] } },
      fetch: userId => examRequest(userId, `/api/exams/practice?${query}`),
    })
    stores.set(query, store)
  }
  return store
}

// Re-read progress on return, without fetching every filter after each autosave.
export function invalidateExamCatalogs(userId: string) {
  examCatalogStore.invalidate(userId)
  unlistedAttemptStore.invalidate(userId)
  for (const store of stores.values()) store.invalidate(userId)
}

export function useRefreshExamCatalog(userId: string | undefined, store: { refreshInBackground: (userId: string) => Promise<void> }) {
  useEffect(() => {
    if (!userId) return
    const refresh = () => {
      if (document.visibilityState === 'visible') void store.refreshInBackground(userId).catch(() => undefined)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [store, userId])
}
