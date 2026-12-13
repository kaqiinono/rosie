'use client'

import { useId, useRef, useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, RadioGroup, TextArea } from '@rosie/ui/themes'
import { criteria, parseReview, passes, reviewCriteria, type ManualReview } from './types'

interface ReviewFormProps {
  review: ManualReview | null
  disabled: boolean
  onSave: (review: ManualReview) => Promise<boolean>
  onDirty: (dirty: boolean) => void
}

type Draft = { checks: Partial<ManualReview['checks']>; note: string }
const empty: Draft = { checks: {}, note: '' }

export default function ReviewForm({ review, disabled, onSave, onDirty }: ReviewFormProps) {
  const noteId = useId()
  const initial = review ?? empty
  const [draft, setDraft] = useState<Draft>(initial)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef(false)
  const locked = disabled || saving
  const result = parseReview(draft)
  const count = criteria.filter(key => draft.checks[key] !== undefined).length
  const changed = (next: Draft) => next.note.trim() !== initial.note ||
    criteria.some(key => next.checks[key] !== initial.checks[key])
  const dirty = changed(draft)

  function update(next: Draft) {
    if (locked || pending.current) return
    setDraft(next)
    setFailed(false)
    onDirty(changed(next))
  }

  async function save() {
    if (!result || !dirty || locked || pending.current) return
    pending.current = true
    setSaving(true)
    setFailed(false)
    try {
      if (await onSave(result)) onDirty(false)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <StickerCard className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-lg font-black">人工评阅</h3>
        <div role="status" className="flex items-center gap-2">
          {result ? (
            <Badge color={passes(result) ? 'green' : 'amber'} radius="full">
              {passes(result) ? '通过' : '需调整'}
            </Badge>
          ) : (
            <Badge color="gray" radius="full">已评 {count} / {criteria.length}</Badge>
          )}
          <span className="text-sm">{dirty ? '未保存' : review ? '已保存' : ''}</span>
        </div>
      </div>
      <div className="divide-kid-line divide-y">
        {criteria.map(key => (
          <div key={key} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p className="min-w-0 flex-auto basis-60 text-sm leading-6">{reviewCriteria[key]}</p>
            <RadioGroup.Root
              aria-label={reviewCriteria[key]} disabled={locked} color="green" orientation="horizontal"
              value={draft.checks[key] === undefined ? '' : String(draft.checks[key])}
              onValueChange={value => update({ ...draft, checks: { ...draft.checks, [key]: value === 'true' } })}
            >
              <div className="flex gap-4">
                <RadioGroup.Item value="true">符合</RadioGroup.Item>
                <RadioGroup.Item value="false">不符合</RadioGroup.Item>
              </div>
            </RadioGroup.Root>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        <label htmlFor={noteId} className="flex justify-between text-sm font-bold">
          备注（选填）<span>{draft.note.length} / 500</span>
        </label>
        <TextArea
          id={noteId} value={draft.note} disabled={locked} maxLength={500} rows={3}
          onChange={event => update({ ...draft, note: event.target.value })}
        />
      </div>
      {failed && <p role="alert" className="text-sm text-red-800">保存失败，本次修改已保留。</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" disabled={locked || !dirty || !result} onClick={save}>
          {saving ? '保存中…' : review ? '保存修改' : '保存评阅'}
        </Button>
        {dirty && (
          <Button type="button" variant="soft" color="gray" disabled={locked} onClick={() => update(initial)}>
            取消修改
          </Button>
        )}
      </div>
    </StickerCard>
  )
}
