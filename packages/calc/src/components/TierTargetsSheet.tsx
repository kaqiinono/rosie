'use client'

import { AppDialog, Star, StickerCard, Target } from '@rosie/ui'
import { Badge, Flex, Heading, Text } from '@rosie/ui/themes'
import { suggestedTiers, TIER_LABEL, TIER_ORDER } from '../utils/calc-time-targets'

export interface TierTargetItem {
  label: string
  /** block id 或 skeleton id（TIME_TARGETS 查询键）。 */
  targetId: string
  kind: 'block' | 'mixed'
  /** 可选分组标题（如 加法/减法），相邻同组项合并为一个标题。 */
  group?: string
}

interface Props {
  items: TierTargetItem[]
  onClose: () => void
}

const TIER_COLOR = { entry: 'tomato', stable: 'amber', fluent: 'green', auto: 'cyan' } as const

export function TierTimeRanges({
  targetId,
  emptyLabel = '暂无建议耗时',
}: {
  targetId: string
  emptyLabel?: string
}) {
  const tiers = suggestedTiers(targetId)
  if (!tiers) return <Text size="2" color="amber" highContrast>{emptyLabel}</Text>

  return (
    <div className="@container">
      <dl aria-label="每题建议耗时" className="grid grid-cols-2 gap-1.5 text-center @[15rem]:grid-cols-4">
        {TIER_ORDER.map((tier) => {
          const [min, max] = tiers[tier]
          return (
            <div key={tier}>
              <dt>
                <Badge color={TIER_COLOR[tier]} variant="soft" radius="full" highContrast>
                  {TIER_LABEL[tier]}
                  {tier === 'fluent' && <Star aria-label="推荐目标" size={12} fill="currentColor" />}
                </Badge>
              </dt>
              <dd className="mt-1 text-xs font-semibold text-text-secondary tabular-nums">
                {min === max ? min : `${min}–${max}`} 秒
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

export default function TierTargetsSheet({ items, onClose }: Props) {
  return (
    <AppDialog
      open
      onOpenChange={(open) => { if (!open) onClose() }}
      title="档位标准"
      icon={<Target size={22} />}
      description="首答正确率达到 80%，且每题平均用时不超过对应档位的上限，报告才会显示升档。带星的「高级」是推荐目标。"
      mobileFullscreen
    >
      <Flex direction="column" gap="2">
        {items.length === 0 && (
          <Text align="center" color="gray" size="2" my="5">尚未选择任何运算</Text>
        )}
        {items.map((item, index) => (
          <div key={`${item.kind}:${item.targetId}:${index}`}>
            {item.group && item.group !== items[index - 1]?.group && (
              <Heading as="h3" color="violet" size="3" mt={index ? '3' : '0'} mb="2">
                {item.group}
              </Heading>
            )}
            <StickerCard radius="md" size="sm" elevation="flat" className="space-y-2">
              <Text as="p" weight="bold" size="2" className="[overflow-wrap:anywhere]">
                {item.label}
              </Text>
              <TierTimeRanges targetId={item.targetId} />
            </StickerCard>
          </div>
        ))}
      </Flex>
    </AppDialog>
  )
}
