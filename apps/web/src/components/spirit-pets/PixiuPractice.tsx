'use client'

import { practiceBase } from '@rosie/spirit-pets/growth'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

const subjects = ['口算', '数学', '英语', '语文'] as const
type Subject = (typeof subjects)[number]
const counts: Record<Subject, number> = { 口算: 10, 数学: 2, 英语: 5, 语文: 5 }
// One new, independently correct set per click. Ten basic sums include five streak bonuses.
const rounds = {
  口算: { base: practiceBase('star',15), description:'10 道基础加减法，全部连续答对' },
  数学: { base: practiceBase('sun',2), description:'2 道数学题' },
  英语: { base: practiceBase('moon',7), description:'3 道选词义、2 道拼写' },
  语文: { base: practiceBase('cloud',7), description:'3 道选择、2 道写词' },
}
const examples = [
  { question: '口算 · 8 + 7 = ?', answer: '15' },
  { question: '英语 · apple 是什么意思？', answer: '苹果' },
  { question: '语文 · “长大”的“长”怎么读？', answer: 'zhǎng' },
  { question: '数学 · 3 盒笔，每盒 4 支，共有几支？', answer: '12 支' },
]

export const pixiuQuestionCount = examples.length

export type PixiuState = {
  day: number
  subject: Subject
  rounds: number
  sample: number
  correctedDay: number | null
  gems: number
}

export const initialPixiu: PixiuState = {
  day: 1, subject: '口算', rounds: 0,
  sample: 0, correctedDay: null, gems: 0,
}

export function PixiuPractice({ value, onEarn, quote }: {
  quote: (base: number) => number
  value: PixiuState
  onEarn: (next: PixiuState, exp: number, label: string) => void
}) {
  const { day, subject, sample, correctedDay, gems } = value
  const round = rounds[subject]
  const example = examples[sample]!
  const collected = gems > sample
  function update(patch: Partial<PixiuState>) {
    onEarn({ ...value, ...patch }, 0, '')
  }

  function select(next: Subject) {
    update({ subject: next })
  }

  function randomSubject() {
    const others = subjects.filter(item => item !== subject)
    select(others[Math.floor(Math.random() * others.length)]!)
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong role="status">模拟第 {day} 天</strong>
        <Button variant="soft" size="3" onClick={() => update({ day: day + 1, rounds: 0 })}>
          模拟下一天
        </Button>
      </div>

      <StickerCard as="section" variant="soft" tone="paper" size="sm" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold"><LearningIcon name="crown" />每日挑战</h3>
          <Button variant="soft" size="3" onClick={randomSubject}>随机换一科</Button>
        </div>
        <div role="group" aria-label="选择挑战科目" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
          {subjects.map(item => (
            <Button key={item} size="3" aria-pressed={subject === item}
              variant={subject === item ? 'solid' : 'soft'} onClick={() => select(item)}>
              {item} {counts[item]} 题
            </Button>
          ))}
        </div>
        <p className="text-sm">模拟新题 · {round.description}。独立答对才加经验，和错题巩固每天合计最多 15 点。</p>
        <Button size="4" onClick={() => onEarn({ ...value, rounds:value.rounds+1 }, round.base, subject + '每日挑战')}>
          模拟本轮全对 · +{quote(round.base)} EXP
        </Button>
      </StickerCard>

      <StickerCard as="section" variant="soft" tone="violet" size="sm" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold"><LearningIcon name="wordCards" />错题巩固</h3>
          <Badge color="violet" radius="full" size="2">知识宝石 × {gems}</Badge>
        </div>
        <p className="font-bold">{example.question}</p>
        {collected ? (
          <>
            <p role="status" className="text-sm text-violet-900">答对了！金宝把这道题变成了知识宝石。</p>
            {gems < examples.length && (
              <Button color="violet" variant="soft" size="4" onClick={() => update({ sample: gems, correctedDay: null })}>
                换一道新样题
              </Button>
            )}
          </>
        ) : correctedDay === null ? (
          <Button color="violet" size="4" onClick={() => onEarn({ ...value, correctedDay: day }, 1, '首次订正')}>
            模拟订正 · +{quote(1)} EXP
          </Button>
        ) : correctedDay === day ? (
          <p role="status" className="text-sm leading-6 text-violet-900">
            答案是 {example.answer}。今天已订正，明天独立答对就能收下宝石和最多 5 EXP。
          </p>
        ) : (
          <Button color="violet" size="4" onClick={() => onEarn({ ...value, gems: gems + 1 }, 5, '独立答对，收获知识宝石')}>
            模拟独立答对 · +{quote(5)} EXP
          </Button>
        )}
      </StickerCard>
    </div>
  )
}
