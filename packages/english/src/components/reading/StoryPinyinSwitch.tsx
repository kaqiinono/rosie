'use client'

import { useHydrated, useLocalStorage } from '@rosie/core'
import { Languages } from '@rosie/ui'
import { Switch } from '@rosie/ui/themes'

export function useStoryPinyinPreference() {
  const hydrated = useHydrated()
  const [saved, setSaved] = useLocalStorage<boolean>('story_zh_show_pinyin', true)
  return [!hydrated || saved !== false, setSaved] as const
}

export default function StoryPinyinSwitch({ checked, onCheckedChange, label = '显示拼音' }: {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label?: string
}) {
  return (
    <label title={label} className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-bold text-text-primary">
      <Switch checked={checked} onCheckedChange={onCheckedChange} color="orange" aria-label={label} />
      <span className="story-toolbar-icon"><Languages aria-hidden size={18} /></span>
      <span className="story-toolbar-label">{label}</span>
    </label>
  )
}
