'use client'

import { Badge, Button } from '@rosie/ui/themes'
import { BLOCK_GROUPS, blocksByGroup, REMAINDER_BLOCK_IDS, type CalcBlock } from '../utils/calc-blocks'

interface Props {
  selected: string[]
  onToggle: (id: string) => void
  onToggleGroup?: (group: CalcBlock['group'], on: boolean) => void
  /** 混合运算只展示所选算式需要的运算组。 */
  groups?: readonly CalcBlock['group'][]
}

const GROUP_MARKS = {
  add: { symbol: '+', color: 'orange' },
  sub: { symbol: '−', color: 'sky' },
  mul: { symbol: '×', color: 'violet' },
  div: { symbol: '÷', color: 'teal' },
  decimal: { symbol: '0.1', color: 'pink' },
  fraction: { symbol: '½', color: 'indigo' },
} as const

export default function BlockPicker({ selected, onToggle, onToggleGroup, groups }: Props) {
  const selectedIds = new Set(selected)

  return (
    <div className="@container space-y-4">
      {BLOCK_GROUPS.map(({ group, label }) => {
        if (groups && !groups.includes(group)) return null
        const blocks = blocksByGroup(group).filter((block) => !groups || !REMAINDER_BLOCK_IDS.has(block.id))
        const count = blocks.filter((block) => selectedIds.has(block.id)).length
        const allOn = blocks.length > 0 && count === blocks.length
        const mark = GROUP_MARKS[group]
        return (
          <section key={group} aria-label={label}>
            <div className="mb-2 flex min-h-8 flex-wrap items-center gap-2">
              <h4 className="text-text-primary flex items-center gap-2 text-base font-bold">
                <Badge color={mark.color} radius="full" size="3" highContrast aria-hidden>
                  {mark.symbol}
                </Badge>
                {label}
              </h4>
              <span className="text-text-secondary text-xs font-semibold tabular-nums">
                已选 {count} / {blocks.length}
              </span>
              {onToggleGroup && (
                <Button
                  type="button"
                  color="violet"
                  variant="ghost"
                  size="2"
                  className="ml-auto min-h-11"
                  aria-label={`${allOn ? '取消全选' : '全选'}${label}`}
                  onClick={() => onToggleGroup(group, !allOn)}
                >
                  {allOn ? '取消全选' : '全选'}
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 @[18.5rem]:grid-cols-3 @[28rem]:grid-cols-4 @[45rem]:grid-cols-6">
              {blocks.map((block) => {
                const on = selectedIds.has(block.id)
                return (
                  <Button
                    key={block.id}
                    type="button"
                    color="violet"
                    variant={on ? 'solid' : 'soft'}
                    data-soft-outline="none"
                    radius="large"
                    size="2"
                    className="h-auto min-h-11 min-w-0 px-2 py-2"
                    aria-pressed={on}
                    onClick={() => onToggle(block.id)}
                  >
                    <span className="text-center leading-snug text-balance whitespace-normal">
                      {block.label}
                    </span>
                  </Button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
