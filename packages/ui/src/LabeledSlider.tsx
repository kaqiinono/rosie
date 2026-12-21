'use client'

import * as Slider from '@radix-ui/react-slider'
import type { SliderProps } from '@radix-ui/themes'
import clsx from 'clsx'

type Props = Omit<React.ComponentPropsWithoutRef<typeof Slider.Root>,
  'asChild' | 'children' | 'color' | 'value' | 'defaultValue'> & {
  size: '1' | '2' | '3'
  color?: SliderProps['color']
  value: [number]
  'aria-label': string
  'aria-valuetext': string
}

// Themes exposes ARIA props on Root only. Keep its surface styling and label the focusable Thumb.
export function LabeledSlider({
  'aria-label': label, 'aria-valuetext': valueText, size, color, className, ...props
}: Props) {
  return (
    <Slider.Root {...props} data-accent-color={color}
      className={clsx('rt-SliderRoot rt-variant-surface', `rt-r-size-${size}`, className)}>
      <Slider.Track className="rt-SliderTrack">
        <Slider.Range className="rt-SliderRange" data-inverted={props.inverted ? '' : undefined} />
      </Slider.Track>
      <Slider.Thumb className="rt-SliderThumb" aria-label={label} aria-valuetext={valueText} />
    </Slider.Root>
  )
}
