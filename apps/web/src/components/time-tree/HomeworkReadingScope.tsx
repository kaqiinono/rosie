'use client'

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { findPassage, findPassageByKey } from '@rosie/english/utils/reading-data'
import type { PracticeEntryRow } from '@rosie/tasks'
import { FormSelect, type FormSelectOption } from '@rosie/ui'
import ReadingPreviewDrawer from '../task-entries/ReadingPreviewDrawer'
import { ReadOriginalButton } from '../task-entries/ReadingResourceActions'

type ReadingScope = {
  passages: FormSelectOption[]
  open: boolean
  selected: string
  select: (key: string | null) => void
  disabled?: boolean
}

const ReadingContext = createContext<ReadingScope | null>(null)

export function useHomeworkReadingScope(): { open: boolean } | null {
  return useContext(ReadingContext)
}

export default function HomeworkReadingScope({ rows, children, disabled }: {
  rows: readonly PracticeEntryRow[]
  children: ReactNode
  disabled?: boolean
}) {
  const parent = useContext(ReadingContext)
  const [selected, select] = useState<string | null>(null)
  const passages = useMemo(() => {
    if (parent) return []
    const options = new Map<string, FormSelectOption>()
    for (const { values } of rows) {
      const { key, stage, unit, lesson, sentenceId } = values
      if (key && options.has(key)) continue
      const passage = (key ? findPassageByKey(key) : undefined) ??
        (unit && lesson && (stage || (!key && sentenceId)) ? findPassage(stage, unit, lesson) : undefined)
      if (passage && !options.has(passage.key)) {
        options.set(passage.key, { value: passage.key, label: passage.title })
      }
    }
    return [...options.values()]
  }, [parent, rows])

  if (parent) return <>{children}</>
  const active = passages.find(option => option.value === selected)
  return <ReadingContext.Provider value={{ passages, open: Boolean(active), selected: active?.value ?? passages[0]?.value ?? '', select, disabled }}>
    {children}
  </ReadingContext.Provider>
}

export function HomeworkReadingAction() {
  const scope = useContext(ReadingContext)
  if (!scope?.passages.length) return null
  const { passages, selected, select, open, disabled } = scope
  return <>
    <ReadOriginalButton disabled={disabled} onClick={() => select(selected)} />
    <ReadingPreviewDrawer passageKey={selected} open={open} onClose={() => select(null)}
      passagePicker={passages.length > 1 && <FormSelect ariaLabel="选择本次作业的课文"
        value={selected} onValueChange={select} options={passages} />} />
  </>
}
