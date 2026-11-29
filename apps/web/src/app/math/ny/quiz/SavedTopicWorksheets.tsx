'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { listTopicWorksheets, worksheetAnchor, type TopicWorksheetSummary } from '@rosie/math/utils/topic-worksheets'

const savedDate = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: 'numeric', day: 'numeric',
})

export default function SavedTopicWorksheets({ userId }: { userId: string }) {
  const [papers, setPapers] = useState<TopicWorksheetSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    listTopicWorksheets(userId).then(rows => { if (active) setPapers(rows) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [userId, attempt])

  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (papers && id.startsWith('worksheet-')) document.getElementById(id)?.scrollIntoView({ block: 'center' })
  }, [papers])

  return (
    <section id="topic-worksheets" aria-labelledby="topic-worksheets-title" className="mb-6 scroll-mt-28">
      <h2 id="topic-worksheets-title" className="mb-2 font-bold text-text-primary">专题随机卷</h2>
      {failed ? (
        <div role="alert" className="flex items-center gap-2 text-sm">
          专题随机卷读取失败
          <Button size="1" variant="soft" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>重试</Button>
        </div>
      ) : papers === null ? <p role="status" className="text-sm text-text-secondary">正在读取专题卷…</p>
        : papers.length === 0 ? <p className="text-sm text-text-secondary">在随机卷预览页点「保存到试卷列表」，就能在这里找到原卷。</p>
        : (
          <ul className="space-y-2">
            {papers.map(paper => {
              const id = worksheetAnchor(paper.topic, paper.paper_code)
              return (
                <li key={id} id={id} className="scroll-mt-28 target:outline-2 target:outline-amber-600">
                  <StickerCard asChild interactive size="sm" radius="md">
                    <Link className="block" href={`/math/ny/worksheets/${paper.topic}/print?paper=${paper.paper_code}&saved=1`}>
                      <p className="font-bold text-text-primary">{paper.title}</p>
                      <p className="mt-1 text-sm text-text-secondary">
                        卷号 {paper.paper_code.toUpperCase()} · {paper.question_count} 题 · {savedDate.format(new Date(paper.created_at))} 保存
                      </p>
                    </Link>
                  </StickerCard>
                </li>
              )
            })}
          </ul>
        )}
    </section>
  )
}
