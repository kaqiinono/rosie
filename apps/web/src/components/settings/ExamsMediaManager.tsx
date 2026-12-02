'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ExamListeningDirectoryRequest, ExamMediaEditor, ExamMediaSaveReceipt, ExamMediaSaveRequest } from '@rosie/exams'
import { AppDialog, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Box, Button, Flex, Grid, Heading, Text } from '@rosie/ui/themes'
import type { SyncDirectoryList } from '@/app/api/baidu/sync/directories/route'
import type { ExamAdminListItem, ExamPage } from '@/lib/exams/contracts'
import { examListeningParts, isExamAudioFile, matchExamListeningAudio } from '@/lib/exams/listeningMedia'
import type { LessonAudioPick } from '@/lib/english-audio-types'
import { DirectoryChooser, type SyncChosenDirectory } from './SyncDirectoryChooser'
import { SyncPending, SyncSelect, useSyncConfirmation } from './SyncControls'
import { examSyncRequest, invalidateOtherExamSyncEditors, useExamSyncQuery } from './ExamSyncRequest'
import { EnglishFileList, useEnglishFileInventory } from './EnglishAudioFiles'

type Props = { userId: string; paths: SyncDirectoryList }
type BindingEdits = Pick<ExamMediaSaveRequest, 'picks' | 'removeSlotIds' | 'updates'>
type BindingChange = { body: ExamMediaSaveRequest; success: string; receipt?: ExamMediaSaveReceipt }
type DirectoryReceipt = { listeningDirectoryVersion: string; listeningDirectory: NonNullable<ExamMediaEditor['listeningDirectory']> }

function subscribeExamMediaLocation() {
  return () => undefined
}

function examMediaLocationSearch() {
  return window.location.search
}

function emptyExamMediaLocationSearch() {
  return ''
}

function readExamMediaLocation(search: string) {
  const params = new URLSearchParams(search)
  const revisionId = params.get('revisionId') ?? ''
  const sectionId = params.get('sectionId')
  const partNumber = params.get('partNumber')
  return {
    revisionId,
    part: sectionId && partNumber ? `${sectionId}:${partNumber}` : '',
    slot: params.get('slotId') ?? '',
  }
}

function Editor({ initial, userId, paths, replace, invalidate, reload, refreshing, initialPart, initialSlot }: Props & {
  initial: ExamMediaEditor
  initialPart: string
  initialSlot: string
  replace: (editor: ExamMediaEditor) => void
  invalidate: () => void
  reload: (onLoaded: () => void) => Promise<void>
  refreshing: boolean
}) {
  const [saved, setSaved] = useState(initial)
  const parts = examListeningParts(saved.parts, saved.slots)
  const slots = [...new Map(parts.flatMap(part => part.slots.map(slot => [slot.id, slot] as const))).values()]
  const directory = saved.listeningDirectory
  const main = directory && directory.generation === paths.generation && paths.directories.some(root => root.id === directory.directory_id)
    ? directory : null
  const [choosing, setChoosing] = useState(!main)
  const [target, setTarget] = useState(() => slots.find(slot => slot.id === initialSlot)?.id
    ?? parts.find(part => initialPart === `${part.sectionId}:${part.partNumber}`)?.slots[0]?.id ?? '')
  const [change, setChange] = useState<BindingChange | null>(null)
  const [bindingNotice, setBindingNotice] = useState<{ text: string; error?: boolean } | null>(null)
  const [directoryMessage, setDirectoryMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [operation, setOperation] = useState<'directory' | 'binding' | 'preview' | ''>('')
  const [preview, setPreview] = useState<{ slotId: string; name: string } | null>(null)
  const [previewError, setPreviewError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const invalidateOnLeave = useRef<(() => void) | null>(null)
  const fileHeading = useRef<HTMLHeadingElement>(null)
  const directoryRetry = useRef<{ key: string; requestId: string } | null>(null)
  const { confirm, dialog } = useSyncConfirmation()
  const inventory = useEnglishFileInventory(userId, paths.generation, slots.length ? main : null)
  useEffect(() => () => {
    pending.current?.abort()
    invalidateOnLeave.current?.()
  }, [])
  const busy = Boolean(operation) || refreshing
  const blocked = busy || Boolean(change)
  const unmatched = slots.filter(slot => !slot.binding)
  const active = slots.find(slot => slot.id === target) ?? unmatched[0]
  async function saveDirectory(value: SyncChosenDirectory) {
    if (pending.current || blocked) return
    const payload: Omit<ExamListeningDirectoryRequest, 'requestId'> = {
      revisionId: saved.revisionId, expectedVersion: saved.version, accountGeneration: paths.generation,
      expectedDirectoryVersion: saved.listeningDirectoryVersion,
      directoryId: value.directory_id, mainPath: value.path,
    }
    const key = JSON.stringify(payload)
    if (directoryRetry.current?.key !== key) directoryRetry.current = { key, requestId: crypto.randomUUID() }
    const controller = new AbortController()
    pending.current = controller
    setOperation('directory'); setDirectoryMessage(null)
    try {
      const receipt = await examSyncRequest<DirectoryReceipt>(userId, '/api/baidu/sync/exams', {
        method: 'POST', body: { ...payload, requestId: directoryRetry.current.requestId }, signal: controller.signal,
      })
      if (!controller.signal.aborted) {
        const next = { ...saved, ...receipt }
        setSaved(next); replace(next); setChoosing(false); directoryRetry.current = null
        setDirectoryMessage({ text: '听力目录已保存。' })
      }
    } catch (error) {
      if (!controller.signal.aborted) setDirectoryMessage({ text: error instanceof Error ? error.message : '请重试。', error: true })
    } finally {
      if (pending.current === controller) { pending.current = null; if (!controller.signal.aborted) setOperation('') }
    }
  }
  function autoMatch() {
    if (!inventory.ready || blocked) return
    const matches = matchExamListeningAudio(parts, saved.testNumber, inventory.files, {}, [])
    const picks = Object.values(matches).map(({ slotId, fileId, path }) => ({ slotId, fileId, path, reviewed: true }))
    if (!picks.length) {
      setBindingNotice({ text: '没有可唯一匹配的音轨，请手动选择。' })
      return
    }
    changeBindings({ picks }, `已绑定 ${picks.length} 条音轨。`)
  }
  function bindFile(file: LessonAudioPick) {
    if (!active || !isExamAudioFile(file.path)) return
    changeBindings({ picks: [{ slotId: active.id, fileId: file.file_id, path: file.path, reviewed: true }] },
      active.binding ? '已更换听力音轨。' : '已绑定听力音轨。')
  }
  function changeBindings(edits: BindingEdits, success: string) {
    if (!main || pending.current || blocked) return
    const body: ExamMediaSaveRequest = {
      ...edits, revisionId: saved.revisionId, scope: 'listening', expectedVersion: saved.version,
      expectedBindingRevisionId: saved.bindingRevisionId, accountGeneration: paths.generation,
      directoryId: main.directory_id, mainPath: main.path, requestId: crypto.randomUUID(),
    }
    void saveBindingChange({ body, success })
  }
  async function saveBindingChange(attempt: BindingChange) {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setOperation('binding')
    setChange(attempt)
    setBindingNotice(attempt.receipt ? { text: attempt.success } : null)
    invalidateOnLeave.current = () => {
      invalidate()
      invalidateOtherExamSyncEditors(userId, attempt.body.revisionId)
    }
    try {
      if (!attempt.receipt) {
        const receipt = await examSyncRequest<ExamMediaSaveReceipt>(userId, '/api/baidu/sync/exams', {
          method: 'PUT', body: attempt.body, signal: controller.signal,
        })
        if (receipt?.revisionId !== attempt.body.revisionId) throw Error('未收到有效的保存回执。')
        invalidateOtherExamSyncEditors(userId, receipt.revisionId)
        if (controller.signal.aborted) return
        attempt = { ...attempt, receipt }
        setChange(attempt)
        setBindingNotice({ text: attempt.success })
      }
      const nextUrl = '/api/baidu/sync/exams?' + new URLSearchParams({ revisionId: attempt.body.revisionId })
      const next = await examSyncRequest<ExamMediaEditor>(userId, nextUrl, { signal: controller.signal })
      if (next?.revisionId !== attempt.body.revisionId) throw Error('未收到更新后的听力资源。')
      if (!controller.signal.aborted) {
        setSaved(next)
        replace(next)
        invalidateOnLeave.current = null
        setChange(null)
        if (attempt.body.picks.length) setTarget('')
      }
    } catch (error) {
      if (!controller.signal.aborted) setBindingNotice({
        text: (attempt.receipt ? `${attempt.success}资源列表刷新失败。` : '未能确认听力绑定变更。')
          + (error instanceof Error ? error.message : '请重试。'),
        error: true,
      })
    } finally {
      if (pending.current === controller) { pending.current = null; if (!controller.signal.aborted) setOperation('') }
    }
  }
  async function showPreview(slot: ExamMediaEditor['slots'][number]) {
    if (!slot.binding || pending.current || blocked) return
    const controller = new AbortController()
    pending.current = controller
    setOperation('preview'); setPreviewError('')
    try {
      await examSyncRequest(userId, '/api/exams/media/session', { method: 'POST', signal: controller.signal })
      if (!controller.signal.aborted) setPreview({ slotId: slot.id, name: slot.binding.name })
    } catch (error) {
      if (!controller.signal.aborted) setPreviewError(error instanceof Error ? error.message : '预览暂不可用。')
    } finally { if (pending.current === controller) { pending.current = null; if (!controller.signal.aborted) setOperation('') } }
  }
  function reloadBindings() {
    void reload(() => {
      if (change) invalidateOtherExamSyncEditors(userId, saved.revisionId)
      invalidateOnLeave.current = null
    }).catch(error => {
      setBindingNotice({ text: `资源列表刷新失败。${error instanceof Error ? error.message : '请重试。'}`, error: true })
    })
  }
  const previewUrl = preview ? '/api/exams/media?' + new URLSearchParams({ revisionId: saved.revisionId, slotId: preview.slotId }) : ''
  if (!parts.length) return <Text size="2" color="gray">此试卷没有需要绑定的听力音轨。</Text>
  return <Flex direction="column" gap="3" data-sync-dirty={Boolean(change && !change.receipt)} data-sync-saving={busy}>
    <StickerCard elevation="flat">
      <Flex direction="column" gap="2">
        <Heading as="h3" size="3">听力音频目录</Heading>
        {main && <Text size="2" className="break-all">{main.path}</Text>}
        {choosing ? <DirectoryChooser userId={userId} paths={paths} initial={main} disabled={blocked}
          choose={value => void saveDirectory(value)} cancel={main ? () => { setChoosing(false); setDirectoryMessage(null) } : undefined} />
          : <Button variant="soft" disabled={blocked} onClick={() => { setChoosing(true); setDirectoryMessage(null) }}>更换听力目录</Button>}
        {operation === 'directory' && <SyncPending>正在保存听力目录…</SyncPending>}
        {directoryMessage && <Text size="2" color={directoryMessage.error ? 'red' : undefined} role={directoryMessage.error ? 'alert' : 'status'}>
          {directoryMessage.error ? `未能确认目录已保存。${directoryMessage.text}` : directoryMessage.text}
        </Text>}
      </Flex>
    </StickerCard>
    <Flex direction="column" gap="2">
      {operation === 'binding' && <SyncPending>{change?.receipt ? '正在刷新听力绑定…' : '正在更新听力绑定…'}</SyncPending>}
      {bindingNotice && <Text size="2" color={bindingNotice.error ? 'red' : undefined} role={bindingNotice.error ? 'alert' : 'status'}>{bindingNotice.text}</Text>}
      {previewError && !preview && <Text size="2" color="red" role="alert">{previewError}</Text>}
      <Flex gap="2" wrap="wrap">
        {change && !change.receipt && <Button variant="soft" disabled={busy} onClick={() => void saveBindingChange(change)}>重试绑定变更</Button>}
        <Button variant="soft" loading={refreshing} disabled={busy} onClick={() => {
          if (change?.receipt) void saveBindingChange(change)
          else if (change) confirm('重新读取服务器上的绑定并退出本次操作？', reloadBindings)
          else reloadBindings()
        }}>重新读取</Button>
      </Flex>
    </Flex>
    <Grid columns={{ initial: '1', sm: '2' }} gap="3" align="start">
      <StickerCard elevation="flat">
        <Flex direction="column" gap="3">
          <Flex align="center" justify="between" gap="2" wrap="wrap">
            <Heading as="h3" size="3">听力音轨</Heading>
            <Flex align="center" gap="2" wrap="wrap">
              <Text size="2" color="gray">{unmatched.length} 条待匹配</Text>
              <Button size="2" variant="soft" disabled={blocked || !main || !inventory.ready || !unmatched.length} onClick={autoMatch}>批量绑定</Button>
            </Flex>
          </Flex>
          <Text size="2" color="gray">听力绑定在此套试卷的各版本间共享。</Text>
          {parts.map(part => <Flex key={`${part.sectionId}:${part.partNumber}`} direction="column" gap="2">
            <Heading as="h4" size="3">{part.label}</Heading>
            {part.slots.map(slot => {
              const name = slot.binding?.name
              const matchLabel = name ? '更换音轨' : '选择音轨'
              const pick = change?.body.picks.find(item => item.slotId === slot.id)
              const unbinding = change?.body.removeSlotIds?.includes(slot.id)
              const readingDuration = change?.body.updates?.some(item => item.slotId === slot.id)
              let bindingLabel = name ?? '尚未绑定'
              if (pick) {
                const state = change?.receipt ? '已绑定' : operation === 'binding' ? '正在绑定' : '绑定待确认'
                bindingLabel = `${state} · ${pick.path.split('/').pop()}`
              } else if (unbinding) {
                bindingLabel = change?.receipt ? '已解绑' : operation === 'binding' ? '正在解绑…' : '解绑待确认'
              } else if (readingDuration && operation === 'binding' && !change?.receipt) {
                bindingLabel = '正在读取时长…'
              }
              const missingDuration = slot.binding && (!slot.binding.reviewed || !slot.binding.durationMs)
              return <StickerCard key={slot.id} tone="paper" elevation="flat" radius="md" size="sm">
                <Flex direction="column" gap="2">
                  <Flex gap="2" wrap="wrap">
                    <Text size="2" weight="bold" className="break-all">{slot.sourceTrackLabel ?? '音轨'}</Text>
                    {slot.required && <Badge color="amber">必需</Badge>}
                  </Flex>
                  <Text size="2" color="gray" className="break-all">{bindingLabel}</Text>
                  {slot.segment && <Text size="2" color="gray">片段：{slot.segment.startMs / 1000}–{slot.segment.endMs / 1000} 秒</Text>}
                  <Flex gap="2" wrap="wrap">
                    <Button size="1" variant={active?.id === slot.id ? 'solid' : 'soft'} disabled={blocked || !main}
                      aria-label={`${matchLabel} · ${part.label} · ${slot.sourceTrackLabel ?? '音轨'}`}
                      aria-pressed={active?.id === slot.id} onClick={() => { setTarget(slot.id); fileHeading.current?.focus() }}>
                      {matchLabel}
                    </Button>
                    <Button size="1" variant="soft" disabled={blocked || !slot.binding} onClick={() => void showPreview(slot)}>试听</Button>
                    {missingDuration && <Button size="1" variant="soft" disabled={blocked || !main} onClick={() => changeBindings({
                      picks: [], updates: [{ slotId: slot.id, reviewed: true, durationMs: null }],
                    }, '已更新音轨时长。')}>重新读取时长</Button>}
                    {slot.binding && <Button size="1" variant="soft" color="gray" disabled={blocked || !main} onClick={() => confirm(
                      slot.required ? `从此套试卷的各版本解绑「${name}」？解绑后，使用这条必需音轨的学生将暂时无法播放。`
                        : `从此套试卷的各版本解绑「${name}」？`,
                      () => changeBindings({ picks: [], removeSlotIds: [slot.id] }, '已解绑听力音轨。'),
                    )}>解绑</Button>}
                  </Flex>
                </Flex>
              </StickerCard>
            })}
          </Flex>)}
        </Flex>
      </StickerCard>
      <StickerCard elevation="flat">
        <Flex direction="column" gap="2">
          <Heading ref={fileHeading} as="h3" size="3" tabIndex={-1}>网盘音频</Heading>
          {main ? <>
            {active && <Text size="2" role="status">选择文件后直接绑定 · {parts.find(part => part.slotIds.includes(active.id))?.label} · {active.sourceTrackLabel ?? '音轨'}</Text>}
            <EnglishFileList key={JSON.stringify(main)} main={main}
              inventory={{ ...inventory, files: inventory.files.filter(file => file.fileId && isExamAudioFile(file.name)) }}
              disabled={blocked || !active} choose={bindFile} />
          </> : <Text size="2" color="gray">选择听力目录后读取音频。</Text>}
        </Flex>
      </StickerCard>
    </Grid>
    <AppDialog open={Boolean(preview)} onOpenChange={open => { if (!open) { setPreview(null); setPreviewError('') } }} title="试听音轨" description={preview?.name} size="preview">
      {preview && <Flex direction="column" gap="2">
        <audio controls preload="metadata" src={previewUrl} className="w-full"
          onError={() => setPreviewError('试听失败，请检查共享授权、文件位置和绑定。')} />
        {previewError && <Text size="2" color="red" role="alert">{previewError}</Text>}
      </Flex>}
    </AppDialog>
    {dialog}
  </Flex>
}

export default function ExamsMediaManager({ userId, paths }: Props) {
  const [page, setPage] = useState(1)
  const [source, setSource] = useState('')
  const locationSearch = useSyncExternalStore(subscribeExamMediaLocation, examMediaLocationSearch, emptyExamMediaLocationSearch)
  const location = readExamMediaLocation(locationSearch)
  const [selectedOverride, setSelected] = useState<string | null>(null)
  const selected = selectedOverride ?? location.revisionId
  const [reloadKey, setReloadKey] = useState(0)
  const section = useRef<HTMLDivElement>(null)
  const { confirm, dialog } = useSyncConfirmation()
  const catalog = useExamSyncQuery<ExamPage<ExamAdminListItem>>(userId, `/api/baidu/sync/exams?page=${page}&pageSize=100`)
  const editor = useExamSyncQuery<ExamMediaEditor>(userId, selected ? '/api/baidu/sync/exams?' + new URLSearchParams({ revisionId: selected }) : '')
  const items = catalog.data?.items ?? []
  const sources = [...new Map(items.map(item => [item.source.id, item.source.title])).entries()]
  function change(action: () => void) {
    if (section.current?.querySelector('[data-sync-saving="true"]')) return
    if (section.current?.querySelector('[data-sync-dirty="true"]')) confirm('此次绑定变更尚未确认，仍要离开此版本？', action)
    else action()
  }
  return <Flex ref={section} direction="column" gap="3" role="region" aria-label="考试资源同步">
    <Heading as="h2" size="4">考试资源同步</Heading>
    {catalog.loading && <Box className="relative min-h-48"><LoadingOverlay visible placement="content" /></Box>}
    {catalog.error && <Text size="2" color="red" role="alert">{catalog.error}</Text>}
    <Flex gap="2"><Button size="1" variant="soft" loading={catalog.refreshing} onClick={() => void catalog.refresh().catch(() => undefined)}>刷新试卷列表</Button></Flex>
    {catalog.data && <>
      {!items.length && <Text size="2" color="gray">暂无可绑定资源的试卷。</Text>}
      <Grid columns={{ initial: '1', sm: '2' }} gap="2">
        <SyncSelect label="来源" value={source} empty="全部来源" options={sources.map(([value, label]) => ({ value, label }))} onValueChange={value => change(() => { setSource(value); setSelected('') })} />
        <SyncSelect label="试卷 / 训练单元" value={selected} empty="选择试卷" options={items.filter(item => !source || item.source.id === source).map(item => ({ value: item.revisionId, label: `${item.title} · ${item.status === 'published' ? '学生正在使用' : '草稿'}` }))}
          onValueChange={value => change(() => setSelected(value))} />
      </Grid>
      {(page > 1 || catalog.data.hasMore) && <Flex gap="2">
        <Button size="1" variant="soft" disabled={page === 1} onClick={() => change(() => setPage(value => value - 1))}>上一页</Button>
        <Button size="1" variant="soft" disabled={!catalog.data.hasMore} onClick={() => change(() => setPage(value => value + 1))}>下一页</Button>
      </Flex>}
    </>}
    {editor.loading && <SyncPending>正在读取本套资源…</SyncPending>}
    {editor.error && <Text size="2" color="red" role="alert">{editor.error}</Text>}
    {editor.error && !editor.data && <Box><Button size="1" variant="soft" loading={editor.refreshing} onClick={() => void editor.refresh().catch(() => undefined)}>重试读取资源</Button></Box>}
    {editor.data && <Editor key={`${selected}:${reloadKey}`} initial={editor.data} initialPart={location.revisionId === selected ? location.part : ''} initialSlot={location.revisionId === selected ? location.slot : ''} userId={userId} paths={paths} replace={editor.replace} refreshing={editor.refreshing}
      invalidate={editor.invalidate} reload={onLoaded => editor.refresh().then(() => {
        onLoaded()
        setReloadKey(value => value + 1)
      })} />}
    {dialog}
  </Flex>
}
