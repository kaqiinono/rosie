'use client'

import { LearningIcon } from '@rosie/ui'
import { Button, DropdownMenu } from '@rosie/ui/themes'
import type { AgentBlock } from '../types'

const CHINESE_QUESTIONS = [
  ['读音', '音乐里的乐怎么读？'],
  ['辨字', '晴和睛怎么分？'],
  ['组词', '树怎么组词？'],
  ['笔顺', '明的笔顺是什么？'],
  ['课文', '《小蝌蚪找妈妈》第二段讲了什么？'],
  ['古诗', '讲讲《登鹳雀楼》'],
  ['日积月累', '“十年树木，百年树人”是什么意思？'],
  ['背诵', '考我背诵《静夜思》'],
] as const

function literatureFollowUps(
  topic: Extract<AgentBlock, { type: 'chinese_literature' }>,
): string[] {
  const questions: string[] = []
  if (topic.lines.length > 1) {
    const next = topic.focusLine && topic.focusLine < topic.lines.length ? topic.focusLine + 1 : 1
    questions.push(`讲讲第${next}句`)
  }
  questions.push(topic.kind === 'poem' ? '这首诗描写了什么画面？' : '再举个生活例子')
  questions.push('讲讲关键词')
  questions.push('怎么记？')
  if (topic.lines.length > 1) questions.push('逐句讲讲')
  questions.push('说得再简单一点')
  return questions
}

function followUps(blocks: AgentBlock[]): string[] {
  const topic = blocks.find((block) => block.type !== 'text')
  if (topic?.type === 'chinese_literature') return literatureFollowUps(topic)
  if (topic?.type === 'passage_excerpt' && topic.subject === 'chinese') {
    if (topic.paragraphNumber) return ['这篇课文讲了什么？']
    if (topic.paragraphs.length > 1) return ['第二段讲了什么？', '最后一段呢？']
  }
  if (topic?.type === 'word_card') return ['怎么拼？', '用它造句']
  if (topic?.type === 'char_card') {
    return [`${topic.char}怎么组词？`, `${topic.char}的笔顺是什么？`]
  }
  return []
}

export default function AiQuestionShortcuts({
  blocks,
  scoped,
  disabled,
  onAsk,
}: {
  blocks: AgentBlock[]
  scoped?: boolean
  disabled: boolean
  onAsk: (question: string) => void
}) {
  const questions = followUps(blocks)
  if (scoped && !questions.length) return null
  return (
    <div className="flex items-center gap-2 overflow-x-auto px-1 pt-1 pb-3 [&>*]:shrink-0">
      {!scoped && <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          <Button type="button" disabled={disabled} color="orange" variant="soft" size="3">
            <LearningIcon name="focus" />
            语文小帮手
            <DropdownMenu.TriggerIcon />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content side="top" align="start" size="2" color="orange" className="max-w-[calc(100vw-2rem)]">
          <DropdownMenu.Label>选一个问题直接提问</DropdownMenu.Label>
          {CHINESE_QUESTIONS.map(([label, question]) => (
            <DropdownMenu.Item
              key={label}
              disabled={disabled}
              onSelect={() => onAsk(question)}
              className="h-auto min-h-11 py-2"
            >
              <span className="shrink-0 font-bold">{label}</span>
              <span className="min-w-0 whitespace-normal">{question}</span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Root>}
      {questions.map((question) => (
        <Button
          key={question}
          type="button"
          disabled={disabled}
          onClick={() => onAsk(question)}
          color={scoped ? 'orange' : 'gray'}
          variant="soft"
          size="3"
        >
          {question}
        </Button>
      ))}
    </div>
  )
}
