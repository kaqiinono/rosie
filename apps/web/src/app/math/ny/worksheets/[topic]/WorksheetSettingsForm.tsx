'use client'

import Link from 'next/link'
import { useId, useRef, useState, type ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'
import { Button, Checkbox, IconButton, RadioGroup, TextField, Tooltip } from '@rosie/ui/themes'
import { isGeneratedPractice, questionCount, readSettings, settingsQuery, type LessonMenu, type WorksheetSettings } from '@rosie/math-content/utils/g2/worksheets/model'

function WorksheetHelp({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  return <Tooltip open={open} onOpenChange={setOpen} delayDuration={150} side="bottom" align="start"
    onPointerDownOutside={event => {
      if (trigger.current?.contains(event.target as Node)) event.preventDefault()
    }}
    content={<span className="block max-w-72 space-y-1 text-sm leading-relaxed">{children}</span>}>
    <IconButton ref={trigger} type="button" size="1" radius="full" variant="soft" aria-label={label}
      onPointerDown={event => { if (event.pointerType === 'touch') event.preventDefault() }}
      onClick={event => { event.preventDefault(); setOpen(current => !current) }}>
      <span aria-hidden="true">?</span>
    </IconButton>
  </Tooltip>
}

export default function WorksheetSettingsForm({ topic, menu, initial }: {
  topic: string; menu: LessonMenu; initial: WorksheetSettings
}) {
  const [options, setOptions] = useState(() => isGeneratedPractice(initial.mode)
    ? { ...readSettings(menu, new URLSearchParams()), mode: initial.mode }
    : initial)
  const modeId = useId()
  const hasClassic = menu.groups.some(group => group.variants.some(v => v.classic))
  const exampleGroup = menu.groups.find(group => group.variants.length >= 2)
  const exampleVariants = exampleGroup?.variants.slice(0, 2).map(v => `「${v.label}」`).join('和')
  const focusVariant = exampleGroup?.variants[1]?.label ?? menu.groups[0]?.variants[0]?.label
  const modes: { value: WorksheetSettings['mode']; title: string; description: string; example?: string }[] = [
    {
      value: 'groups', title: '普通卷',
      description: `适合各类都练一点。从每个已选大类中抽一种问法。本讲可选${menu.groups.map(group => group.label).join('、')}。`,
      example: exampleVariants && `例如勾选${exampleVariants}，这一大类会从中抽一种。`,
    },
    {
      value: 'variants', title: '全变式卷',
      description: '适合把选中的具体问法逐个练到。',
      example: exampleVariants && `例如勾选${exampleVariants}，两种问法都会出现。`,
    },
    {
      value: 'custom', title: '自选卷',
      description: '适合集中练薄弱题型。先勾想练的变式，再给想加强的大类设练习量。',
      example: focusVariant && `例如只勾「${focusVariant}」，就专练这个问法。`,
    },
  ]
  if (hasClassic) modes.push({
    value: 'classic', title: '经典 24 型', description: '适合把原来的鸡兔同笼题型完整复习一遍。',
    example: '例如「头和＋腿和」「鸡兔互换」都会练到。',
  })
  if (menu.groupingPractice?.length) modes.push({
    value: 'grouping-practice', title: '分组练习', description: '只练怎样根据头数或腿数关系配成一组。',
    example: '例如「兔是鸡的 2 倍」，画出 1 只鸡和 2 只兔这一组。',
  })
  if (menu.supplementPractice) modes.push({
    value: 'supplement-practice', title: '补充条件专项', description: '已会分组后，练习用总数、差、倍数或范围求出原来的鸡兔只数。',
    example: '例如「兔是鸡的 2 倍」，再给「一共 21 只」，求出鸡 7 只、兔 14 只。',
  })
  modes.push(...(menu.practices ?? []).map(({ mode, title, description, example }) => ({ value: mode, title, description, example })))
  const generatedPractice = isGeneratedPractice(options.mode)
  const fixedMode = options.mode === 'classic' || generatedPractice
  const activeOptions = fixedMode
    ? readSettings(menu, new URLSearchParams({ mode: options.mode, source: options.source }))
    : options
  const total = questionCount(activeOptions)
  const isMultiPart = options.mode === 'supplement-practice' || options.mode === 'balance-calculation'
  const invalidGroup = options.mode === 'custom' && Object.values(options.groups).some(
    g => g.variants.length && (!Number.isInteger(g.count) || g.count < 1 || g.count > 200))
  const valid = !invalidGroup && total >= 1 && total <= 200
  function updateGroup(id: string, changes: Partial<WorksheetSettings['groups'][string]>) {
    setOptions(prev => ({ ...prev, groups: { ...prev.groups, [id]: { ...prev.groups[id], ...changes } } }))
  }

  return <main className="mx-auto max-w-2xl space-y-4 px-4 py-6 text-text-primary">
    <Button asChild size="2" variant="ghost"><Link href={`/math/ny/${menu.grade ?? 2}/${menu.seq}/alltest`}>返回题库</Link></Button>
    <h1 className="text-2xl font-bold">第{menu.seq}讲 · {menu.title}</h1>
    <StickerCard size="md">
      <fieldset>
        <legend className="mb-2 font-bold">
          <span className="inline-flex items-center gap-2">
            <span id={`${modeId}-legend`}>组卷方式</span>
            <WorksheetHelp label="查看大类和变式说明">
              <span className="block">大类把相近的题放在一起，变式是大类里的具体问法。</span>
              {exampleGroup && <span className="block">例如「{exampleGroup.label}」里的{exampleVariants}就是两种变式。</span>}
              <span className="block">只换数字，仍是同一种变式。</span>
            </WorksheetHelp>
          </span>
        </legend>
        <RadioGroup.Root aria-labelledby={`${modeId}-legend`} value={options.mode}
          onValueChange={value => setOptions({ ...options, mode: value as WorksheetSettings['mode'] })}>
          {modes.map(({ value, title, description, example }) => <div key={value} className="flex items-center gap-2">
            <RadioGroup.Item value={value}>{title}</RadioGroup.Item>
            <WorksheetHelp label={`查看${title}说明`}>
              <span className="block">{description}</span>
              {example && <span className="block">{example}</span>}
            </WorksheetHelp>
          </div>)}
        </RadioGroup.Root>
      </fieldset>
      {!generatedPractice && <fieldset className="mt-4"><legend className="mb-2 font-bold">题目来源</legend>
        <RadioGroup.Root value={options.source} onValueChange={value => setOptions({ ...options, source: value as WorksheetSettings['source'] })}>
          <RadioGroup.Item value="generated">生成新题</RadioGroup.Item>
          <RadioGroup.Item value="bank">优先抽题库原题，缺少的变式用新题补齐</RadioGroup.Item>
        </RadioGroup.Root>
      </fieldset>}
    </StickerCard>
    {!fixedMode && <div className="flex flex-wrap items-center gap-2">
      <h2 className="mr-auto text-lg font-bold">选择变式</h2>
      {(['全选', '清空'] as const).map(action => <Button key={action} size="1" variant="soft" onClick={() => {
        setOptions(prev => ({ ...prev, groups: Object.fromEntries(menu.groups.map(group => [
          group.id, { ...prev.groups[group.id], variants: action === '全选' ? group.variants.map(v => v.id) : [] },
        ])) }))
      }}>{action}</Button>)}
    </div>}
    {!fixedMode && menu.groups.map(group => {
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
      <span role="status">{valid ? `共 ${total} ${isMultiPart ? '小问' : '题'}` : '各已选题型至少 1 题，每卷共 1～200 题'}</span>
      {valid ? <Button asChild><a href={'/math/ny/worksheets/' + topic + '/print?' + settingsQuery(menu, activeOptions)}>生成试卷</a></Button>
        : <Button disabled>生成试卷</Button>}
    </div>
  </main>
}
