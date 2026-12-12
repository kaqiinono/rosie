'use client'

import { Button } from '@rosie/ui/themes'

export default function CarryAssistToggle({ enabled, onToggle, disabled, label = '进位格' }: {
  enabled: boolean
  onToggle: () => void
  disabled?: boolean
  label?: string
}) {
  return (
    <div className="mb-1 flex justify-center">
      <Button
        type="button"
        size="2"
        color={enabled ? 'violet' : 'gray'}
        variant="soft"
        data-soft-outline="none"
        highContrast
        className="min-h-11"
        aria-pressed={enabled}
        disabled={disabled}
        onClick={onToggle}
      >
        <span aria-hidden>{enabled ? '✓' : '＋'}</span>
        {label}
      </Button>
    </div>
  )
}
