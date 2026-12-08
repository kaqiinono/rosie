'use client'
import Link from 'next/link'
import { useState } from 'react'
import { Button, Flex, Select, Text } from '@rosie/ui/themes'
import { bindEntry, type PracticeBinding } from '../../practiceEntries'
import type { HomeworkSubject } from '../../homework'
import { refreshPracticeBinding } from '../../periodCourseGroups'
import type { PracticeAmountCalculation } from '../../practiceProgression'
import type { usePracticeEntries } from '../../usePracticeEntries'
import PracticeStartPicker from './PracticeStartPicker'

type Props = {
  period?: boolean
  customWindow?: boolean
  subject: HomeworkSubject
  value: PracticeBinding | null
  amountCalculation: PracticeAmountCalculation | null
  courseStartHint?: string
  resetPending: boolean
  resetStartDate: string | null
  enabled: boolean
  catalog: ReturnType<typeof usePracticeEntries>
  onChange: (value: PracticeBinding | null, reset?: boolean) => void
}
export default function PracticeEntryPicker({ subject, value, catalog, onChange, amountCalculation, courseStartHint,
  resetPending, resetStartDate, enabled, period = false, customWindow = false }: Props) {
  const { data, isLoading, error, refresh } = catalog
  const [message, setMessage] = useState('')
  const entries = data.filter((item) => item.subject === subject)
  const storedEntry = data.find((item) => item.id === value?.entryId)
  const mismatched = !!storedEntry && storedEntry.subject !== subject
  const entry = entries.find((item) => item.id === value?.entryId)
  const startRow = value?.rows.find(row => row.id === value.startId)
  function choose(id: string) {
    setMessage('')
    if (id === 'none') { onChange(null); return }
    if (id === value?.entryId) return
    const selected = entries.find((item) => item.id === id)
    if (!selected) return
    try { onChange({ ...bindEntry(selected, selected.rows[0]?.id ?? null), startId: null, progression: value?.progression }) }
    catch (cause) { setMessage(cause instanceof Error ? cause.message : '入口无效') }
  }
  return <Flex direction="column" gap="2">
    <Text weight="bold" size="2">练习入口</Text>
    {isLoading ? <Text role="status">正在读取入口…</Text> : error ? <Button type="button" variant="soft" onClick={() => void refresh()}>读取失败，重试</Button> :
      <Select.Root value={mismatched ? 'none' : value?.entryId ?? 'none'} onValueChange={choose}>
        <Select.Trigger aria-label="练习入口" />
        <Select.Content>
          <Select.Item value="none">不设置入口</Select.Item>
          {value && !storedEntry && <Select.Item value={value.entryId}>{value.name}（已删除，使用已保存内容）</Select.Item>}
          {entries.map((item) => <Select.Item key={item.id} value={item.id}>{item.name}</Select.Item>)}
        </Select.Content>
      </Select.Root>}
    {mismatched && <Flex direction="column" gap="1"><Text size="2" color="red">原入口不属于当前科目，请重新选择。</Text><Button type="button" variant="soft" onClick={() => onChange(null)}>移除原入口</Button></Flex>}
    {!mismatched && !!value?.rows.length && <PracticeStartPicker key={`${value.key}:${period}`} purpose={period ? 'period' : 'start'} customWindow={customWindow} courseUnit={subject === 'math' ? '讲' : '课'} value={value} amountCalculation={amountCalculation} onChange={onChange} />}
    {!mismatched && !resetPending && courseStartHint && <Text as="p" size="2" weight="medium" aria-live="polite">{courseStartHint}</Text>}
    {entry && value && <Button type="button" size="1" variant="soft" onClick={() => {
      try {
        const updated = refreshPracticeBinding(value, entry, period)
        onChange(updated, true)
        setMessage('')
      }
      catch (cause) { setMessage(cause instanceof Error ? cause.message : '同步失败') }
    }}>同步入口内容并重设起点</Button>}
    {message ? <Text size="2" role="alert">{message}</Text> : resetPending && !mismatched && <Flex direction="column" gap="1" role="status">
      <Text as="p" size="2">
        {resetStartDate ? <>保存后，从 <Text weight="bold"><time dateTime={resetStartDate}>{resetStartDate}</time></Text> 起应用新起点。</>
          : enabled ? '当前没有可应用新起点的排期。' : '作业已停用，启用后才会安排新起点。'}
      </Text>
      {startRow ? <Text as="p" size="2" className="wrap-anywhere">
        <Text weight="bold">清单起点</Text> {startRow.label}
      </Text> : !!value?.rows.length && <Text as="p" size="2">请从同步后的清单选择起点。</Text>}
    </Flex>}
    <Button type="button" variant="ghost" asChild><Link href={`/setting/task-entries?subject=${subject}`}>管理练习入口</Link></Button>
  </Flex>
}
