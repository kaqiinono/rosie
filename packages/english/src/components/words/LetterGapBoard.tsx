'use client'

import { Pencil } from '@rosie/ui'
import { IconButton } from '@rosie/ui/themes'

type Props = {
  mask: string
  placed: (string | null)[]
  active: number
  corrections: ReadonlySet<number> | null
  answered: boolean
  isCorrect: boolean | null
  onSelect: (index: number) => void
}

const cellSize = 'flex-[1_1_1.625rem] max-w-10 md:max-w-12'

// Keep the original character offsets for grading. Spaces separate word groups
// and never become touch targets, even when the groups wrap onto separate lines.
export default function LetterGapBoard({ mask, placed, active, corrections, answered, isCorrect, onSelect }: Props) {
  return (
    <div className="flex w-full flex-wrap items-center justify-center gap-x-6 gap-y-3">
      {Array.from(mask.matchAll(/\S+/g), ({ 0: part, index }, wordIndex) => (
        <div key={index} role="group" aria-label={`第 ${wordIndex + 1} 个单词`}
          className="flex w-max max-w-full flex-wrap items-center justify-center gap-x-0.5 gap-y-2 min-[340px]:gap-x-1 md:gap-x-2">
          {part.split('').map((char, offset) => {
            const i = index + offset
            const letter = placed[i]
            const editable = !answered && char === '_' && (!corrections || corrections.has(i))
            if (char !== '_' && !/[a-z]/i.test(char)) {
              return <span key={i} className="font-bold">{char}</span>
            }
            if (!editable) {
              const color = char === '_' && isCorrect ? 'bg-emerald-800 text-white' : 'bg-gray-700 text-gray-200'
              return (
                <span key={i} data-magic-slot={i}
                  className={`${cellSize} ${color} grid size-10 place-items-center rounded-lg font-nunito text-xl font-bold select-none md:size-12`}>
                  {letter}
                </span>
              )
            }
            const selected = active === i
            const retry = corrections?.has(i) && letter === null
            return (
              <IconButton key={i} type="button" data-magic-slot={i} radius="large" size={{ initial: '3', sm: '4' }}
                className={`${cellSize} touch-manipulation`}
                aria-label={`第 ${offset + 1} 格，${letter ? `${letter}，点按撤回` : retry ? '待订正' : '待填写'}`}
                aria-pressed={selected} onClick={() => onSelect(i)}
                color={retry ? 'red' : selected ? 'amber' : 'violet'} variant={selected ? 'solid' : 'outline'}>
                {selected && <Pencil aria-hidden="true" className="absolute mb-1" size={16} strokeWidth={2.5} />}
                <span className={`font-nunito text-xl font-black ${letter ? 'underline decoration-2 underline-offset-4' : ''}`}>
                  {letter ?? '_'}
                </span>
              </IconButton>
            )
          })}
        </div>
      ))}
    </div>
  )
}
