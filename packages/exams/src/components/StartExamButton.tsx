'use client'

import { useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { examRequest, examErrorMessage, ExamRequestError } from '../client/examApi'
import type { ExamAttemptView } from '../types/attempts'
import type { ExamProgress } from '../types/catalog'

type Props = {
  revisionId: string
  mode: 'practice' | 'mock'
  groupId?: string
  wordReviewBatchId?: string
  progress?: ExamProgress
  secondaryAction?: ReactNode
}

// Two tabs starting the same round should hit the same creation receipt.
// A submitted attempt gives the next round a distinct key.
async function roundRequestId(userId: string, revisionId: string, mode: Props['mode'], groupId?: string, restartOf?: string) {
  const scope = JSON.stringify(['exam-round', userId, revisionId, mode, groupId, restartOf])
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scope))
  const bytes = new Uint8Array(digest, 0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x80
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function StartExamButton({ revisionId, mode, groupId, wordReviewBatchId, progress, secondaryAction }: Props) {
  const { user } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const pending = useRef<string | null>(null)
  const lock = useRef(false)
  const restartOf = progress?.status === 'submitted' ? progress.attemptId : undefined
  const firstLabel = mode === 'mock' ? '开始模考' : '练习这个题组'
  const continueLabel = mode === 'mock' ? '继续模考' : '继续练习'
  const restartLabel = mode === 'mock' ? '重新模考' : '重新练习'
  async function start() {
    if (!user || lock.current) return
    lock.current = true; setBusy(true); setError(null)
    try {
      pending.current ??= JSON.stringify({
        requestId: wordReviewBatchId ? crypto.randomUUID() : await roundRequestId(user.id, revisionId, mode, groupId, restartOf),
        contentRevisionId: revisionId, mode, groupId, wordReviewBatchId, restartOf,
      })
      const result = await examRequest<ExamAttemptView>(user.id, '/api/exams/attempts', { method: 'POST', body: pending.current })
      pending.current = null
      router.push(`/exams/attempts/${result.id}`)
    } catch (failure) {
      setError(failure)
      if (failure instanceof ExamRequestError && failure.status >= 400 && failure.status < 500 && failure.status !== 429) pending.current = null
    } finally { lock.current = false; setBusy(false) }
  }
  return <Flex direction="column" gap="2" align="start">
    <Flex align="center" gap="2" wrap="wrap">
      {restartOf && <Button size="3" asChild><Link href={`/exams/attempts/${restartOf}/review`}>查看复盘</Link></Button>}
      <Button size="3" variant={restartOf ? 'soft' : 'solid'} loading={busy} onClick={() => void start()}>
        {pending.current ? '重试打开' : restartOf ? restartLabel : progress?.status === 'active' ? continueLabel : firstLabel}
      </Button>
      {secondaryAction}
    </Flex>
    {error ? <Text as="p" size="2" color="red" role="alert">{examErrorMessage(error)}</Text> : null}</Flex>
}
