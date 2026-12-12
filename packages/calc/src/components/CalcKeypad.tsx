'use client'

import { Check } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'

interface Props {
  onDigit: (digit: number) => void
  onDelete: () => void
  onAction: () => void
  onDecimal?: () => void
  action: 'submit' | 'next'
  disabled?: boolean
  actionDisabled?: boolean
}

/** 输入逻辑留在各题型中，键位及触控尺寸在整轮练习中保持一致。 */
export default function CalcKeypad({
  onDigit,
  onDelete,
  onAction,
  onDecimal,
  action,
  disabled,
  actionDisabled,
}: Props) {
  const canAct = !disabled && !actionDisabled
  const keyProps = {
    type: 'button',
    size: '4',
    color: 'gray',
    highContrast: true,
    variant: 'soft',
    radius: 'large',
    'data-soft-outline': 'none',
    disabled,
  } as const

  const digitKey = (digit: number) => (
    <Button {...keyProps} key={digit} onClick={() => onDigit(digit)}>
      <span className="font-fredoka text-2xl font-bold tabular-nums">{digit}</span>
    </Button>
  )

  return (
    <div role="group" aria-label="数字键盘" className="calc-keypad">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(digitKey)}
      <div className="calc-keypad-actions">
        <Button {...keyProps} onClick={onDelete} aria-label="删除">
          <span aria-hidden className="text-xl">⌫</span>
        </Button>
        {digitKey(0)}
        {onDecimal && (
          <Button {...keyProps} onClick={onDecimal} aria-label="小数点">
            <span className="text-2xl">.</span>
          </Button>
        )}
        <Button
          {...keyProps}
          onClick={onAction}
          color={action === 'submit' && canAct ? 'green' : 'gray'}
          highContrast={action !== 'submit'}
          disabled={!canAct}
          aria-label={action === 'submit' ? '确认答案' : '下一格'}
        >
          {action === 'submit' ? <Check aria-hidden size={26} /> : <span className="text-sm">下一格</span>}
        </Button>
      </div>
    </div>
  )
}
