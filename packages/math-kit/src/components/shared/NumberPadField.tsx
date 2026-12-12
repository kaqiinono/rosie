'use client'

import { cloneElement, useState } from 'react'
import type { ComponentPropsWithoutRef, InputHTMLAttributes, ReactElement } from 'react'
import { Popover, TextField } from '@rosie/ui/themes'
import { isNumberDraft } from '../../utils/numeric-entry'
import NumberPad, { type NumberPadMode } from './NumberPad'

type Props = Omit<ComponentPropsWithoutRef<typeof TextField.Root>,
  'value' | 'defaultValue' | 'type' | 'inputMode' | 'onChange' | 'children'> & {
  value: string | number
  onValueChange: (value: string) => void
  mode?: NumberPadMode
  maxDigit?: number
  replaceOnOpen?: boolean
  /** Preserve the original input geometry inside diagrams and Sudoku cells. */
  children?: ReactElement<InputHTMLAttributes<HTMLInputElement>>
}

/** A single active cell owns its keypad. The portal keeps it outside clipped diagrams. */
export default function NumberPadField({
  value, onValueChange, mode = 'number', maxDigit, replaceOnOpen, children,
  disabled, readOnly, maxLength, onFocus, onClick, ...props
}: Props) {
  const [open, setOpen] = useState(false)
  const [replace, setReplace] = useState(false)
  const locked = disabled || readOnly
  if (locked && open) setOpen(false)
  const label = props['aria-label'] ?? props.title ?? '填写答案'
  const limit = maxLength ?? (maxDigit != null ? 1 : undefined)

  function changeOpen(next: boolean) {
    if (next && locked) return
    if (next && !open) setReplace(Boolean(replaceOnOpen))
    setOpen(next)
  }

  function changeValue(next: string) {
    if (locked || (limit != null && next.length > limit)) return
    if (mode === 'number' && maxDigit == null && !isNumberDraft(next)) return
    setReplace(false)
    onValueChange(next)
  }

  const input = {
    type: 'text' as const,
    inputMode: 'none' as const,
    autoComplete: 'off',
    'aria-label': label,
    disabled,
    readOnly,
    maxLength: limit,
    value,
    onChange: event => changeValue(event.currentTarget.value),
    onFocus: event => {
      onFocus?.(event)
      if (!locked && (maxDigit != null || replaceOnOpen)) event.currentTarget.select()
      changeOpen(true)
    },
    onClick: event => {
      onClick?.(event)
      // Focus opens the keypad first. A tap inside the same field should keep it open.
      event.preventDefault()
      changeOpen(true)
    },
  } satisfies InputHTMLAttributes<HTMLInputElement>

  return (
    <Popover.Root modal={false} open={open && !locked} onOpenChange={changeOpen}>
      <Popover.Trigger>
        {children ? cloneElement(children, {
          ...input,
          style: open && !locked
            ? { ...children.props.style, outline: '2px solid var(--indigo-9)', outlineOffset: '-2px' }
            : children.props.style,
        }) : <TextField.Root {...props} {...input} />}
      </Popover.Trigger>
      <Popover.Content size="1" side="bottom" sideOffset={8} collisionPadding={10}
        width={maxDigit != null ? '220px' : '300px'} maxWidth="calc(100vw - 20px)"
        maxHeight="var(--radix-popover-content-available-height)" aria-label={label + '数字键盘'}
        onOpenAutoFocus={event => event.preventDefault()}
        onCloseAutoFocus={event => event.preventDefault()}>
        <NumberPad
          value={replace ? '' : String(value)}
          onValueChange={changeValue}
          mode={mode}
          maxDigit={maxDigit}
          onClose={() => changeOpen(false)}
        />
      </Popover.Content>
    </Popover.Root>
  )
}
