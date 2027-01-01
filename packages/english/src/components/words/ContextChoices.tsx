'use client'

import { Check } from '@rosie/ui'
import { Button, Flex } from '@rosie/ui/themes'

export default function ContextChoices({ options, answer, selected, disabled, wrongChoices, onAnswer }: {
  options: string[]
  answer?: string
  selected?: string | null
  disabled: boolean
  wrongChoices?: ReadonlySet<string>
  onAnswer: (value: string) => void
}) {
  return <Flex gap="2" wrap="wrap" role="group" aria-label="扩展填空选项">
    {options.map(option => {
      const result = answer === undefined || selected !== option ? undefined : option === answer ? 'correct' : 'wrong'
      return <Button key={option} type="button" size="3" variant="soft" color="violet"
        className="word-quiz-choice relative h-auto min-h-11 max-w-full" data-result={result}
        aria-pressed={selected === option} disabled={disabled || wrongChoices?.has(option)} onClick={() => onAnswer(option)}>
        <span className="min-w-0 whitespace-normal wrap-anywhere">{option}</span>
        {result === 'correct' && <Check size={16} strokeWidth={3} className="absolute right-1" aria-label="答对了" />}
      </Button>
    })}
  </Flex>
}
