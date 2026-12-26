'use client'

import { useState } from 'react'
import { Star } from '@rosie/ui'
import { Badge, Button, Flex, Grid, Heading, Text, TextField } from '@rosie/ui/themes'
import type { CalcTimingMode } from '@rosie/core'
import { clampBonusSec, MAX_BONUS_SEC, sessionStarMultiplier } from '../utils/calc-session-policy'

type Props = {
  timingMode: CalcTimingMode
  bonusSec: number
  onChangeMode: (mode: CalcTimingMode) => void
  onChangeBonus: (seconds: number) => void
  compact?: boolean
}

const MODE_META: Record<CalcTimingMode, { label: string; description: string }> = {
  relaxed: { label: '宽松', description: '按自己的节奏作答' },
  strict: { label: '严格', description: '倒计时结束算错' },
  bonus: { label: '加时', description: '每题在目标时间上加时' },
}

const BONUS_PRESETS = [2, 3, 5]

export function BonusSecondsInput({ bonusSec, onChangeBonus }: Pick<Props, 'bonusSec' | 'onChangeBonus'>) {
  const [empty, setEmpty] = useState(false)
  return (
    <Flex align="center" gap="1">
      <TextField.Root type="number" size="3" aria-label="自定义加成秒数" className="w-20"
        inputMode="numeric" min={0} max={MAX_BONUS_SEC} value={empty ? '' : bonusSec}
        onFocus={event => event.currentTarget.select()}
        onBlur={() => setEmpty(false)}
        onChange={event => {
          const raw = event.target.value
          setEmpty(raw === '')
          if (raw !== '') onChangeBonus(clampBonusSec(Number(raw)))
        }} />
      <Text size="2">秒（0–{MAX_BONUS_SEC}）</Text>
    </Flex>
  )
}

function starBonusLine(mode: CalcTimingMode, bonusSec: number): string {
  if (mode === 'relaxed') return '星星 ×1.0'
  if (mode === 'strict') return '星星 ×1.2'
  const multiplier = sessionStarMultiplier(mode, bonusSec)
  return `星星 ×${multiplier.toFixed(2).replace(/0$/, '')}`
}

export default function SessionTimingControls({
  timingMode,
  bonusSec,
  onChangeMode,
  onChangeBonus,
  compact = false,
}: Props) {
  const [customSelected, setCustomSelected] = useState(false)
  const customOpen = customSelected || !BONUS_PRESETS.includes(bonusSec)

  return (
    <Flex direction="column" gap="2">
      <Flex justify="between" align="center" gap="2" wrap="wrap">
        <Heading as="h3" size={compact ? '3' : '4'} weight="bold">
          {compact ? '计时模式' : '本次计时模式'}
        </Heading>
        {compact ? (
          <Badge color="amber" size="2" radius="full" highContrast>
            <Star size={15} fill="#facc15" aria-hidden />
            {starBonusLine(timingMode, bonusSec)}
          </Badge>
        ) : (
          <Text size="2" weight="bold" color="amber" highContrast>{starBonusLine(timingMode, bonusSec)}</Text>
        )}
      </Flex>
      <Grid gap="2" role="group" aria-label="本次计时模式"
        className={compact ? 'grid-cols-3' : 'grid-cols-1 @[26rem]:grid-cols-3'}>
        {(Object.keys(MODE_META) as CalcTimingMode[]).map(mode => {
          const selected = timingMode === mode
          return <Button key={mode} type="button" size="3" color={selected ? 'violet' : 'gray'} radius="large"
            variant={selected ? 'solid' : 'soft'} aria-pressed={selected} data-soft-outline="none"
            className={compact ? 'min-h-11 min-w-0' : 'h-auto min-h-12 min-w-0 whitespace-normal px-2 py-2 text-center'}
            onClick={() => onChangeMode(mode)}>
            <Flex direction="column" gap="1" align="center">
              <Text size="3" className="font-semibold">{MODE_META[mode].label}</Text>
              {!compact && <Text size="1" weight="regular">{MODE_META[mode].description}</Text>}
            </Flex>
          </Button>
        })}
      </Grid>
      {compact && <Text size="2" color="gray" aria-live="polite">{MODE_META[timingMode].description}</Text>}
      {timingMode === 'bonus' && (
        <Flex gap="2" wrap="wrap" align="center">
          <Text size="2" weight="bold">加成秒数</Text>
          {BONUS_PRESETS.map(seconds => (
            <Button key={seconds} type="button" size="3" color="violet"
              variant={!customOpen && bonusSec === seconds ? 'solid' : 'soft'}
              aria-pressed={!customOpen && bonusSec === seconds}
              onClick={() => { setCustomSelected(false); onChangeBonus(seconds) }}>+{seconds}秒</Button>
          ))}
          <Button type="button" size="3" color="violet" variant={customOpen ? 'solid' : 'soft'}
            aria-pressed={customOpen} onClick={() => setCustomSelected(true)}>自定义</Button>
          {customOpen && (
            <BonusSecondsInput bonusSec={bonusSec} onChangeBonus={seconds => {
              setCustomSelected(true)
              onChangeBonus(seconds)
            }} />
          )}
        </Flex>
      )}
    </Flex>
  )
}
