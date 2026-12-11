'use client'

import { useState } from 'react'
import { useAuth } from '@rosie/core'
import { lessonAudioUrl, ListeningClipText, readingSegments, useAudioSlots, useReadingPassageAudio } from '@rosie/english'
import { findPassage, findPassageByKey, type ReadingPassage } from '@rosie/english/utils/reading-data'
import type { PracticeEntryRow, PracticeResource } from '@rosie/tasks'
import { Badge, Button, Flex, Text } from '@rosie/ui/themes'
import { useAlignedReadingPassage, useReadingAudioAlignment } from '../reading/useReadingAudioAlignment'
import { ResourcePlayer } from '../time-tree/ResourcePlayer'
import { useHomeworkReadingScope } from '../time-tree/HomeworkReadingScope'
import ReadingPreviewDrawer from './ReadingPreviewDrawer'
import ReadingResourceActions, { ReadOriginalButton, type ReadingCardLayout } from './ReadingResourceActions'

function sentenceInterval(passage: ReadingPassage | undefined, sentenceId: string) {
  const match = /^(\d+)-(\d+)$/.exec(sentenceId)
  if (!passage || !match) return undefined
  const paragraph = Number(match[1])
  const cues = passage.narrationCues?.[paragraph]
  if (!cues || passage.paragraphs[paragraph] === undefined || readingSegments(passage, paragraph).length !== cues.length) return undefined
  const cue = cues[Number(match[2])]
  return cue && Number.isFinite(cue[0]) && Number.isFinite(cue[1]) && cue[0] >= 0 && cue[1] > cue[0] ? cue : undefined
}

export default function SentenceRowPreview({ row, layout }: { row: PracticeEntryRow; layout?: ReadingCardLayout }) {
  const { user } = useAuth()
  const [playback, setPlayback] = useState<{ resource: PracticeResource; replay: number } | null>(null)
  const [queued, setQueued] = useState(false)
  const [loop, setLoop] = useState(false)
  const [readingOpen, setReadingOpen] = useState(false)
  const expanded = layout?.expanded ?? true
  const taskReading = useHomeworkReadingScope()
  const playbackEnabled = expanded && !taskReading?.open
  const { key, stage, unit, lesson, sentenceId } = row.values
  const passage = (key ? findPassageByKey(key) : undefined) ??
    ((!key || stage) && unit && lesson ? findPassage(stage, unit, lesson) : undefined)
  const passageKey = passage?.key ?? ''
  const resources = (row.resources ?? []).filter(resource => resource.type === 'audio' &&
    (resource.startSeconds != null || (resource.label !== '课文朗读' && resource.id !== `audio:${passageKey}:narration`)))
  const savedClip = resources.find(item => item.label === '句子听记') ?? resources.find(item => item.source === 'manual')
  const readingUser = expanded && passage && sentenceId && !savedClip ? user : null
  const narrationUrl = useReadingPassageAudio(readingUser, passageKey)
  const { data: slots, isLoading: audioLoading } = useAudioSlots(readingUser)
  const slot = `clip:${sentenceId}`
  const clipId = `audio:${passageKey}:${slot}`
  const segmentId = `sentence:${passageKey}:${sentenceId}`
  const hidden = row.hiddenResourceIds ?? []
  const hasClip = Boolean(readingUser && !hidden.includes(clipId) && slots.includes(`${passageKey}#${slot}`))
  const { tracks, isLoading: timingLoading } = useReadingAudioAlignment(passageKey, readingUser?.id,
    !hasClip && !hidden.includes(segmentId) && narrationUrl === lessonAudioUrl(passageKey, 'narration'))
  const timedPassage = useAlignedReadingPassage(passage, narrationUrl, tracks?.narration)
  const interval = !timingLoading && !hidden.includes(segmentId) && sentenceInterval(timedPassage, sentenceId)
  const resource: PracticeResource | undefined = savedClip ?? (hasClip
    ? { id: clipId, label: '句子听记', type: 'audio', source: 'auto', url: lessonAudioUrl(passageKey, slot) }
    : narrationUrl && interval
      ? { id: segmentId, label: '原文单句', type: 'audio', source: 'auto', url: narrationUrl,
        startSeconds: interval[0], endSeconds: interval[1] }
      : resources.find(item => item.label === '原文单句') ?? resources[0])
  const loading = Boolean(readingUser && (audioLoading || timingLoading))
  const active = expanded ? playback : null
  const blocks = (row.content ?? []).filter((block) => block.text)

  if (!playbackEnabled && (playback || queued)) {
    setPlayback(null)
    setQueued(false)
  } else if (playbackEnabled && queued && resource) {
    setPlayback({ resource, replay: (playback?.replay ?? 0) + 1 })
    setQueued(false)
  }

  function play() {
    if (layout && !expanded) layout.expand()
    if (resource) setPlayback(current => ({ resource, replay: (current?.replay ?? 0) + 1 }))
    else setQueued(true)
  }

  function openFullText() {
    setQueued(false)
    setPlayback(null)
    setReadingOpen(true)
  }

  const body = <Flex direction="column" gap="3" aria-label="单句听记预览">
    {row.values.requiresRecite === 'true' && <Flex><Badge color="orange">需背诵</Badge></Flex>}
    {blocks.map((block, index) => <div key={index} className="min-w-0 py-3">
      <ListeningClipText english={block.text} chinese={block.translation} />
    </div>)}
    {!blocks.length && <Text size="2" color="gray">这项没有可预览的正文。</Text>}
    <Flex gap="2" align="center" wrap="wrap">
      {!layout && resource && <Button color="orange"
        variant={active ? 'solid' : 'soft'} aria-pressed={!!active} onClick={play}>
        {active ? '重播' : '播放'}
      </Button>}
      {resource && <Button color="orange" variant={loop ? 'solid' : 'soft'} aria-pressed={loop}
        onClick={() => setLoop((value) => !value)}>
        单曲循环{loop ? '：开' : '：关'}
      </Button>}
      {!taskReading && !layout && passage && <ReadOriginalButton onClick={openFullText} />}
    </Flex>
    {!taskReading && passage && <ReadingPreviewDrawer passageKey={passage.key} open={readingOpen} onClose={() => setReadingOpen(false)} />}
    {!resource && <Text size="2" color="gray" role="status">
      {loading ? '正在读取单句音频和朗读时间标记…' : narrationUrl ? '这句话暂无朗读时间标记。' : '暂未找到可以播放的单句音频或整篇朗读。'}
    </Text>}
    {row.resourceStatus === 'error' && <Text size="2" color="red" role="status">
      {row.resourceError || '部分音频读取失败，请刷新资源重试。'}
    </Text>}
    {active && <ResourcePlayer key={`${active.resource.id}:${active.replay}`} resource={active.resource} loop={loop} close={() => setPlayback(null)} />}
  </Flex>
  return layout ? layout.render(<ReadingResourceActions active={!!active} replay disabled={layout.disabled}
    onPlay={resource || loading || (!expanded && passage) ? play : undefined} onReadFull={!taskReading && passage ? openFullText : undefined} />, body) : body
}
