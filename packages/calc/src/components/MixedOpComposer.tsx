'use client'

import { useState } from 'react'
import type { MixedOp, CalcSkeletonId } from '@rosie/core'
import { AppDialog, LearningIcon } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { SKELETONS, skeletonMeta, isMixedOpValid } from '../utils/calc-mixed'
import { blockById } from '../utils/calc-blocks'
import BlockPicker from './BlockPicker'

interface Props {
  /** 编辑已有；缺省=新增 */
  initial?: MixedOp
  onSave: (op: MixedOp) => void
  onClose: () => void
}

const EXAMPLE: Record<CalcSkeletonId, string> = {
  as: '5 + 3 − 2',
  md: '6 ÷ 2 × 3',
  asm: '3 + 4 × 2',
  asmd: '3 + 4 × 2 − 6 ÷ 3',
  as_m_paren: '(3 + 4) × 2',
  md_paren: '3 × (8 ÷ 2)',
  asmd_paren: '(2 + 4) × 3 ÷ 2',
}

export default function MixedOpComposer({ initial, onSave, onClose }: Props) {
  const [skeleton, setSkeleton] = useState<CalcSkeletonId | null>(initial?.skeleton ?? null)
  const [blockIds, setBlockIds] = useState<string[]>(() => initial?.blockIds.filter((id) => id !== 'div:rem') ?? [])
  const meta = skeleton ? skeletonMeta(skeleton) : null

  const valid =
    skeleton !== null &&
    isMixedOpValid({ id: '_', skeleton, blockIds, enabled: true, count: 20, seconds: null })

  const toggleBlock = (id: string) => {
    setBlockIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]))
  }

  const buildLabel = (): string => {
    if (!meta) return ''
    const blockLabels = blockIds.map((id) => blockById(id)?.label).filter((l): l is string => !!l)
    if (blockLabels.length === 0) return meta.label
    return `${meta.label} · ${blockLabels.join('+')}`
  }

  const handleSave = () => {
    if (!skeleton || !valid) return
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      skeleton,
      blockIds: blockIds.filter((id) => {
        const block = blockById(id)
        return block && block.group !== 'fraction' && block.group !== 'decimal' &&
          skeletonMeta(skeleton).needs.includes(block.group)
      }),
      enabled: initial?.enabled ?? true,
      label: buildLabel(),
      count: initial?.count ?? 20,
      seconds: initial?.seconds ?? 0, // 默认不限
    })
  }

  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={initial ? '编辑混合运算' : '新建混合运算'}
      icon={<LearningIcon name="calculator" size={26} />}
      size="form"
      mobileFullscreen
      footer={
        <div className="space-y-3">
          {meta && !valid && (
            <p role="status" className="text-center text-sm font-medium text-amber-900">
              {meta.needs.includes('add') && '加法和减法合计至少选一项。'}
              {meta.needs.includes('mul') && (meta.needs.includes('div')
                ? '乘法和除法各至少选一项。'
                : '乘法至少选一项。')}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="button" onClick={onClose} variant="soft" color="gray" size="4" className="flex-1">
              取消
            </Button>
            <Button type="button" onClick={handleSave} disabled={!valid} color="violet" size="4" className="flex-[2]">
              {initial ? '保存修改' : '添加混合运算'}
            </Button>
          </div>
        </div>
      }
    >
      <section>
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
          <Badge color="violet" radius="full" size="2">1</Badge>
          选择运算组合
        </h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SKELETONS.map((item) => {
            const on = skeleton === item.id
            return (
              <Button
                key={item.id}
                type="button"
                onClick={() => setSkeleton(item.id)}
                aria-pressed={on}
                variant={on ? 'solid' : 'soft'}
                color="violet"
                radius="large"
                className="h-auto min-h-16 min-w-0 flex-col gap-1 px-2 py-2 text-center whitespace-normal"
              >
                <span className="leading-snug text-balance">{item.label}</span>
                <span className="font-fredoka text-sm tabular-nums">{EXAMPLE[item.id]}</span>
              </Button>
            )
          })}
        </div>
      </section>
      {meta && (
        <section className="mt-6">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
            <Badge color="violet" radius="full" size="2">2</Badge>
            选择题型
          </h3>
          <BlockPicker selected={blockIds} onToggle={toggleBlock} groups={meta.needs} />
        </section>
      )}
    </AppDialog>
  )
}
