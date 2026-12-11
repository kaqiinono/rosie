'use client'

import { useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'
import { StickerCard } from '@rosie/ui'
import {
  AlertDialog,
  Badge,
  Button,
  Flex,
  Grid,
  IconButton,
  Select,
  Switch,
  Text,
  TextField,
} from '@rosie/ui/themes'
import {
  HOMEWORK_SUBJECTS,
  HOMEWORK_SUBJECT_COLORS,
  describeSchedule,
  type Homework,
  type HomeworkInput,
  type HomeworkSubject,
} from '../../homework'
import type { useHomeworkData } from '../../useHomeworkData'
import HomeworkEditor from './HomeworkEditor'

type Api = ReturnType<typeof useHomeworkData>

export default function HomeworkManager({
  api,
  notify,
  onAdd,
  onPreview,
  children,
  renderPracticeSummary,
  describeNextCourseStart,
}: {
  api: Api
  onAdd: () => void
  onPreview?: (homework: Homework) => void
  children?: ReactNode
  renderPracticeSummary?: (homework: Homework) => ReactNode
  describeNextCourseStart?: (homework: Homework) => string
  notify: (message: string) => void
}) {
  const { data } = api
  const [query, setQuery] = useState(''),
    [subject, setSubject] = useState<'all' | HomeworkSubject>('all')
  const [status, setStatus] = useState<'all' | 'enabled' | 'disabled'>('all')
  const [editing, setEditing] = useState<Homework | null>(null),
    [removing, setRemoving] = useState<Homework | null>(null)
  const [busyId, setBusyId] = useState(''),
    [deleting, setDeleting] = useState(false),
    [actionError, setActionError] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)

  const keyword = query.trim().toLocaleLowerCase()
  const rows = data
    .filter(
      (item) =>
        (subject === 'all' || item.subject === subject) &&
        (status === 'all' || item.enabled === (status === 'enabled')) &&
        (!keyword || `${item.name} ${item.notes}`.toLocaleLowerCase().includes(keyword)),
    )
    .sort((a, b) => a.priority.localeCompare(b.priority))
  const enabledCount = data.filter((item) => item.enabled).length
  const totalMinutes = data
    .filter((item) => item.enabled && item.subject !== 'life')
    .reduce((sum, item) => sum + item.estimated_minutes, 0)
  const filtering = subject !== 'all' || status !== 'all' || !!keyword

  async function save(input: HomeworkInput) {
    if (!editing) return
    await api.update(editing.id, input)
    notify('作业已更新')
  }
  async function toggle(item: Homework, enabled: boolean) {
    setBusyId(item.id)
    setActionError('')
    try {
      await api.setEnabled(item.id, enabled)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '操作失败，请重试。')
    } finally {
      setBusyId('')
    }
  }
  async function confirmRemove() {
    if (!removing) return
    setDeleting(true)
    setActionError('')
    try {
      await api.remove(removing.id)
      notify(`已删除「${removing.name}」`)
      setRemoving(null)
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : '删除失败，请重试。')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Flex direction="column" gap="4" px={{ initial: '3', sm: '5' }} py="4">
      <StickerCard as="header" tone="accent" elevation="sm" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Image src="/home-stickers/homework.webp" width={60} height={60} alt="" unoptimized className="shrink-0" />
          <div>
            <h2 className="text-text-primary text-xl font-bold">作业管理</h2>
            <p className="text-text-secondary mt-1 text-sm">共 {data.length} 项作业，已启用 {enabledCount} 项</p>
            <p className="text-text-secondary text-xs">启用的学科作业预计共 {totalMinutes} 分钟</p>
          </div>
        </div>
        <Flex wrap="wrap" gap="2">
          <Button onClick={onAdd}>新增作业</Button>
          {children && <Button asChild variant="soft" color="gray"><a href="#homework-records">查看执行记录</a></Button>}
        </Flex>
      </StickerCard>

      {children && (
        <section id="homework-records" aria-label="作业清单" tabIndex={-1} className="scroll-mt-4">
          {children}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]" role="search" aria-label="筛选作业">
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <TextField.Root
            ref={searchRef}
            type="search"
            aria-label="搜索作业名称或备注"
            placeholder="搜索作业名称或备注"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          >
            {query && (
              <TextField.Slot side="right">
                <IconButton
                  size="1"
                  variant="ghost"
                  aria-label="清空搜索"
                  onClick={() => {
                    setQuery('')
                    searchRef.current?.focus()
                  }}
                >
                  ×
                </IconButton>
              </TextField.Slot>
            )}
          </TextField.Root>
        </div>
        <Select.Root
          value={subject}
          onValueChange={(value) => setSubject(value as 'all' | HomeworkSubject)}
        >
          <Select.Trigger aria-label="按科目筛选" />
          <Select.Content>
            <Select.Item value="all">全部科目</Select.Item>
            {Object.entries(HOMEWORK_SUBJECTS).map(([value, label]) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
        <Select.Root
          value={status}
          onValueChange={(value) => setStatus(value as 'all' | 'enabled' | 'disabled')}
        >
          <Select.Trigger aria-label="按状态筛选" />
          <Select.Content>
            <Select.Item value="all">全部状态</Select.Item>
            <Select.Item value="enabled">已启用</Select.Item>
            <Select.Item value="disabled">已停用</Select.Item>
          </Select.Content>
        </Select.Root>
      </div>

      <Flex wrap="wrap" align="center" gap="2">
        <h3 className="text-text-primary text-base font-bold">作业模板</h3>
        <span role="status" className="text-text-secondary text-sm">
          {filtering ? `匹配 ${rows.length} 项` : `共 ${rows.length} 项`}
        </span>
        {filtering && (
          <Button
            size="2"
            variant="ghost"
            color="gray"
            ml="auto"
            onClick={() => {
              setQuery('')
              setSubject('all')
              setStatus('all')
            }}
          >
            重置筛选
          </Button>
        )}
      </Flex>

      {actionError && !removing && (
        <Text role="alert" size="2" color="red">
          {actionError}
        </Text>
      )}

      {rows.length > 0 ? (
        <Grid columns={{ initial: '1', sm: '2', lg: '3' }} gap="3" asChild>
          <ul>
            {rows.map((item) => (
              <li key={item.id} className="min-w-0">
                <StickerCard
                  as="article"
                  size="md"
                  elevation="sm"
                  radius="md"
                  tone={item.enabled ? 'white' : 'paper'}
                  className="flex h-full flex-col gap-3"
                  aria-label={item.name}
                >
                  <Flex align="center" justify="between" gap="2" wrap="wrap">
                    <Flex align="center" gap="1" wrap="wrap">
                      <Badge radius="full" color={HOMEWORK_SUBJECT_COLORS[item.subject]}>
                        {HOMEWORK_SUBJECTS[item.subject]}
                      </Badge>
                      <Badge radius="full" color={item.priority === 'P0' ? 'red' : 'gray'}>
                        优先级 {item.priority}
                      </Badge>
                    </Flex>
                    <Flex align="center" gap="1">
                      <Text size="1" color="gray">{item.enabled ? '已启用' : '已停用'}</Text>
                      <Switch
                        size="2"
                        checked={item.enabled}
                        disabled={busyId === item.id}
                        aria-label={`${item.enabled ? '停用' : '启用'}${item.name}`}
                        onCheckedChange={(enabled) => {
                          void toggle(item, enabled)
                        }}
                      />
                    </Flex>
                  </Flex>
                  <div className="space-y-1">
                    <h4 className="text-text-primary wrap-anywhere text-lg font-bold">{item.name}</h4>
                    <Text as="p" size="2">
                      {describeSchedule(item, { weeklyGroups: item.cycle === 'weekly' && item.subject !== 'life' })}
                    </Text>
                    <Text as="p" size="2" color="gray">
                      {item.subject === 'life' ? '不计时' : item.completion_mode
                        ? `周期预计 ${item.estimated_minutes} 分钟` : item.cycle === 'weekly'
                        ? `周目标 ${item.estimated_minutes} 分钟` : `约 ${item.estimated_minutes} 分钟`}
                    </Text>
                  </div>
                  {renderPracticeSummary?.(item)}
                  {item.notes && (
                    <Text as="p" size="2" color="gray" className="break-words whitespace-pre-wrap">
                      备注 · {item.notes}
                    </Text>
                  )}
                  <Flex align="center" wrap="wrap" gap="2" mt="auto" pt="2">
                    {onPreview && item.subject !== 'life' && (
                      <Button variant="soft" color="blue" onClick={() => onPreview(item)} aria-label={`预览${item.name}`}>
                        预览
                      </Button>
                    )}
                    <Button
                      variant="soft"
                      aria-label={`编辑${item.name}`}
                      onClick={() => setEditing(item)}
                    >
                      编辑
                    </Button>
                    <Button
                      variant="ghost"
                      color="red"
                      ml="auto"
                      aria-label={`删除${item.name}`}
                      onClick={() => {
                        setActionError('')
                        setRemoving(item)
                      }}
                    >
                      删除
                    </Button>
                  </Flex>
                </StickerCard>
              </li>
            ))}
          </ul>
        </Grid>
      ) : (
        <StickerCard variant="dashed" tone="paper" elevation="flat" className="flex flex-col items-center gap-2 py-8 text-center">
          <Text weight="bold">{data.length ? '没有匹配的作业' : '还没有作业'}</Text>
          <Text size="2" color="gray">
            {data.length
              ? '调整搜索或筛选条件试试。'
              : '新增第一项作业，设置科目、周期和预计耗时。'}
          </Text>
          {!data.length && <Button onClick={onAdd}>新增作业</Button>}
        </StickerCard>
      )}

      {editing && (
        <HomeworkEditor
          key={editing.id}
          homework={editing}
          describeNextCourseStart={describeNextCourseStart}
          onSave={save}
          onClose={() => setEditing(null)}
        />
      )}

      <AlertDialog.Root
        open={!!removing}
        onOpenChange={(open) => {
          if (!open && !deleting) setRemoving(null)
        }}
      >
        <AlertDialog.Content maxWidth="26rem">
          <AlertDialog.Title>删除作业</AlertDialog.Title>
          <AlertDialog.Description size="2">
            确定删除「{removing?.name}」吗？删除后无法恢复；只想暂时不用，可以改为停用。
          </AlertDialog.Description>
          {actionError && (
            <Text role="alert" size="2" color="red" as="p" mt="2">
              {actionError}
            </Text>
          )}
          <Flex justify="end" gap="2" mt="4">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray" disabled={deleting}>
                取消
              </Button>
            </AlertDialog.Cancel>
            <Button
              color="red"
              loading={deleting}
              disabled={deleting}
              onClick={() => {
                void confirmRemove()
              }}
            >
              删除
            </Button>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Flex>
  )
}
