'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm font-medium text-slate-600">
      {label}
      {children}
    </label>
  )
}
export const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function useFormValidation(errorId: string) {
  const [invalidName, setInvalidName] = useState<string | null>(null)

  function validateForm(form: HTMLFormElement) {
    const invalid = Array.from(form.elements).find(
      (field): field is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
        (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ||
          field instanceof HTMLSelectElement) && field.willValidate && !field.validity.valid,
    )
    setInvalidName(invalid?.name ?? null)
    invalid?.focus()
    return !invalid
  }

  function fieldProps(name: string) {
    return invalidName === name
      ? { name, 'aria-invalid': true as const, 'aria-describedby': errorId, onInput: () => setInvalidName(null) }
      : { name }
  }

  return { validateForm, fieldProps, clearValidation: () => setInvalidName(null) }
}

export const TimetableContext = createContext<{
  api: ReturnType<typeof import('../useTimetableData').useTimetableData>
  notify: (message: string) => void
} | null>(null)
export function useTimetable() {
  const context = useContext(TimetableContext)
  if (!context) throw new Error('TimetableContext required')
  return context
}
