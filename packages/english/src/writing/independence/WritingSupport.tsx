import { Badge, Select } from '@rosie/ui/themes'
import { moveTo, withSupport } from '../tasks'
import { approaches, traits, type Approach, type Trait, type WritingContent } from '../types'
import { availableApproaches } from './approach'

interface Props {
  content: WritingContent
  update: (patch: Partial<WritingContent>) => void
}

const tips: Record<Approach, string> = {
  1: '先读一读范例，再把自己的想法记下来。',
  2: '先用问题理清想法，想好就可以开始写。',
  3: '试着自己开头。卡住时可以打开提示。',
  4: '先写完自己的想法，再去修改。需要提示时可以换个方式。',
  5: '选你想说的事，用自己的方式写。',
}

export function WritingSupport({ content, update }: Props) {
  const { approach, task } = content
  if (!approach) return null
  const options = availableApproaches(task)
  if (!options.includes(approach)) return null
  function choose(level: Approach) {
    const planning = level <= 2
    const patch = moveTo(content, planning ? 'plan' : 'draft')
    if (level === 1) patch.support = withSupport(patch.support, 'model')
    update({ ...patch, approach: level, nextHelp: null })
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {options.length > 1 ? (
        <Select.Root value={String(approach)} onValueChange={value => choose(Number(value) as Approach)}>
          <Select.Trigger aria-label="选择这篇的写作方式" color="green" variant="soft" />
          <Select.Content position="popper">
            {options.map(level => (
              <Select.Item key={level} value={String(level)}>L{level} · {approaches[level]}</Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      ) : <Badge radius="full" color="green">L{approach} · {approaches[approach]}</Badge>}
      <p className="text-text-secondary flex-1 basis-48">{tips[approach]}</p>
    </div>
  )
}

export function NextChoices({ content, update }: Props) {
  const { approach, task } = content
  if (!task.grade || task.mode === 'houhai') return null
  return (
    <div className="flex flex-wrap gap-4">
      {approach && approach < 5 && (
        <div className="space-y-1">
          <p className="text-sm font-bold">下次写这种文章（选填）</p>
          <Select.Root value={content.nextHelp ?? 'auto'}
            onValueChange={value => update({ nextHelp: value === 'auto' ? null : value as WritingContent['nextHelp'] })}>
            <Select.Trigger aria-label="下次需要多少帮助" />
            <Select.Content position="popper">
              <Select.Item value="auto">按以往练习推荐</Select.Item>
              {approach > 1 && <Select.Item value="more">多一点帮助</Select.Item>}
              <Select.Item value="same">和这次一样</Select.Item>
              {approach < 4 && <Select.Item value="less">少一点帮助</Select.Item>}
            </Select.Content>
          </Select.Root>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm font-bold">我还想练（选填）</p>
        <Select.Root value={content.practiceFocus ?? 'none'}
          onValueChange={value => update({ practiceFocus: value === 'none' ? null : value as Trait })}>
          <Select.Trigger aria-label="我想加强的写作本领" />
          <Select.Content position="popper">
            <Select.Item value="none">暂时不选</Select.Item>
            {Object.entries(traits).map(([key, label]) => (
              <Select.Item key={key} value={key}>{label}</Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
    </div>
  )
}
