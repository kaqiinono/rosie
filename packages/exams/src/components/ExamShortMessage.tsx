'use client'

import type { ComponentProps } from 'react'
import { StickerCard } from '@rosie/ui'
import { Flex, Text } from '@rosie/ui/themes'
import type { Material } from '../types/content'
import type { ExamMaterialBlocks } from './ExamMaterialBlocks'
import { ExamReadingMaterial } from './ExamReadingMaterial'

/** Part 1 uses the printed blocks. The catalog title can reveal the message's purpose. */
export function ExamShortMessage({ material, ...props }: {
  material: Material
} & Omit<ComponentProps<typeof ExamMaterialBlocks>, 'blocks'>) {
  const content = <ExamReadingMaterial material={material} {...props} presentation="shortMessage" />
  const [first] = material.blocks
  const [opening, ...lines] = first?.kind === 'text' ? first.text.split(/\r?\n/) : ['']

  // Older papers store the mail headers and salutations in plain text.
  if (first?.kind === 'email' || (opening.startsWith('From:') && lines[0]?.startsWith('To:'))) {
    return <StickerCard tone="sky" size="sm" variant="soft" lang="en">{content}</StickerCard>
  }
  if (opening.startsWith('Hi ') || opening.endsWith(',')) {
    return <StickerCard tone="mint" size="sm" variant="soft" lang="en">{content}</StickerCard>
  }

  const plainNotice = material.blocks.length === 1 && !material.layout && first?.kind === 'text'
    && !first.presentation && !first.sentences?.length && !first.answerSlots?.length && lines.length > 0
  return <StickerCard tone="accent" size="sm" variant="soft" lang="en">
    {plainNotice ? <Flex direction="column" gap="1" align="center" className="text-center">
      <Text as="p" size="5" weight="bold">{opening}</Text>
      <Text as="p" size="3" className="whitespace-pre-wrap leading-relaxed">{lines.join('\n')}</Text>
    </Flex> : content}
  </StickerCard>
}
