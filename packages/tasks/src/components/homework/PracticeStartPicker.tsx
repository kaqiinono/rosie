'use client'

import { useMemo, useRef, useState } from 'react'
import { FormSelect } from '@rosie/ui'
import { Flex, Switch, Text, TextField } from '@rosie/ui/themes'
import { practiceSelectionPath, type PracticeBinding, type PracticeEntryRow, type PracticeProgression } from '../../practiceEntries'
import { defaultPracticeProgression, type PracticeAmountCalculation } from '../../practiceProgression'
import { periodCourseGroups, periodCoursePath } from '../../periodCourseGroups'
import { localDate } from '../../time'
import { HOMEWORK_WEEKDAYS, HOMEWORK_WEEKDAY_ORDER } from '../../homework'

function leafLevel(row: PracticeEntryRow): string {
  if (row.values.sentenceId) return '句子'
  if (row.values.problemId) return '题目'
  if (row.values.unitId) return '单元'
  if (row.values.poemId) return '古诗'
  if (row.values.lesson || row.values.lessonKey) return '课程'
  return '开始项'
}

function practiceAmountUnit(rows: PracticeEntryRow[], courseUnit: '讲' | '课') {
  const first = rows[0]
  if (!first) return '项'
  const level = leafLevel(first)
  if (!rows.every(row => leafLevel(row) === level)) return '项'
  const units: Record<string, string> = { 句子: '句', 题目: '题', 单元: '个单元', 古诗: '首', 课程: courseUnit }
  return units[level] ?? '项'
}

function PracticeAmountHint({ calculation, unit, progression }: {
  calculation: PracticeAmountCalculation; unit: string; progression: PracticeProgression
}) {
  const { remaining, batches, amount, calendarDays } = calculation
  const current = progression.amount ?? 1
  const quotient = batches === null ? null : remaining / batches
  const rounded = quotient === null ? null : Number(quotient.toFixed(2))
  if (calendarDays) {
    const perDay = remaining / calendarDays
    return <Text as="p" size="2" color="gray" aria-live="polite">
      剩余 {remaining} {unit}，需在 {calendarDays} 天内完成，日均约 {Number(perDay.toFixed(2))} {unit}，建议每天 {Math.ceil(perDay)} {unit}。
      {batches !== calendarDays && ` 按当前每周次数，从起点可连续推进 ${batches} 批，建议每批 ${amount} ${unit}。`}
      {current > 0 && (progression.amountSource === 'manual' || current !== amount) && ` 当前使用每批 ${current} ${unit}。`}
    </Text>
  }
  return <Text as="p" size="2" color="gray" aria-live="polite">
    {batches === null ? `剩余 ${remaining} ${unit}。每天作业没有截止日，默认每批 1 ${unit}。` :
      `剩余 ${remaining} ${unit} ÷ ${batches} 个推进批次 ${quotient === rounded ? '=' : '≈'} ${rounded} ${unit}/批，向上取整后建议每批 ${amount} ${unit}。`}
    {current > 0 && (progression.amountSource === 'manual' || current !== amount) && ` 当前使用每批 ${current} ${unit}。`}
  </Text>
}

type Props = {
  value: PracticeBinding; onChange: (value: PracticeBinding) => void; purpose?: 'start' | 'content' | 'period'; courseUnit?: '讲' | '课'
  amountCalculation?: PracticeAmountCalculation | null
  customWindow?: boolean
}

export default function PracticeStartPicker({ value, onChange, purpose = 'start', courseUnit = '课', amountCalculation, customWindow = false }: Props) {
  const period = purpose === 'period'
  const isStart = purpose !== 'content'
  const progression: PracticeProgression = value.progression ?? { ...defaultPracticeProgression(localDate(), period), amountSource: 'auto' }
  const amountLabel = !progression.enabled ? '显示数量' : period ? `${progression.mode === 'weekly' ? '每周' : '每周期'}推进（${courseUnit}）` : '推进数量'
  const rows = useMemo(() => {
    if (period) {
      const sections = new Set(value.rows.map(row => row.values.section))
      const fixedSection = sections.size === 1 && !!value.rows[0]?.values.section
      return periodCourseGroups(value.rows).map(group => {
        const row = group.rows[0]
        const path = periodCoursePath(row).filter(node => !fixedSection || node.level !== '题目类型')
        return { row, path: path.map((node, index) => ({
          ...node, id: index === path.length - 1 ? `row:${group.id}` : `group:${node.level}:${node.id}`,
        })) }
      })
    }
    return value.rows.map(row => ({
      row,
      path: [...practiceSelectionPath(row).map(node => ({ ...node, id: `group:${node.level}:${node.id}` })),
        { id: `row:${row.id}`, label: row.label, level: purpose === 'content' && leafLevel(row) === '开始项' ? '内容' : leafLevel(row) }],
    }))
  }, [value.rows, period, purpose])
  const originalStart = useRef(value.startId)
  const [selected, setSelected] = useState<string[]>(() => rows.find(({ row }) => row.id === value.startId)?.path.map((node) => node.id) ?? [])
  const [query, setQuery] = useState('')
  const fallback = rows.every(({ path }) => path.length === 1)
  const visible = fallback && query.trim() ? rows.filter(({ row }) => row.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : rows
  const advanceSwitch = <Flex asChild align="center" gap="2">
    <label><Switch aria-label="自动推进课程" checked={progression.enabled}
      onCheckedChange={enabled => {
        const useAutomaticAmount = enabled && (progression.amount === 0 || (!progression.amountSource && (progression.amount ?? 1) === 1))
        onChange({ ...value, progression: {
          ...progression, enabled, ...(useAutomaticAmount ? { amountSource: 'auto' } : {}),
        } })
      }} />
      <Text size="2">自动推进</Text></label>
  </Flex>
  const controls = []
  let candidates = visible
  for (let depth = 0; candidates.length; depth++) {
    const nodes = [...new Map(candidates.flatMap(({ path }) => path[depth] ? [[path[depth].id, path[depth]] as const] : [])).values()]
    nodes.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN', { numeric: true }))
    if (!nodes.length) break
    const level = [...new Set(nodes.map((node) => node.level))].join(' / ')
    const index = depth
    controls.push(<Flex key={depth} direction="column" gap="1">
      <Flex align="center" justify="between" gap="2" wrap="wrap">
        <Text size="2">{level}</Text>
        {purpose === 'start' && nodes.every(node => node.id.startsWith('row:')) && advanceSwitch}
      </Flex>
      <FormSelect ariaLabel={level} value={selected[depth] ?? ''} options={[{ value: '', label: `请选择${level}` }, ...nodes.map((node) => ({ value: node.id, label: node.label }))]}
        onValueChange={(id) => {
          const next = id ? [...selected.slice(0, index), id] : selected.slice(0, index)
          setSelected(next)
          const leaf = rows.find(({ path }) => path.length === next.length && path.every((node, i) => node.id === next[i]))
          const startId = leaf?.row.id ?? null
          onChange({ ...value, startId,
            ...(isStart && startId && startId !== originalStart.current ? { progression } : {}),
            key: !period && startId && startId !== originalStart.current ? crypto.randomUUID() : value.key,
          })
        }} />
    </Flex>)
    if (!selected[depth]) break
    candidates = candidates.filter(({ path }) => path[depth]?.id === selected[depth] && path.length > depth + 1)
  }
  return <Flex direction="column" gap="2">
    <Flex align="center" justify="between" gap="2">
      <Text size="2" weight="bold">{purpose === 'content' ? '选择具体内容' : period ? '起始课程' : '开始位置'}</Text>
      {period && advanceSwitch}
    </Flex>
    {fallback && <TextField.Root aria-label={purpose === 'content' ? '搜索内容' : '搜索开始项'} placeholder="搜索内容名称" value={query} onChange={(e) => setQuery(e.target.value)} />}
    {controls}
    {isStart && (
      <Flex direction="column" gap="3">
        <Flex gap="3" align="end">
          {progression.enabled && <Flex direction="column" gap="1" flexGrow="1" minWidth="0">
            <Text size="2">推进方式</Text>
            <FormSelect ariaLabel="课程推进方式" value={progression.mode}
              options={[...(period ? [] : [{ value: 'daily', label: '按日推进' }]),
                { value: 'weekly', label: '按周推进' }, ...(customWindow ? [] : [{ value: 'homework', label: period ? '随作业周期推进' : '随作业推进' }])]}
              onValueChange={(mode) => onChange({ ...value, progression: { ...progression, mode: mode as PracticeProgression['mode'] } })} />
          </Flex>}
          <Flex direction="column" gap="1" width="7rem" flexShrink="0">
            <Text as="label" size="2" htmlFor="practice-advance-amount">{amountLabel}</Text>
            <TextField.Root id="practice-advance-amount" type="number" min="1" step="1"
              value={progression.amount === 0 ? '' : progression.amount ?? 1}
              onChange={(event) => onChange({ ...value, progression: {
                ...progression, amount: event.target.value === '' ? 0 : Number(event.target.value), amountSource: 'manual',
              } })} />
          </Flex>
        </Flex>
        {progression.enabled && amountCalculation && <PracticeAmountHint calculation={amountCalculation} progression={progression}
          unit={period ? courseUnit : practiceAmountUnit(value.rows.slice(-amountCalculation.remaining), courseUnit)} />}
        {!period && progression.enabled && progression.mode === 'weekly' && <Flex direction="column" gap="1" flexGrow="1" minWidth="0">
          <Text size="2">推进星期</Text>
          <FormSelect ariaLabel="推进星期" value={String(progression.weekday)}
            options={HOMEWORK_WEEKDAY_ORDER.map((day) => ({ value: String(day), label: HOMEWORK_WEEKDAYS[day] }))}
            onValueChange={(weekday) => onChange({ ...value, progression: { ...progression, weekday: Number(weekday) } })} />
        </Flex>}
      </Flex>
    )}
    {!visible.length && <Text size="2">没有匹配的内容</Text>}
    {!value.startId && <Text size="2" color="gray">{purpose === 'content' ? '选择具体内容后，下方直接展示。' : '请选择到具体开始项后保存。'}</Text>}
    {period && <Text size="1" color="gray">{!progression.enabled ? `每个周期固定使用从所选课程开始的 ${progression.amount || 1} ${courseUnit}。` :
      progression.mode === 'weekly' ? `从周期开始，每周开放接下来的 ${progression.amount || 1} ${courseUnit}。` :
        `每个作业周期使用接下来的 ${progression.amount || 1} ${courseUnit}。`}</Text>}
    {customWindow && <Text size="1" color="gray">{progression.enabled
      ? `整个日期范围内共一份作业，每${progression.mode === 'weekly' ? '周' : '天'}开放 ${progression.amount || 1} 项，已开放的内容可继续补做。`
      : '整个日期范围内共一份作业，使用所选起点的固定内容。'}</Text>}
    {purpose === 'start' && !customWindow && <Text size="1" color="gray">{!progression.enabled
      ? '关闭自动推进后，新生成的作业固定使用从所选起点开始的同一组内容。'
      : progression.mode === 'homework'
        ? `每份作业包含连续 ${progression.amount || 1} 项，每新增一份作业切换到下一组；推进日期和星期跟随作业排期，分次完成、补做或改期不重复推进。`
      : progression.mode === 'daily'
        ? `每次作业包含连续 ${progression.amount || 1} 项，每天切换到下一组；不含周末时，周六、周日不推进。`
        : `每次作业包含连续 ${progression.amount || 1} 项，每到${HOMEWORK_WEEKDAYS[progression.weekday]}切换到下一组，其余日期使用同一组。`} 保存后，新起点仅用于计划日在今天及以后的未完成作业。枯萎箱和已完成作业保留原内容。</Text>}
  </Flex>
}
