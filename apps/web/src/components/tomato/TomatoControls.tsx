import type { ComponentProps } from 'react'

export function TomatoButton(props: ComponentProps<'button'>) {
  // native-ok: preserve the original tomato controls and their sizing
  return <button type="button" {...props} />
}

export function TomatoInput(props: ComponentProps<'input'>) {
  // native-ok: preserve the original tomato form and range styles
  return <input {...props} />
}

export function TomatoSelect(props: ComponentProps<'select'>) {
  // native-ok: preserve the original tomato settings control
  return <select {...props} />
}
