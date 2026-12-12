import { ArrowIcon } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'

export default function StrokeNavigator({ count, focus, names, onChange }: {
  count: number
  focus?: number
  names: readonly string[]
  onChange: (stroke: number | undefined) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {focus !== undefined && <>
        <Button type="button" size="3" variant="soft" color="orange" aria-label="上一笔"
          disabled={focus === 0} onClick={() => onChange(focus - 1)}>
          <ArrowIcon className="rotate-180" size={18} />
        </Button>
        <span className="text-sm font-bold tabular-nums" role="status">
          第 {focus + 1} / {count} 笔{names[focus] && <span className="text-orange-800"> · {names[focus]}</span>}
        </span>
        <Button type="button" size="3" variant="soft" color="orange" aria-label="下一笔"
          disabled={focus + 1 >= count} onClick={() => onChange(focus + 1)}>
          <ArrowIcon size={18} />
        </Button>
      </>}
      <Button type="button" size="3" variant="soft" color="orange"
        onClick={() => onChange(focus === undefined ? 0 : undefined)}>
        {focus === undefined ? '逐笔对照' : '看整字'}
      </Button>
    </div>
  )
}
