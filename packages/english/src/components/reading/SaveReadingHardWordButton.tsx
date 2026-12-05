'use client'

import { useState } from 'react'
import { useAuth } from '@rosie/core'
import { Button, Text } from '@rosie/ui/themes'
import { saveReadingHardWord } from '../../hooks/useHardWords'
import type { ReadingPassage } from '../../utils/reading-data'

type Props = { passage: ReadingPassage; term: string; sentence: string }

export default function SaveReadingHardWordButton({ passage, term, sentence }: Props) {
  const { user } = useAuth()
  const [state, setState] = useState<{ key: string; status: 'saving' | 'saved' | 'error' }>()
  if (!user || !sentence || !term.trim() || term.length > 120) return null
  const userId = user.id
  const key = JSON.stringify([userId, passage.key, term, sentence])
  const status = state?.key === key ? state.status : undefined

  async function save() {
    setState({ key, status: 'saving' })
    try {
      await saveReadingHardWord(userId, passage, term, sentence)
      setState((current) => current?.key === key ? { key, status: 'saved' } : current)
    } catch {
      setState((current) => current?.key === key ? { key, status: 'error' } : current)
    }
  }
  return <div className="space-y-1">
    <Button type="button" color="amber" variant="soft" loading={status === 'saving'} disabled={status === 'saved'}
      onClick={() => void save()}>{status === 'saved' ? '已加入难词本' : '加入难词本'}</Button>
    {status === 'error' && <Text as="p" role="alert" size="2" color="red">添加失败，请重试。</Text>}
  </div>
}
