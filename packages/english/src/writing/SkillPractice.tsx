'use client'

import { useState } from 'react'
import { AnswerChoiceGroup, StickerCard } from '@rosie/ui'
import { Badge, Button, Tabs } from '@rosie/ui/themes'
import { drills, drillTask, type Drill } from './drills'
import type { Grade, WritingTask } from './types'

interface PracticeProps {
  grade: Grade
  onWrite: (task: WritingTask) => void
}

export default function SkillPractice({ grade, onWrite }: PracticeProps) {
  const pair = drills[grade]
  return (
    <StickerCard as="section" aria-label="写作训练营" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-black">写作训练营</h2>
        <Badge variant="soft" radius="full" color="green">
          G{grade}
        </Badge>
      </div>
      <Tabs.Root key={grade} defaultValue={pair[0].key}>
        <Tabs.List color="green" aria-label="选择练习">
          {pair.map((drill) => (
            <Tabs.Trigger key={drill.key} value={drill.key}>
              {drill.kind}练习
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {pair.map((drill) => (
          <Tabs.Content key={drill.key} value={drill.key}>
            <PracticeQuestion grade={grade} drill={drill} onWrite={onWrite} />
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </StickerCard>
  )
}

function PracticeQuestion({
  grade,
  drill,
  onWrite,
}: PracticeProps & { drill: Drill }) {
  const [choice, setChoice] = useState('')
  const [submitted, setSubmitted] = useState(false)

  return (
    <div className="space-y-3 pt-4">
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <h3 className="text-lg font-bold">{drill.title}</h3>
        <span className="text-text-secondary text-xs">
          Write Source · G{grade} SkillsBook p. {drill.page}
        </span>
      </div>
      <p className="leading-7">{drill.question}</p>
      {drill.passage && (
        <StickerCard variant="soft" tone="paper" radius="md" size="sm">
          <p lang="en" className="text-lg leading-8">
            {drill.passage}
          </p>
        </StickerCard>
      )}
      <AnswerChoiceGroup
        compact
        reserveFeedbackSpace={false}
        label={drill.question}
        optionLang="en"
        options={Object.entries(drill.choices).map(([id, label]) => ({ id, label }))}
        value={choice}
        onValueChange={setChoice}
        readOnly={submitted}
        feedback={
          submitted
            ? {
                status: choice === drill.answer ? 'correct' : 'incorrect',
                correctOptionId: drill.answer,
                message: drill.explanation,
              }
            : undefined
        }
      />
      {submitted ? (
        <div className="flex flex-wrap gap-2">
          <Button size="3" color="green" onClick={() => onWrite(drillTask(grade, drill))}>
            自己写一写
          </Button>
          <Button
            size="3"
            color="gray"
            variant="soft"
            onClick={() => {
              setChoice('')
              setSubmitted(false)
            }}
          >
            再试一次
          </Button>
        </div>
      ) : (
        <Button size="3" color="green" disabled={!choice} onClick={() => setSubmitted(true)}>
          看看答案
        </Button>
      )}
    </div>
  )
}
