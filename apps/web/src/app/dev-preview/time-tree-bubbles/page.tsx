'use client'

import { useState } from 'react'
import { PageShell, StickerCard } from '@rosie/ui'
import { SegmentedControl, Slider } from '@rosie/ui/themes'
import Bubbles from '@/components/tree-demo/garden/Bubbles'
import { minutesPerCircle, minutesPerSegment } from '@/components/tree-demo/garden/BubbleDurationArc'
import { ACADEMIC_BUBBLE_DIAMETER, BUBBLE_PRIORITIES, CORE_SUBJECTS, SUBJECTS, type Bud, type CoreSubject } from '@/components/tree-demo/garden/model'
import '@/components/tree-demo/garden/garden.css'
import PlayBubbleDemo from './PlayBubbleDemo'

const titles = { chinese: '朗读课文', math: '口算练习', english: '单词跟读' }
const durations = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 150, minutesPerCircle]
const sampleGrid = 'mt-6 grid grid-cols-[repeat(auto-fit,minmax(112px,1fr))] gap-x-2 gap-y-5'

function BubbleSample({ subject, priority, minutes, caption, slot }: {
  subject: CoreSubject
  priority: Bud['priority']
  minutes: number
  caption: string
  slot: number
}) {
  const [showDetails, setShowDetails] = useState(false)
  const id = `sample-${slot}`
  return (
    <figure className="tg-bubble-area--scattered grid justify-items-center gap-3">
      <div className="relative" style={{ width: ACADEMIC_BUBBLE_DIAMETER, height: ACADEMIC_BUBBLE_DIAMETER }}>
        <Bubbles
          bubbles={[{ id, subject, priority, minutes, name: titles[subject], dateKey: null, overdue: false }]}
          slots={{ [id]: slot }} states={{ [id]: 'ready' }}
          positions={{ [id]: { x: ACADEMIC_BUBBLE_DIAMETER / 2, y: ACADEMIC_BUBBLE_DIAMETER / 2 } }}
          onOpen={() => setShowDetails(value => !value)}
        />
      </div>
      <figcaption aria-live="polite" className="text-text-secondary text-sm font-bold tabular-nums">
        {showDetails ? `${priority} · ${minutes} 分钟` : caption}
      </figcaption>
    </figure>
  )
}

export default function TimeTreeBubblesPreview() {
  const [subject, setSubject] = useState<CoreSubject>('math')
  const [minutes, setMinutes] = useState(20)
  return (
    <PageShell title="生命树泡泡" subtitle={`弧色表示优先级，每段 ${minutesPerSegment} 分钟，一圈 ${minutesPerCircle} 分钟`}
      backHref="/demos" backLabel="返回 Demo 总入口">
      <div className="grid gap-4">
        <StickerCard as="section" tone="sky">
          <h2 className="text-lg font-extrabold">科目对比 · P2 · 20 分钟</h2>
          <div className="mt-6 flex flex-wrap justify-evenly gap-x-2 gap-y-5">
            {CORE_SUBJECTS.map((key, index) => (
              <BubbleSample key={key} slot={BUBBLE_PRIORITIES.length + durations.length + index}
                subject={key} priority="P2" minutes={20} caption={SUBJECTS[key].label} />
            ))}
          </div>
        </StickerCard>
        <SegmentedControl.Root aria-label="泡泡科目" value={subject} className="justify-self-start"
          onValueChange={value => {
            const selected = CORE_SUBJECTS.find(key => key === value)
            if (selected) setSubject(selected)
          }}>
          {CORE_SUBJECTS.map(key => (
            <SegmentedControl.Item key={key} value={key}>{SUBJECTS[key].label}</SegmentedControl.Item>
          ))}
        </SegmentedControl.Root>
        <StickerCard as="section" tone="sky">
          <h2 className="text-lg font-extrabold">同样的时长，五档优先级</h2>
          <div className="mt-3 flex max-w-md items-center gap-4">
            <span className="shrink-0 text-sm font-bold tabular-nums">预计 {minutes} 分钟</span>
            <Slider aria-label="预计时长（分钟）" min={5} max={minutesPerCircle} step={5}
              value={[minutes]} onValueChange={([value]) => setMinutes(value)} />
          </div>
          <div className={sampleGrid}>
            {BUBBLE_PRIORITIES.map((priority, index) => (
              <BubbleSample key={priority} slot={index} subject={subject} priority={priority} minutes={minutes} caption={priority} />
            ))}
          </div>
        </StickerCard>
        <StickerCard as="section" tone="sky">
          <h2 className="text-lg font-extrabold">同为 P2，不同预计用时</h2>
          <div className={sampleGrid}>
            {durations.map((duration, index) => (
              <BubbleSample key={duration} slot={BUBBLE_PRIORITIES.length + index} subject={subject} priority="P2" minutes={duration} caption={`${duration} 分钟`} />
            ))}
          </div>
        </StickerCard>
        <StickerCard as="section" tone="violet">
          <h2 className="text-lg font-extrabold">玩耍泡泡</h2>
          <PlayBubbleDemo />
        </StickerCard>
      </div>
    </PageShell>
  )
}
