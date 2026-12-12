'use client'

import { useState } from 'react'
import { Button, Flex, Grid, Text, TextField } from '@rosie/ui/themes'
import { TierTimeRanges } from './TierTargetsSheet'

interface Props {
  /** 题型 id（block id 或 skeleton id），用于查四档建议。 */
  targetId: string
  /** 0=不限（默认）· >0=秒数。legacy null 视作 0。 */
  value: number | null
  onChange: (v: number) => void
}

const PRESETS = [0, 1, 3, 5, 10] // 0 = 不限
const PRESET_LABEL = (v: number) => (v === 0 ? '不限' : `${v}秒`)

export default function PerTypeTimeChips({ targetId, value, onChange }: Props) {
  const eff = value ?? 0
  const isCustom = !PRESETS.includes(eff)
  const [customOpen, setCustomOpen] = useState(isCustom)

  return (
    <Flex direction="column" gap="3" className="@container w-full min-w-0">
      <Grid role="group" aria-label="每题目标时间" gap="2" className="grid-cols-3 @[26rem]:grid-cols-6">
        {PRESETS.map((seconds) => (
          <Button
            key={seconds}
            type="button"
            color="violet"
            size="2"
            variant={eff === seconds ? 'solid' : 'soft'}
            aria-pressed={eff === seconds}
            className="min-h-11 min-w-0 px-1 tabular-nums"
            onClick={() => {
              onChange(seconds)
              setCustomOpen(false)
            }}
          >
            {PRESET_LABEL(seconds)}
          </Button>
        ))}
        <Button
          type="button"
          color="violet"
          size="2"
          variant={isCustom ? 'solid' : 'soft'}
          aria-pressed={isCustom}
          aria-expanded={customOpen}
          className="min-h-11 min-w-0 px-1"
          onClick={() => {
            setCustomOpen(true)
            if (!isCustom) onChange(8)
          }}
        >
          自定义
        </Button>
      </Grid>
      {customOpen && (
        <Flex gap="2" align="center" wrap="wrap" asChild>
          <label>
            <Text size="2" weight="medium">自定义时间</Text>
            <TextField.Root
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={eff}
              color="violet"
              size="3"
              className="min-h-11 min-w-0 max-w-32 flex-1 tabular-nums"
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                const v = Number(event.target.value)
                if (Number.isFinite(v) && v >= 1) onChange(Math.min(v, 120))
              }}
            >
              <TextField.Slot side="right">秒</TextField.Slot>
            </TextField.Root>
          </label>
        </Flex>
      )}
      <TierTimeRanges targetId={targetId} emptyLabel="暂无建议耗时，请手动设置" />
    </Flex>
  )
}
