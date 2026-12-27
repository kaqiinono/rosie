import { Button } from '@rosie/ui/themes'

type RetryProps<T> = {
  current: T[]
  all: T[]
  disabled?: boolean
  onRetry: (items: T[]) => void
}

export function RetryActions<T>({ current, all, disabled, onRetry }: RetryProps<T>) {
  return <div className="flex flex-wrap justify-center gap-2">
    <Button color="orange" size="3" className="min-h-11" disabled={disabled || !current.length}
      onClick={() => onRetry(current)}>重练本次错题 {current.length}</Button>
    <Button color="red" variant="soft" size="3" className="min-h-11" disabled={disabled || !all.length}
      onClick={() => onRetry(all)}>重练专项全部错题 {all.length}</Button>
  </div>
}
