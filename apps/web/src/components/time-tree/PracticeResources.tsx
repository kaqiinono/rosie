'use client'

import { useState, type ReactNode, type RefObject } from 'react'
import { useAuth } from '@rosie/core'
import { lessonAudioUrl, useAudioSlots, useReadingPassageAudio } from '@rosie/english'
import PassageView from '@rosie/english/components/reading/PassageView'
import { findPassageByKey, type ReadingPassage } from '@rosie/english/utils/reading-data'
import { AppDialog, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Flex, Text } from '@rosie/ui/themes'
import { ResourcePlayer } from './ResourcePlayer'
import { useHomeworkReadingScope } from './HomeworkReadingScope'
import { useAlignedReadingPassage, useReadingAudioAlignment } from '../reading/useReadingAudioAlignment'
import { useHomeworkPracticeNavigation } from './TimeTreeLauncher'
import ReadingResourceActions, { ReadOriginalButton, type ReadingCardLayout } from '../task-entries/ReadingResourceActions'
import SentenceRowPreview from '../task-entries/SentenceRowPreview'
import ReadingPreviewDrawer from '../task-entries/ReadingPreviewDrawer'
import { resourceHref, type PracticeEntryRow, type PracticeResource } from '@rosie/tasks'

export default function PracticeResources({ row, detailPassage, actions, afterActions, singleLineActions = false, activeHomeworkId, readingLayout }: {
  row: PracticeEntryRow
  detailPassage?: ReadingPassage
  actions?: ReactNode
  afterActions?: ReactNode
  singleLineActions?: boolean
  activeHomeworkId?: string
  readingLayout?: ReadingCardLayout
}) {
  const openPractice = useHomeworkPracticeNavigation(activeHomeworkId)
  const [readingOpen, setReadingOpen] = useState(false)
  const [active, setActive] = useState<PracticeResource | null>(null)
  const [queued, setQueued] = useState(false)
  const [error, setError] = useState('')
  const { user } = useAuth()
  const resources = row.resources ?? []
  const passage = !row.values.sentenceId && row.values.key ? findPassageByKey(row.values.key) : undefined
  const fullPassage = row.values.sentenceId ? undefined : passage ?? detailPassage
  const passageKey = fullPassage?.key ?? ''
  const narrationId = `audio:${passageKey}:narration`
  const narrationHidden = row.hiddenResourceIds?.includes(narrationId)
  const expanded = readingLayout?.expanded ?? true
  const taskReading = useHomeworkReadingScope()
  const playbackEnabled = expanded && !taskReading?.open
  const readingUser = expanded && fullPassage && !narrationHidden ? user : null
  const audioUrl = useReadingPassageAudio(readingUser, passageKey)
  const { isLoading: loadingAudio } = useAudioSlots(readingUser)
  const savedNarration = fullPassage && resources.find(resource => resource.id === narrationId && resource.type === 'audio' &&
    resource.startSeconds == null && resource.endSeconds == null)
  const narration: PracticeResource | undefined = savedNarration?.source !== 'manual' && audioUrl
    ? { id: narrationId, label: '课文朗读', type: 'audio', source: 'auto', url: audioUrl }
    : savedNarration
  const [narrationRef, setNarrationRef] = useState<RefObject<HTMLVideoElement | null> | undefined>(undefined)
  const isNarration = expanded && active?.type === 'audio' && active.id === narration?.id
  const { tracks } = useReadingAudioAlignment(passageKey, user?.id,
    !loadingAudio && isNarration && active.url === lessonAudioUrl(passageKey, 'narration'))
  const readingPassage = useAlignedReadingPassage(fullPassage, isNarration ? active.url : undefined, tracks?.narration)

  if (!playbackEnabled && (active || queued)) {
    setActive(null)
    setQueued(false)
  } else if (playbackEnabled && queued && narration) {
    setActive(narration)
    setQueued(false)
  }

  function toggleResource(resource: PracticeResource) {
    setError('')
    try {
      const href = resourceHref(resource.url)
      if (resource.type === 'link') { setActive(null); openPractice(href) }
      else setActive(current => current?.id === resource.id ? null : resource)
    } catch { setError('资源链接无效，请在作业内容管理中修改。') }
  }

  function playNarration() {
    if (!expanded) readingLayout?.expand()
    if (narration) toggleResource(narration)
    else setQueued(true)
  }

  function openFullText() {
    setQueued(false)
    setActive(null)
    setReadingOpen(true)
  }

  if (row.values.sentenceId) return <SentenceRowPreview key={row.id} row={row} layout={readingLayout} />
  const body = <Flex direction="column" gap="3">
    {row.values.requiresRecite === 'true' && <Flex><Badge color="orange">需背诵</Badge></Flex>}
    {row.values.contentType === 'chinese-course' && row.values.requiresRecite === 'unknown' && <Text size="1" color="gray">背诵要求待补充</Text>}
    {narration ? <Flex direction="column" gap="2" align="start">
      {!readingLayout && <Button type="button" color="orange" variant={isNarration ? 'solid' : 'soft'} aria-pressed={isNarration}
        onClick={playNarration}>
        <LearningIcon name="readAloud" />{isNarration ? '关闭课文朗读' : '播放课文朗读'}
      </Button>}
      {isNarration && <div className="w-full">
        <ResourcePlayer key={active.id} resource={active} close={() => setActive(null)} onMediaReady={setNarrationRef} />
      </div>}
    </Flex> : fullPassage && !narrationHidden && <Text size="2" color="gray" role="status">
      {loadingAudio ? '正在读取课文朗读音频…' : '暂无课文朗读音频。'}
    </Text>}
    {expanded && readingPassage && <PassageView passage={readingPassage} lessonWords={[]} masteryMap={{}} mode="focus"
      narrationRef={isNarration ? narrationRef : undefined} />}
    {(readingPassage ? [] : row.content ?? []).filter((block) => block.text.trim() || block.translation?.trim()).map((block, index) => <StickerCard key={index} size="sm" tone="paper">
      <Flex direction="column" gap="2">
        {block.title && <Text size="3" weight="bold">{block.title}</Text>}
        {row.values.contentType === 'chinese-course' && ['会认字', '会写字', '词语', '读一读，记一记'].includes(block.title) ?
          <Flex gap="2" wrap="wrap">{block.text.split('　').filter(Boolean).map((text, i) => <Badge key={`${text}:${i}`} size="3" color={block.title === '会写字' ? 'orange' : 'green'}>{text}</Badge>)}</Flex> :
          <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{block.text}</p>}
        {block.translation && <p className="whitespace-pre-wrap break-words text-sm text-text-secondary">{block.translation}</p>}
      </Flex>
    </StickerCard>)}
    <Flex gap={singleLineActions ? '1' : '2'} wrap={singleLineActions ? 'nowrap' : 'wrap'} align="center"
      className={singleLineActions ? '-mx-1 min-w-0 overflow-x-auto p-1 [&>button]:shrink-0 [&>button]:whitespace-nowrap' : undefined}>
      {resources.filter(resource => resource.id !== narration?.id).map((resource) => <Button key={resource.id} variant="soft"
        size={singleLineActions ? { initial: '1', xs: '2' } : undefined} aria-label={`${resource.type === 'link' ? '打开' : '播放'}${resource.label}`}
        onClick={() => toggleResource(resource)}>
        {resource.type === 'audio' ? <LearningIcon name="readAloud" /> : <span aria-hidden>{resource.type === 'video' ? '🎬' : '🔗'}</span>}{resource.label}
      </Button>)}
      {!taskReading && !readingLayout && fullPassage && <ReadOriginalButton onClick={openFullText} />}
      {actions}
    </Flex>
    {afterActions}
    {row.resourceStatus === 'error' && <Text size="2" color="gray">{row.resourceError || '部分资源尚未读取成功，可在作业内容管理中刷新关联资源。'}</Text>}
    {error && <Text role="alert" color="red">{error}</Text>}
    {!taskReading && fullPassage && <ReadingPreviewDrawer passageKey={fullPassage.key} open={readingOpen} onClose={() => setReadingOpen(false)} />}
    {expanded && active?.type === 'audio' && !isNarration && <ResourcePlayer key={active.id} resource={active} close={() => setActive(null)} />}
    <AppDialog open={active?.type === 'video'} title={active?.label ?? '视频回放'} size="preview" onOpenChange={(open) => { if (!open) setActive(null) }}>
      {active?.type === 'video' && <ResourcePlayer key={active.id} resource={active} close={() => setActive(null)} onMediaReady={setNarrationRef} />}
    </AppDialog>
  </Flex>
  return readingLayout ? readingLayout.render(<ReadingResourceActions active={isNarration} disabled={readingLayout.disabled}
    onPlay={narration || (fullPassage && !narrationHidden && (!expanded || loadingAudio)) ? playNarration : undefined}
    onReadFull={!taskReading && fullPassage ? openFullText : undefined} />, body) : body
}
