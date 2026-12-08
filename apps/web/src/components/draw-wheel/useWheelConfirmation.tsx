'use client'

import { useEffect, useRef, useState } from 'react'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'

type Confirmation = { title: string; description: string; resolve: (accepted: boolean) => void }

export function useWheelConfirmation(preview = false) {
  const pending = useRef<Confirmation | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)

  useEffect(() => () => {
    pending.current?.resolve(false)
    pending.current = null
  }, [])

  function confirmAction(action: string, name = ''): Promise<boolean> {
    if (pending.current) return Promise.resolve(false)
    const options = {
      delete: { title: '删除这个条目？', description: preview
        ? `「${name.slice(0, 100)}」将从预览奖池删除。`
        : `「${name.slice(0, 100)}」将从共享奖池删除，历史记录保留。` },
      reset: { title: '恢复默认列表？', description: preview
        ? '当前类型的预览条目将恢复为默认列表。'
        : '当前类型的自定义条目将被替换为 demo 默认列表，历史记录保留。生命树已预留的条目会阻止此操作。' },
      clearHistory: { title: '清空战绩记录？', description: preview
        ? '本次预览的战绩将从小本本清空。'
        : '当前账号的奖励和惩罚记录都会从小本本清空，不能在页面恢复。奖池条目不受影响。' },
    }
    if (action !== 'delete' && action !== 'reset' && action !== 'clearHistory') return Promise.resolve(false)
    return new Promise(resolve => {
      const next = { ...options[action], resolve }
      pending.current = next
      setConfirmation(next)
    })
  }

  function answer(accepted: boolean) {
    const current = pending.current
    pending.current = null
    setConfirmation(null)
    current?.resolve(accepted)
  }

  const dialog = confirmation && (
    <AppDialog open title={confirmation.title} description={confirmation.description}
      onOpenChange={open => { if (!open) answer(false) }}>
      <div className="flex justify-end gap-3">
        <Button variant="soft" onClick={() => answer(false)}>取消</Button>
        <Button color="red" onClick={() => answer(true)}>确认</Button>
      </div>
    </AppDialog>
  )
  return { confirmAction, dialog }
}
