'use client'

import Image from 'next/image'
import { useRef, useState } from 'react'
import { AppDialog, ImageZoomTarget, StickerCard } from '@rosie/ui'
import { Badge, Button, SegmentedControl } from '@rosie/ui/themes'
import { writingExample, type WritingStory } from './picture-writing'
import { PictureStory } from './PictureStory'
import { needsRetry, resultOf } from './sections'
import type { Results } from './useReviewProgress'
import type { ReviewItem } from './types'

type StoryProps = { story: WritingStory }

export function StoryImage({ story }: StoryProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const src = '/chinese/picture-writing/' + story.slug + '.webp'
  const corners = ['top-0 left-0', 'top-0 left-1/2', 'top-1/2 left-0', 'top-1/2 left-1/2']
  // One cached file per story. The expanded view reads down the page on small screens.
  const panels = ['top-0 left-0', 'top-0 right-0', 'bottom-0 left-0', 'bottom-0 right-0']
  return <>
    <ImageZoomTarget label={'放大看图：' + story.title} onOpen={event => {
      trigger.current = event.currentTarget
      setOpen(true)
    }}>
      <figure className="relative">
        <Image src={src} width={1536} height={1024} alt={story.alt} unoptimized className="block h-auto w-full" />
        {corners.map((pos, i) => <span aria-hidden key={pos} className={'absolute m-1 ' + pos}>
          <Badge radius="full" variant="solid" color="teal">{i + 1}</Badge>
        </span>)}
      </figure>
    </ImageZoomTarget>
    <AppDialog open={open} onOpenChange={setOpen} returnFocusRef={trigger} title={story.title}
      size="preview" presentation="bottom-drawer" description={story.prompt}>
      <div className="mx-auto grid max-w-6xl gap-3 md:grid-cols-2" role="img" aria-label={story.alt}>
        {panels.map((pos, i) => <div key={pos} className="relative aspect-3/2 overflow-hidden">
          <Image src={src} alt="" width={1536} height={1024} unoptimized
            className={'absolute h-auto w-[200%] max-w-none ' + pos} />
          <span className="absolute top-2 left-2"><Badge size="3" radius="full" variant="solid" color="teal">{i + 1}</Badge></span>
        </div>)}
      </div>
    </AppDialog>
  </>
}

function StoryWords({ story }: StoryProps) {
  const [picked, setPicked] = useState<string | null>(null)
  const example = story.idioms.find(([word]) => picked === word)?.[1]
  return <div className="space-y-2">
    <p className="text-sm text-text-secondary"><strong className="text-teal-800">四字词语</strong>　点一下看例句，选合适的用就好。</p>
    <div className="flex flex-wrap gap-2">
      {story.idioms.map(([word]) => <Button key={word} color="teal" size="2"
        variant={picked === word ? 'solid' : 'soft'} aria-pressed={picked === word}
        onClick={() => setPicked(picked === word ? null : word)}>{word}</Button>)}
    </div>
    <div aria-live="polite">{example && <p className="leading-7 text-teal-900">{example}</p>}</div>
    <p className="leading-7"><strong className="text-sm text-orange-800">动作词</strong>　{story.actions.join('　')}</p>
  </div>
}

export function StoryAnswer({ story }: StoryProps) {
  const [level, setLevel] = useState('basic')
  const parts = level === 'basic' ? story.parts : story.advanced
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="font-black">参考写话</h4>
      <SegmentedControl.Root aria-label="选择范文难度" value={level} onValueChange={setLevel}>
        <SegmentedControl.Item value="basic">初阶</SegmentedControl.Item>
        <SegmentedControl.Item value="advanced">高阶</SegmentedControl.Item>
      </SegmentedControl.Root>
    </div>
    <p className="text-lg leading-9 indent-[2em]" aria-live="polite">
      <span className="font-semibold text-teal-800">{parts[0]}</span>{parts.slice(1).join('')}
    </p>
    <p className="text-sm leading-6 text-text-secondary">
      {level === 'basic' ? '绿色的一句写第一幅图。后三幅按顺序写清谁做了什么。' : '试着加一个小动作或一句话，开头还是只用一句。'}
    </p>
  </div>
}

function Example() {
  const [hint, setHint] = useState(false)
  return <div className="mx-auto max-w-2xl space-y-4">
    <StoryImage story={writingExample} />
    <StickerCard variant="soft" tone="mint" size="sm" className="space-y-2">
      <h4 className="font-black">第一幅，一句话就够了</h4>
      <div className="flex flex-wrap items-center gap-y-2 text-lg">
        一天，两只小猴在河边
        <Button color="teal" variant="soft" aria-expanded={hint} onClick={() => setHint(!hint)}>开心地</Button>
        放风筝。
      </div>
      <p className="text-sm leading-6 text-teal-900">{hint
        ? '怎样放风筝？开心地。心情怎么样？开心。一个词写出了两点，不用再写“开心极了”。'
        : '点点“开心地”，找一找它写出了哪两点。'}</p>
    </StickerCard>
    <StoryAnswer story={writingExample} />
    <StoryWords story={writingExample} />
  </div>
}

function ExampleButton() {
  return <AppDialog title={'示范 · ' + writingExample.title} presentation="bottom-drawer" size="preview"
    trigger={<Button color="teal" variant="soft">看示范</Button>}><Example /></AppDialog>
}

export function StoryPrompt({ story }: StoryProps) {
  return <div className="space-y-3">
    <StoryImage story={story} />
    <h3 className="text-lg leading-8 font-bold">{story.prompt}</h3>
    <div className="flex flex-wrap items-center gap-2">
      <strong>四幅图写成一个自然段</strong>
      <ExampleButton />
    </div>
    <div className="space-y-1 text-base leading-7">
      <p><strong className="text-teal-800">第一幅</strong>　什么时候，谁在哪儿，怎样地做什么？把心情写进动作里，一句就好。</p>
      <p><strong className="text-teal-800">后三幅</strong>　按顺序写清谁做了什么。{story.help
        ? '写清谁向谁道谢，最后可以写他们成了好朋友。'
        : '写到最后一个动作或一句话就好，不用讲大道理。'}</p>
    </div>
    <StoryWords story={story} />
  </div>
}

export function PictureWritingGroup({ items, results, practice, disabled }: {
  items: ReviewItem[]; results: Results; practice: (items: ReviewItem[]) => void; disabled: boolean
}) {
  return <div className="space-y-4">
    <StickerCard variant="soft" tone="mint" size="sm" className="flex flex-wrap items-center gap-3">
      <Image src={'/chinese/picture-writing/' + writingExample.slug + '.webp'} alt="" width={108} height={72} unoptimized />
      <div className="min-w-36 flex-1">
        <h4 className="font-black">示范 · {writingExample.title}</h4>
        <p className="mt-1 text-sm leading-6">第一幅用一句话写出动作和心情，四幅图连成一个自然段。</p>
      </div>
      <ExampleButton />
    </StickerCard>
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(item => {
        const story = item.story
        if (!story && item.id !== 'picture-story') return null
        const illustration = story ? <StoryImage story={story} /> : <PictureStory />
        const mark = resultOf(item.id, results)
        const retry = needsRetry(item, results)
        return <StickerCard key={item.id} as="li" size="sm" elevation="sm" className="flex min-w-0 break-inside-avoid flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="flex-1 text-lg font-black">{item.title}</h4>
            {mark && <Badge color={retry ? 'orange' : 'teal'}>{retry ? '再练' : '已练'}</Badge>}
          </div>
          {illustration}
          <p className="flex-1 text-sm leading-6">{item.prompt}</p>
          <div className="flex flex-wrap justify-between gap-2 print:hidden">
            <AppDialog presentation="bottom-drawer" size="preview" title={item.title}
              trigger={<Button variant="soft" color="teal" aria-label={'查看范文：' + item.title}>看范文</Button>}>
              <div className="mx-auto max-w-2xl space-y-4">
                {illustration}
                {story ? <>
                  <StoryAnswer story={story} />
                  <StoryWords story={story} />
                </> : <>
                  <h4 className="font-black">参考写话</h4>
                  <p className="text-lg leading-9">{item.answer}</p>
                  <p className="text-sm leading-6 text-text-secondary">{item.tip}</p>
                </>}
              </div>
            </AppDialog>
            <Button color="orange" disabled={disabled} aria-label={'练习' + item.title}
              onClick={() => practice([item])}>{mark ? '再写一次' : '写一写'}</Button>
          </div>
        </StickerCard>
      })}
    </ul>
  </div>
}
