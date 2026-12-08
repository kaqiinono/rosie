'use client'

import { useRef, useState, type RefObject } from 'react'
import { ColoredStar, formatYuan, STAR_COLOR_HEX, starBalanceValueYuan } from '@rosie/rewards'
import { AppDialog, LearningIcon } from '@rosie/ui'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { Gem } from '@/components/tree-demo/garden/StonePanel'
import { CORE_SUBJECTS, SUBJECTS } from '@/components/tree-demo/garden/model'
import { gemExchangeCost, gemRewardPayout } from '@/lib/time-tree/gemExchange'
import type { TreeController } from './useTimeTree'
import type { TreeData } from '@/lib/time-tree/types'

const rewards = [
  { color: 'yellow', amount: gemRewardPayout.calc, unit: '颗' },
  { color: 'blue', amount: gemRewardPayout.math, unit: '个' },
  { color: 'red', amount: gemRewardPayout.english, unit: '个' },
] as const
const rewardValue = rewards.reduce((sum, { color, amount }) => sum + starBalanceValueYuan(color, amount), 0)
const stones = [...CORE_SUBJECTS, 'life'] as const

export default function GemExchangeDialog({ tree, api, returnFocusRef, onClose, onExchanged }: {
  tree: TreeData
  api: TreeController
  returnFocusRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onExchanged: () => void
}) {
  const [cost] = useState(() => gemExchangeCost(tree.rules))
  const operation = useRef<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const currentCost = gemExchangeCost(tree.rules)
  const costChanged = currentCost.academic !== cost.academic || currentCost.life !== cost.life
  const requirements = stones.map(stone => ({ stone, count: stone === 'life' ? cost.life : cost.academic }))
  const available = Math.min(...requirements.map(({ stone, count }) => Math.floor(tree.stones[stone] / count)))
  const canConfirm = available > 0 && !costChanged

  async function confirm() {
    if (saving || api.busy || (!canConfirm && !error)) return
    setSaving(true)
    setError('')
    operation.current ??= crypto.randomUUID()
    let failure = '暂时无法确认兑换结果，请重试。'
    try {
      const result = await api.run({ kind: 'exchangeGems', gemCost: cost }, api.revision, operation.current,
        message => { failure = message })
      if (result) onExchanged()
      else setError(failure)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppDialog open closeDisabled={saving} title="换钱" icon={<LearningIcon name="wallet" size={24} />} returnFocusRef={returnFocusRef}
      onOpenChange={open => { if (!open) onClose() }}
      footer={<Flex justify="end" gap="2">
        <Button type="button" variant="soft" color="gray" disabled={saving} onClick={onClose}>取消</Button>
        <Button type="button" color="amber" disabled={api.busy || (!canConfirm && !error)} loading={saving}
          onClick={() => void confirm()}>{error ? '重试确认' : '确认兑换'}</Button>
      </Flex>}>
      <Flex direction="column" gap="3">
        <Text weight="bold">本次扣除</Text>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-2">
          {requirements.map(({ stone, count }) => <li key={stone} className="flex min-w-0 items-center gap-1">
            <Gem color={SUBJECTS[stone].color} deep={SUBJECTS[stone].deep} />
            <Flex direction="column">
              <Text size="2" weight="bold">{SUBJECTS[stone].stone} {count} 颗</Text>
              <Text size="1" color="gray">持有 {tree.stones[stone]} 颗</Text>
            </Flex>
          </li>)}
        </ul>
        <Text weight="bold">到账奖励 · 钱包面值 {formatYuan(rewardValue)}</Text>
        <Flex wrap="wrap" gap="3">
          {rewards.map(({ color, amount, unit }) => <Flex key={color} align="center" gap="1">
            <span aria-hidden="true"><ColoredStar color={color} glow={0} /></span>
            <Text size="2">{amount} {unit}{STAR_COLOR_HEX[color].shapeLabel}</Text>
          </Flex>)}
        </Flex>
        <Text size="2" color="gray">可兑换 {available} 套，每次兑换 1 套。</Text>
        {costChanged && <Text size="2" color="gray">兑换门槛已更新，请重新打开确认。</Text>}
        {error && <Text role="alert" size="2" color="red">{error}</Text>}
      </Flex>
    </AppDialog>
  )
}
