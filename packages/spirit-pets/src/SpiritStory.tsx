'use client'

import { useState, type RefObject } from 'react'
import Image from 'next/image'
import { AppDialog, AnswerChoiceGroup, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { Spirit } from './catalog'
import { asset } from './media'

export function SpiritStory({
  pet,
  open,
  onOpenChange,
  returnFocusRef,
}: {
  pet: Spirit
  open: boolean
  onOpenChange: (value: boolean) => void
  returnFocusRef?: RefObject<HTMLElement | null>
}) {
  const [choice, setChoice] = useState('')
  const [question, choices, index, explain] = pet.q
  const options = choices.map((label, i) => ({ id: String.fromCharCode(65 + i), label }))
  const correct = options[index].id
  return (
    <AppDialog
      title={pet.title}
      description={`${pet.type} · ${pet.name}的故事`}
      presentation="bottom-drawer"
      centerBottomDrawerOnDesktop
      returnFocusRef={returnFocusRef}
      size="form"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="mx-auto max-w-2xl space-y-4 pb-2">
        <Image
          unoptimized
          src={asset(pet.id, 1).story}
          alt={pet.alt}
          width={879}
          height={437}
          className="h-auto w-full rounded-2xl"
        />
        {pet.story.map((line, i) => (
          <p key={i} className="text-text-primary text-base leading-8">
            {line}
          </p>
        ))}
        <StickerCard tone="mint" size="sm" variant="soft">
          <p className="font-bold">
            {pet.word[0]}　{pet.word[1]}
          </p>
          <p className="mt-1 leading-6">{pet.word[2]}</p>
        </StickerCard>
        <h3 className="text-lg font-bold">{question}</h3>
        <AnswerChoiceGroup
          label={question}
          options={options}
          value={choice}
          {...(choice ? { readOnly: true as const } : { onValueChange: setChoice })}
          feedback={
            choice
              ? {
                  status: choice === correct ? 'correct' : 'incorrect',
                  correctOptionId: correct,
                  message: explain,
                }
              : undefined
          }
        />
        {choice && (
          <Button variant="soft" onClick={() => setChoice('')}>
            {choice === correct ? '再答一次' : '再想一次'}
          </Button>
        )}
        <p className="text-text-secondary text-sm leading-6">{pet.note}</p>
        <p className="text-text-muted text-xs leading-5">
          故事参考　{pet.refs.map((r) => r[0]).join('、')}
        </p>
      </div>
    </AppDialog>
  )
}
