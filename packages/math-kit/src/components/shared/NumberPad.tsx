'use client'

import { useState, type ReactNode } from 'react'
import { ChevronDown, Delete } from 'lucide-react'
import { Button } from '@rosie/ui/themes'

export type NumberPadMode = 'number' | 'digits' | 'operation' | 'list' | 'set' | 'fraction' | 'remainder'

interface NumberPadProps {
  value: string
  onValueChange: (value: string) => void
  onClose: () => void
  /** Optional two-row action in place of the standard dismiss key. */
  actionKey?: ReactNode
  mode?: NumberPadMode
  /** One tap replaces a single Sudoku or weekday cell. */
  maxDigit?: number
  disabled?: boolean
}

export default function NumberPad({
  value, onValueChange, onClose, actionKey, mode = 'number', maxDigit, disabled,
}: NumberPadProps) {
  const [letters, setLetters] = useState(false)
  const list = mode === 'list' || mode === 'set'
  const single = maxDigit != null
  const digitsOnly = mode === 'digits' || mode === 'operation'
  const token = value.split(/[、,，/…\s]/).at(-1) ?? ''
  const keyProps = {
    type: 'button',
    size: '3',
    variant: 'soft',
    color: 'indigo',
    radius: 'large',
    'data-soft-outline': 'none',
    disabled,
    className: 'min-h-11 min-w-0 touch-manipulation px-1 select-none',
  } as const

  function digitKey(digit: string) {
    return (
      <Button {...keyProps} key={digit} onClick={() => {
        onValueChange(single ? digit : value + digit)
        if (single) onClose()
      }}>
        <span className="font-fredoka text-2xl font-bold tabular-nums">{digit}</span>
      </Button>
    )
  }

  const erase = (
    <Button {...keyProps} color="gray" aria-label="退格" disabled={disabled || !value}
      onClick={() => {
        onValueChange(single ? '' : value.slice(0, -1))
        if (single) onClose()
      }}>
      <Delete aria-hidden size={22} />
    </Button>
  )
  const hide = (
    <Button {...keyProps} color="gray" aria-label="收起数字键盘" onClick={onClose}>
      <span className="flex flex-col items-center text-xs leading-tight">
        <ChevronDown size={16} aria-hidden />收起
      </span>
    </Button>
  )
  const separator = (
    <Button {...keyProps} aria-label="分隔答案" disabled={disabled || !token}
      onClick={() => onValueChange(value + '、')}>、</Button>
  )

  function symbolKey(symbol: string, label: string, blocked = false) {
    return (
      <Button {...keyProps} aria-label={label} disabled={disabled || blocked}
        onClick={() => onValueChange(value + (symbol === '.' && (!token || token === '-') ? '0.' : symbol))}>
        <span className="text-xl">{symbol}</span>
      </Button>
    )
  }

  return (
    <div role="group" aria-label="数字键盘" data-number-pad=""
      className="w-full space-y-2" onMouseDown={event => event.preventDefault()}>
      {mode === 'set' && (
        <Button {...keyProps} size="2" color="gray" onClick={() => setLetters(!letters)}>
          {letters ? '切换到数字' : '切换到字母'}
        </Button>
      )}
      {letters ? (
        <div className="grid grid-cols-5 gap-1">
          {Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').map(digitKey)}
          {separator}{erase}{hide}
        </div>
      ) : single ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: maxDigit }, (_, index) => digitKey(String(index + 1)))}
          {erase}{hide}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {mode === 'operation' && (
            <>
              {symbolKey('×', '乘号')}
              {symbolKey('÷', '除号')}
              {symbolKey('?', '问号')}
              {symbolKey('总', '总')}
            </>
          )}
          {['1', '2', '3'].map(digitKey)}
          {erase}
          {['4', '5', '6'].map(digitKey)}
          <Button {...keyProps} color="gray" disabled={disabled || !value}
            onClick={() => onValueChange('')}><span className="text-sm">清空</span></Button>
          {['7', '8', '9'].map(digitKey)}
          {list ? separator : (
            <div className="row-span-2 grid [&>button]:h-full">{actionKey ?? hide}</div>
          )}
          {digitsOnly ? (
            <div className="col-span-3 grid">{digitKey('0')}</div>
          ) : (
            <>
              <Button {...keyProps} aria-label="切换正负号" onClick={() => {
                const prefix = value.slice(0, value.length - token.length)
                onValueChange(prefix + (token.startsWith('-') ? token.slice(1) : '-' + token))
              }}><span className="text-xl">±</span></Button>
              {digitKey('0')}
              {mode === 'fraction' ? symbolKey('/', '分数线', !/^-?\d+$/.test(value))
                : mode === 'remainder' ? symbolKey('…', '余数', !/^-?\d+$/.test(value))
                : symbolKey('.', '小数点', token.includes('.'))}
            </>
          )}
          {list && hide}
        </div>
      )}
    </div>
  )
}
