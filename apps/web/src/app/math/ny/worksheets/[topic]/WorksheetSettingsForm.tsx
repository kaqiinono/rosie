'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { Button, Checkbox, IconButton, RadioGroup, TextField, Tooltip } from '@rosie/ui/themes'
import { questionCount, readSettings, settingsQuery, type LessonMenu, type WorksheetSettings } from '@rosie/math-content/utils/g2/worksheets/model'

export default function WorksheetSettingsForm({ topic, menu, initial }: {
  topic: string; menu: LessonMenu; initial: WorksheetSettings
}) {
  const [options, setOptions] = useState(initial)
  const [helpOpen, setHelpOpen] = useState(false)
  const helpButton = useRef<HTMLButtonElement>(null)
  const hasClassic = menu.groups.some(group => group.variants.some(v => v.classic))
  const isClassic = options.mode === 'classic'
  const activeOptions = isClassic
    ? { ...readSettings(menu, new URLSearchParams('mode=classic')), source: options.source }
    : options
  const total = questionCount(activeOptions)
  const invalidGroup = options.mode === 'custom' && Object.values(options.groups).some(
    g => g.variants.length && (!Number.isInteger(g.count) || g.count < 1 || g.count > 200))
  const valid = !invalidGroup && total >= 1 && total <= 200
  function updateGroup(id: string, changes: Partial<WorksheetSettings['groups'][string]>) {
    setOptions(prev => ({ ...prev, groups: { ...prev.groups, [id]: { ...prev.groups[id], ...changes } } }))
  }

  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-6 text-text-primary">
    <Button asChild size="2" variant="ghost"><Link href={'/math/ny/2/' + menu.seq + '/alltest'}>返回题库</Link></Button>
    <h1 className="text-2xl font-bold">第{menu.seq}讲 · {menu.title}</h1>
    <StickerCard size="md">
      <fieldset><legend className="mb-2 font-bold">
        <span className="inline-flex items-center gap-2">组卷方式
          <Tooltip open={helpOpen} onOpenChange={setHelpOpen} delayDuration={150} side="bottom" align="start"
            onPointerDownOutside={event => {
              if (helpButton.current?.contains(event.target as Node)) event.preventDefault()
            }}
            content={<span className="block max-w-64 space-y-1 text-sm leading-relaxed">
              <span className="block">假设你在同一主题型下勾选了 3 种变式。</span>
              <span className="block"><strong>普通卷</strong>　从中随机选 1 种，出 1 道题。</span>
              <span className="block"><strong>全变式卷</strong>　每种变式各出 1 道，共 3 道。</span>
              <span className="block"><strong>自选卷</strong>　题量由你定。设为 5 道，就从这 3 种变式中出 5 道。</span>
            </span>}>
            <IconButton ref={helpButton} type="button" size="1" radius="full" variant="soft"
              aria-label="查看组卷方式说明"
              onPointerDown={event => { if (event.pointerType === 'touch') event.preventDefault() }}
              onClick={event => { event.preventDefault(); setHelpOpen(open => !open) }}>
              <span aria-hidden="true">?</span>
            </IconButton>
          </Tooltip>
        </span>
      </legend>
        <RadioGroup.Root value={options.mode} onValueChange={value => setOptions({ ...options, mode: value as WorksheetSettings['mode'] })}>
          <RadioGroup.Item value="groups">普通卷 · 每种主题型一道</RadioGroup.Item>
          <RadioGroup.Item value="variants">全变式卷 · 每种选中的变式一道</RadioGroup.Item>
          <RadioGroup.Item value="custom">自选卷 · 分别设置各主题型题量</RadioGroup.Item>
          {hasClassic && <RadioGroup.Item value="classic">经典 24 型 · 每种各 1 题</RadioGroup.Item>}
        </RadioGroup.Root>
      </fieldset>
      <fieldset className="mt-4"><legend className="mb-2 font-bold">题目来源</legend>
        <RadioGroup.Root value={options.source} onValueChange={value => setOptions({ ...options, source: value as WorksheetSettings['source'] })}>
          <RadioGroup.Item value="generated">生成新题</RadioGroup.Item>
          <RadioGroup.Item value="bank">优先抽题库原题，缺少的变式用新题补齐</RadioGroup.Item>
        </RadioGroup.Root>
      </fieldset>
    </StickerCard>
    {!isClassic && <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto text-lg font-bold">选择变式</h2>
      {(['全选', '清空'] as const).map(action => <Button key={action} size="1" variant="soft" onClick={() => {
        setOptions(prev => ({ ...prev, groups: Object.fromEntries(menu.groups.map(group => [
          group.id, { ...prev.groups[group.id], variants: action === '全选' ? group.variants.map(v => v.id) : [] },
        ])) }))
      }}>{action}</Button>)}
    </div>}
    {!isClassic && menu.groups.map(group => {
      const selected = options.groups[group.id]
      const all = selected.variants.length === group.variants.length
      return <StickerCard key={group.id} size="md">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 font-bold">
            <Checkbox checked={all ? true : selected.variants.length ? 'indeterminate' : false}
              onCheckedChange={() => updateGroup(group.id, { variants: all ? [] : group.variants.map(v => v.id) })} />
            {group.label}
          </label>
          {options.mode === 'custom' && <label className="flex items-center gap-2 text-sm">题量
            <TextField.Root className="w-20" type="number" min={1} max={200} value={selected.count || ''}
              disabled={!selected.variants.length} aria-label={group.label + '题量'}
              onChange={e => updateGroup(group.id, { count: Number(e.target.value) })} />
          </label>}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {group.variants.map(v => <label key={v.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={selected.variants.includes(v.id)} onCheckedChange={checked => updateGroup(group.id, {
              variants: checked ? [...selected.variants, v.id] : selected.variants.filter(id => id !== v.id),
            })} />{v.label}
          </label>)}
        </div>
      </StickerCard>
    })}
    <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t-2 border-kid-line bg-kid-paper py-3">
      <span role="status">{valid ? '共 ' + total + ' 题' : '各已选题型至少 1 题，每卷共 1～200 题'}</span>
      {valid ? <Button asChild><a href={'/math/ny/worksheets/' + topic + '/print?' + settingsQuery(menu, activeOptions)}>生成试卷</a></Button>
        : <Button disabled>生成试卷</Button>}
    </div>
  </main>
}
