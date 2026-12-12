'use client'

import { useState } from 'react'
import type { MixedOp, CalcSkeletonId } from '@rosie/core'
import { AppDialog, LearningIcon } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { SKELETONS, skeletonMeta, isMixedOpValid } from '../utils/calc-mixed'
import { isReorderSkeleton, REORDER_LIMITS } from '../utils/calc-reorder'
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
  as_reorder: '2 − 20 + 36',
  md_reorder: '6 ÷ 8 × 4',
  asm: '3 + 4 × 2',
  asmd: '3 + 4 × 2 − 6 ÷ 3',
  as_m_paren: '(3 + 4) × 2',
  md_paren: '3 × (8 ÷ 2)',
  asmd_paren: '(2 + 4) × 3 ÷ 2',
}

export default function MixedOpComposer({ initial, onSave, onClose }: Props) {
  const [skeleton, setSkeleton] = useState<CalcSkeletonId | null>(initial?.skeleton ?? null)
  const [blockIds, setBlockIds] = useState<string[]>(() => initial?.blockIds.filter((id) => id !== 'div:rem') ?? [])
  const [reorderLimit, setReorderLimit] = useState<(typeof REORDER_LIMITS)[number]>(initial?.reorderLimit ?? 100)
  const meta = skeleton ? skeletonMeta(skeleton) : null
  const draft: MixedOp | null = meta && {
    id: initial?.id ?? '_',
    skeleton: meta.id,
    blockIds: blockIds.filter((id) => {
      const block = blockById(id)
      return block && block.group !== 'fraction' && block.group !== 'decimal' && meta.needs.includes(block.group)
    }),
    ...(meta.id === 'as_reorder' ? { reorderLimit } : {}),
    enabled: initial?.enabled ?? true,
    count: initial?.count ?? 20,
    seconds: initial?.seconds ?? 0,
  }
  const valid = draft !== null && isMixedOpValid(draft)

  const toggleBlock = (id: string) => {
    setBlockIds((prev) => (prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]))
  }

  const handleSave = () => {
    if (!meta || !draft || !valid) return
    const details = draft.skeleton === 'as_reorder'
      ? `${reorderLimit} 以内`
      : draft.blockIds.map((id) => blockById(id)?.label).join('+')
    // A different skill or range needs its own report and review history.
    const newSource = !initial || (
      (isReorderSkeleton(initial.skeleton) || isReorderSkeleton(draft.skeleton)) &&
      (initial.skeleton !== draft.skeleton || (initial.reorderLimit ?? 100) !== (draft.reorderLimit ?? 100))
    )
    onSave({
      ...draft,
      id: newSource ? crypto.randomUUID() : draft.id,
      label: details ? `${meta.label} · ${details}` : meta.label,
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
                <span className="font-fredoka text-sm tabular-nums">
                  {item.id === 'as_reorder' && reorderLimit === 20 ? '5 − 9 + 12' : EXAMPLE[item.id]}
                </span>
              </Button>
            )
          })}
        </div>
      </section>
      {meta && (
        <section className="mt-6">
          <h3 className="mb-3 flex items-center gap-2 text-base font-bold">
            <Badge color="violet" radius="full" size="2">2</Badge>
            {skeleton === 'as_reorder' ? '选择加法范围' : skeleton === 'md_reorder' ? '出题规则' : '选择题型'}
          </h3>
          {skeleton === 'as_reorder' ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {REORDER_LIMITS.map((limit) => (
                  <Button
                    key={limit}
                    type="button"
                    color="violet"
                    variant={reorderLimit === limit ? 'solid' : 'soft'}
                    aria-pressed={reorderLimit === limit}
                    className="min-h-11 px-1"
                    onClick={() => setReorderLimit(limit)}
                  >
                    {limit} 以内
                  </Button>
                ))}
              </div>
              <p className="text-text-secondary mt-3 text-sm">
                第一步不够减。先把第一个数和第三个数相加，和不超过 {reorderLimit}。再减去第二个数，结果是 0 或正整数。启用后每轮至少 1 题。
              </p>
            </>
          ) : skeleton === 'md_reorder' ? (
            <p className="text-text-secondary text-sm">
              第一步不能整除。先把第一个数和第三个数相乘，再除以第二个数，结果是 100 以内的正整数。启用后每轮至少 1 题。
            </p>
          ) : (
            <BlockPicker selected={blockIds} onToggle={toggleBlock} groups={meta.needs} />
          )}
        </section>
      )}
    </AppDialog>
  )
}
