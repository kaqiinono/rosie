'use client'

import { useId, useState, type RefObject } from 'react'
import { isHomeworkTimeRange, type HomeworkTimeRange, type HomeworkTimeScope } from '@rosie/tasks'
import { AppDialog } from '@rosie/ui'
import { Button, Flex, Text, TextField } from '@rosie/ui/themes'

export default function HomeworkTimeDialog({ date, range, returnFocusRef, onSave, onClose }: {
  date: string
  range: HomeworkTimeRange
  returnFocusRef: RefObject<HTMLIFrameElement | null>
  onSave: (range: HomeworkTimeRange, scope: HomeworkTimeScope) => Promise<void>
  onClose: () => void
}) {
  const fieldId = useId()
  const [start, setStart] = useState(range.start)
  const [end, setEnd] = useState(range.end)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(scope: HomeworkTimeScope) {
    if (saving) return
    const next = { start, end }
    if (!isHomeworkTimeRange(next)) {
      setError('请填写开始和结束时间，结束时间须晚于开始时间。')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave(next, scope)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '作业时间保存失败，请重试。')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppDialog open title="修改作业时间" description={`${date}（北京时间）。全部应用会从今天起设为每日默认时段。`}
      closeDisabled={saving} onOpenChange={open => { if (!open && !saving) onClose() }} returnFocusRef={returnFocusRef}>
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0 space-y-1">
          <label className="text-sm" htmlFor={`${fieldId}-start`}>开始时间</label>
          <TextField.Root id={`${fieldId}-start`} type="time" value={start} onChange={event => setStart(event.target.value)} disabled={saving} />
        </div>
        <div className="min-w-0 space-y-1">
          <label className="text-sm" htmlFor={`${fieldId}-end`}>结束时间</label>
          <TextField.Root id={`${fieldId}-end`} type="time" value={end} onChange={event => setEnd(event.target.value)} disabled={saving} />
        </div>
      </div>
      {error && <Text as="p" color="red" size="2" mt="2" role="alert">{error}</Text>}
      <Flex gap="2" justify="end" wrap="wrap" mt="4">
        <Button type="button" variant="soft" disabled={saving} onClick={() => void save('today')}>仅今天</Button>
        <Button type="button" disabled={saving} onClick={() => void save('all')}>全部应用</Button>
      </Flex>
    </AppDialog>
  )
}
