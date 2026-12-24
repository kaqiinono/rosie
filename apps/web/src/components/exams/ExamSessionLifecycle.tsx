'use client'

import { useEffect } from 'react'
import { registerAccountCleanup } from '@rosie/core'

async function clearExamSession(accessToken: string | null) {
  const signal = AbortSignal.timeout(5_000)
  const requests = [
    fetch('/api/exams/media/session', { method: 'DELETE', credentials: 'same-origin', keepalive: true, signal }),
  ]
  // Revoke the departing session's speaking grants while its token is still valid.
  if (accessToken) {
    requests.push(fetch('/api/exams/parent-session/revoke', {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, keepalive: true, signal,
    }))
  }
  const results = await Promise.allSettled(requests)
  if (results.some((result) => result.status === 'rejected' || !result.value.ok)) {
    throw new Error('考试媒体或家长授权清理失败，请重试。')
  }
}

/** Application-owned cleanup keeps core independent from the exam module. */
export default function ExamSessionLifecycle() {
  useEffect(() => registerAccountCleanup(clearExamSession), [])
  return null
}
