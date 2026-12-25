'use client'

import { FormSelect, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

const subjects = ['口算', '数学', '英语', '语文'] as const
type Subject = (typeof subjects)[number]
const counts: Record<Subject, number> = { 口算: 10, 数学: 2, 英语: 5, 语文: 5 }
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
  result: 10 | 15 | 20
  settled: boolean
  sample: number
  correctedDay: number | null
  gems: number
}

export const initialPixiu: PixiuState = {
  day: 1, subject: '口算', result: 10, settled: false,
  sample: 0, correctedDay: null, gems: 0,
}

export function PixiuPractice({ value, onEarn }: {
  value: PixiuState
  onEarn: (next: PixiuState, exp: number, label: string) => void
}) {
  const { day, subject, result, settled, sample, correctedDay, gems } = value
  const example = examples[sample]!
  const collected = gems > sample
  const outcomes = [
    { value: '10', label: '答完，正确率 < 80% · +10 EXP' },
    ...(subject === '数学' ? [] : [{ value: '15', label: '正确率 80%～99% · +15 EXP' }]),
    { value: '20', label: '全部答对 · +20 EXP' },
  ]

  function update(patch: Partial<PixiuState>) {
    onEarn({ ...value, ...patch }, 0, '')
  }

  function select(next: Subject) {
    update({ subject: next, result: next === '数学' && result === 15 ? 10 : result })
  }

  function randomSubject() {
    const others = subjects.filter(item => item !== subject)
    select(others[Math.floor(Math.random() * others.length)]!)
  }

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong role="status">模拟第 {day} 天</strong>
        <Button variant="soft" size="3" onClick={() => update({ day: day + 1, settled: false, result: 10 })}>
          模拟下一天
        </Button>
      </div>

      <StickerCard as="section" variant="soft" tone="paper" size="sm" className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-bold"><LearningIcon name="crown" />每日挑战</h3>
          {!settled && <Button variant="soft" size="3" onClick={randomSubject}>随机换一科</Button>}
        </div>
        {settled ? (
          <p role="status" className="text-sm font-bold text-green-800">
            {subject} {counts[subject]} 题已结算。明天再来！
          </p>
        ) : (
          <>
            <div role="group" aria-label="选择挑战科目" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2">
              {subjects.map(item => (
                <Button key={item} size="3" aria-pressed={subject === item}
                  variant={subject === item ? 'solid' : 'soft'} onClick={() => select(item)}>
                  {item} {counts[item]} 题
                </Button>
              ))}
            </div>
            <FormSelect ariaLabel="选择模拟成绩" className="min-w-0 w-full" value={String(result)} options={outcomes}
              onValueChange={next => update({ result: next === '20' ? 20 : next === '15' ? 15 : 10 })} />
            <Button size="4" onClick={() => onEarn({ ...value, settled: true }, result, subject + '每日挑战')}>
              模拟挑战一次 · +{result} EXP
            </Button>
          </>
        )}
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
            模拟订正 · +1 EXP
          </Button>
        ) : correctedDay === day ? (
          <p role="status" className="text-sm leading-6 text-violet-900">
            答案是 {example.answer}。今天已订正，明天独立答对就能收下宝石和 5 EXP。
          </p>
        ) : (
          <Button color="violet" size="4" onClick={() => onEarn({ ...value, gems: gems + 1 }, 5, '独立答对，收获知识宝石')}>
            模拟独立答对 · +5 EXP
          </Button>
        )}
      </StickerCard>
    </div>
  )
}
