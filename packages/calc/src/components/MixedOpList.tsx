'use client'

import { useState } from 'react'
import type { MixedOp } from '@rosie/core'
import { Pencil, StickerCard, Trash2 } from '@rosie/ui'
import { Badge, Button, IconButton, Switch } from '@rosie/ui/themes'
import { skeletonMeta, isMixedOpValid } from '../utils/calc-mixed'
import MixedOpComposer from './MixedOpComposer'

interface Props {
  mixedOps: MixedOp[]
  onChange: (next: MixedOp[]) => void
}

export default function MixedOpList({ mixedOps, onChange }: Props) {
  const [editing, setEditing] = useState<MixedOp | 'new' | null>(null)

  const toggleEnabled = (id: string) => {
    onChange(mixedOps.map((op) => (op.id === id ? { ...op, enabled: !op.enabled } : op)))
  }

  const remove = (id: string) => {
    onChange(mixedOps.filter((op) => op.id !== id))
  }

  const handleSave = (op: MixedOp) => {
    if (editing && editing !== 'new') {
      onChange(mixedOps.map((m) => (m.id === editing.id ? op : m)))
    } else {
      onChange([...mixedOps, op])
    }
    setEditing(null)
  }

  return (
    <div className="@container space-y-3">
      {mixedOps.length === 0 && (
        <p className="text-text-secondary text-sm">可将多种运算组合成一道题，例如 3 + 4 × 2。</p>
      )}

      {mixedOps.map((op) => {
        const name = skeletonMeta(op.skeleton).label
        const label = op.label || name
        const prefix = `${name} · `
        const details = label.startsWith(prefix) ? label.slice(prefix.length) : null
        return (
          <StickerCard
            key={op.id}
            tone={op.enabled ? 'violet' : 'paper'}
            variant="soft"
            radius="md"
            size="sm"
            className="flex flex-col gap-2 @[26rem]:flex-row @[26rem]:items-center @[26rem]:gap-4"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-text-primary text-sm font-bold [overflow-wrap:anywhere]">
                  {details ? name : label}
                </span>
                {!details && label !== name && <Badge color="violet" radius="full">{name}</Badge>}
                {!isMixedOpValid(op) && <Badge color="amber" radius="full" highContrast>题型不完整</Badge>}
              </div>
              {details && (
                <p className="text-text-secondary mt-1 text-[13px] leading-relaxed [overflow-wrap:anywhere]">
                  {details}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold">
                <Switch
                  color="violet"
                  checked={op.enabled}
                  aria-label={`启用${label}`}
                  onCheckedChange={() => toggleEnabled(op.id)}
                />
                {op.enabled ? '已启用' : '已停用'}
              </label>
              <IconButton
                type="button"
                variant="soft"
                color="violet"
                size="3"
                className="min-h-11 min-w-11"
                onClick={() => setEditing(op)}
                aria-label={`编辑${label}`}
              >
                <Pencil size={17} aria-hidden />
              </IconButton>
              <IconButton
                type="button"
                variant="soft"
                color="red"
                size="3"
                className="min-h-11 min-w-11"
                onClick={() => remove(op.id)}
                aria-label={`删除${label}`}
              >
                <Trash2 size={17} aria-hidden />
              </IconButton>
            </div>
          </StickerCard>
        )
      })}

      <Button
        type="button"
        onClick={() => setEditing('new')}
        variant="soft"
        color="violet"
        radius="large"
        size="3"
        className="min-h-11 w-full"
      >
        <span aria-hidden>＋</span> 添加混合运算
      </Button>

      {editing !== null && (
        <MixedOpComposer
          initial={editing === 'new' ? undefined : editing}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
