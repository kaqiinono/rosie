'use client'

import type { ReactNode } from 'react'
import { Button } from './themes'
import { StickerCard } from './StickerCard'

export function HandwritingCell({ active, value, hasInk, reading, uncertain, label, disabled, onSelect }: {
  active: boolean; value?: string; hasInk: boolean; reading?: boolean; uncertain: boolean
  label: string; disabled: boolean; onSelect: () => void
}) {
  return <Button type="button" size="3" variant={active ? 'solid' : 'soft'}
    color={uncertain ? 'orange' : active ? 'blue' : value || hasInk ? 'teal' : 'gray'}
    aria-label={label} aria-pressed={active} disabled={disabled} onClick={onSelect}>
    {value || (reading ? '…' : uncertain ? '？' : hasInk ? '●' : '＿')}
  </Button>
}

export function HandwritingCandidates({ index, candidates, value, disabled, onChoose, onClear, children }: {
  index: number; candidates: readonly string[]; value?: string; disabled: boolean
  onChoose: (value: string) => void; onClear: () => void; children?: ReactNode
}) {
  return <StickerCard variant="soft" tone="sky" size="sm">
    <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
      <span role="status">第 {index+1} 格{candidates.length ? '，请选择你写的字' : '还没认准'}</span>
      {candidates.slice(0,4).map(char => <Button key={char} type="button" size="3" disabled={disabled}
        variant={value === char ? 'solid' : 'soft'} onClick={() => onChoose(char)}>{char}</Button>)}
      {children}
      <Button type="button" variant="soft" color="gray" disabled={disabled} onClick={onClear}>重写</Button>
    </div>
  </StickerCard>
}
