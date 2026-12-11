'use client'

import { useId, useRef, useState, type FormEvent, type RefObject } from 'react'
import { AppDialog, FormSelect } from '@rosie/ui'
import { Button, TextField } from '@rosie/ui/themes'
import { CHINESE_BOOKS, getChineseBook } from '../utils/chinese-books'
import { createChineseSpecialPlan } from './plans'
import { defaultSpecialScope, specialOrderLabels, specialUnitLabel, type SpecialScope } from './selection'
import SpecialScopeFields from './SpecialScopeFields'
import { specialKindLabels } from './types'

const books = CHINESE_BOOKS.filter(book => book.isOpen)
const bookOptions = books.map(({ slug, label }) => ({ value: slug, label }))

export default function SpecialPlanDialog({ owner, fixedScope, returnFocusRef, onClose, onSaved }: {
  owner: string
  fixedScope?: SpecialScope
  returnFocusRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onSaved: () => void
}) {
  const [scope, setScope] = useState(() => fixedScope ?? defaultSpecialScope(books[0].slug))
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ id: string; key: string } | null>(null)
  const submitting = useRef(false)
  const nameId = useId()
  const bookLabel = getChineseBook(scope.book)!.label
  const suggestedTitle = `${bookLabel}专项练习`
  const canSave = scope.units.length > 0 && scope.kinds.length > 0

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || !canSave) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      const planTitle = title.trim() || suggestedTitle
      const key = JSON.stringify([planTitle, scope])
      if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
      await createChineseSpecialPlan(owner, request.current.id, planTitle, scope)
      onSaved()
    } catch {
      setError('保存专项练习计划失败，请重试。')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <AppDialog open title="创建专项练习计划" size={fixedScope ? 'standard' : 'form'}
      returnFocusRef={returnFocusRef} closeDisabled={saving}
      onOpenChange={open => { if (!open && !submitting.current) onClose() }}>
      <form className="space-y-5" onSubmit={save}>
        <div className="grid gap-2">
          <label htmlFor={nameId} className="font-bold">计划名称</label>
          <TextField.Root id={nameId} size="3" maxLength={80} placeholder={suggestedTitle}
            value={title} onChange={event => setTitle(event.target.value)} disabled={saving} />
        </div>
        {fixedScope ? (
          <dl className="grid gap-2 text-sm text-text-secondary">
            <div>
              <dt className="font-bold">教材与单元</dt>
              <dd className="mt-1">{bookLabel} · {scope.units.map(specialUnitLabel).join('、')}</dd>
            </div>
            <div>
              <dt className="font-bold">练习内容</dt>
              <dd className="mt-1">{scope.kinds.map(kind => specialKindLabels[kind]).join('、')}</dd>
            </div>
            <div>
              <dt className="font-bold">练习顺序</dt>
              <dd className="mt-1">{specialOrderLabels[scope.order]}</dd>
            </div>
          </dl>
        ) : (
          <>
            <div className="grid gap-2">
              <span className="font-bold">教材</span>
              <FormSelect ariaLabel="教材" size="3" value={scope.book} options={bookOptions}
                disabled={saving} onValueChange={slug => {
                  const book = books.find(item => item.slug === slug)
                  if (book) setScope(defaultSpecialScope(book.slug))
                }} />
            </div>
            <SpecialScopeFields scope={scope} disabled={saving} onChange={setScope} />
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" size="3" variant="soft" color="gray" disabled={saving} onClick={onClose}>取消</Button>
          <Button type="submit" size="3" color="orange" loading={saving} disabled={!canSave || saving}>保存计划</Button>
        </div>
      </form>
    </AppDialog>
  )
}
