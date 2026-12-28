import { Button } from '@rosie/ui/themes'

type Props = {
  disabled?: boolean
  onClick: () => void
  className?: string
}

export default function WordSubmitButton({ disabled, onClick, className = '' }: Props) {
  return (
    <Button
      type="button"
      size="3"
      radius="full"
      color="amber"
      highContrast
      disabled={disabled}
      onClick={onClick}
      className={`min-h-12 text-lg font-bold tracking-wide
        enabled:bg-amber-400 enabled:text-amber-950 enabled:hover:bg-amber-300
        enabled:shadow-sticker [--kid-edge:var(--color-amber-600)] enabled:active:shadow-sticker-pressed
        disabled:bg-gray-700 disabled:text-gray-100 disabled:opacity-100 disabled:shadow-none ${className}`}
    >
      提交答案
    </Button>
  )
}
