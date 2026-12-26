'use client'

import { useState } from 'react'
import { Check, X } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { shuffle } from '../utils/chinese-helpers'
import { BlankSlot } from '../components/chars/QuizBlankSentence'
import type { Exercise } from './exerciseBank'

export function ExerciseBoard({ exercise, checked, values, onChange, onCheck }: {
  exercise: Exercise
  checked: boolean
  values: string[]
  onChange: (values: string[]) => void
  onCheck: () => void
}) {
  const { kind, expected } = exercise
  const [options] = useState(() => {
    const list = shuffle(exercise.options)
    if (kind === 'order' && list.every((s, i) => s === expected[i])) list.push(list.shift()!)
    return list
  })
  const empty = values.indexOf('')
  const [active, setActive] = useState(empty)
  const complete = empty === -1
  const matches = (i: number) => values[i] === expected[i]

  function select(value: string, slot = active) {
    if (checked) return
    const next = [...values]
    if (kind === 'order') {
      if (complete || values.includes(value)) return
      next[empty] = value
    } else {
      const previous = values.indexOf(value)
      if (kind === 'pair' && previous !== -1) next[previous] = next[slot]
      next[slot] = value
    }
    onChange(next)
    setActive(next.indexOf(''))
  }

  function change(i: number) {
    if (checked) return
    if (kind === 'order') {
      if (!values[i]) return
      onChange([...values.slice(0, i), ...values.slice(i + 1), ''])
    } else setActive(i)
  }

  function slot(i: number) {
    const position = kind === 'order' ? '步' : '空'
    return <Button type="button" size="3" key={i}
      className="mx-1! h-auto! min-h-11 min-w-12 max-w-full whitespace-normal! py-1! align-middle!"
      color={checked ? matches(i) ? 'green' : 'red' : values[i] ? 'teal' : 'orange'}
      variant={kind === 'fill' && !checked ? active === i ? 'soft' : 'ghost'
        : !checked && kind !== 'order' && active === i ? 'solid' : 'soft'}
      aria-label={`第${i + 1}${position}，${values[i] || '待选'}${checked ? matches(i) ? '，答对' : '，再想想' : ''}`}
      aria-disabled={checked || (kind === 'order' && !values[i])}
      onClick={() => change(i)}>
      {kind === 'order' && values[i] && <span>{i + 1}.</span>}
      {kind === 'fill' && !checked
        ? <BlankSlot charCount={[...expected[i]].length} value={values[i]} />
        : values[i] || i + 1}
      {checked && (matches(i) ? <Check size={16}/> : <X size={16}/>)}
    </Button>
  }

  return <div className="space-y-4">
    {kind === 'sound' && exercise.labels.map((phrase, i) => <div key={i} className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-lg">{phrase}</strong>
      <div className="flex flex-wrap gap-2" role="group" aria-label={phrase}>
        {options.map(sound => <Button type="button" key={sound} size="3" className="min-h-11"
          color={checked && expected[i] === sound ? 'green' : checked && values[i] === sound ? 'red' : 'orange'}
          variant={values[i] === sound ? 'solid' : 'soft'} aria-pressed={values[i] === sound}
          aria-disabled={checked} onClick={() => select(sound, i)}>
          {sound}
          {checked && values[i] === sound && (matches(i) ? <Check size={16}/> : <X size={16}/>)}
        </Button>)}
      </div>
    </div>)}
    {kind === 'fill' && <div className="text-xl font-bold leading-[2.8]">
      {exercise.fragments.map((fragment, i) => <span key={i}>{fragment}{i < values.length && slot(i)}</span>)}
    </div>}
    {kind === 'pair' && <div className="grid grid-cols-[auto_1fr] items-center gap-y-2 text-lg">
      {exercise.labels.map((label, i) => <div key={i} className="contents">
        <strong>{label}</strong>
        <div>　→ {slot(i)}</div>
      </div>)}
    </div>}
    {kind === 'order' && <div className="flex flex-wrap gap-y-2" aria-label="我的顺序">
      {values.map((_, i) => slot(i))}
    </div>}
    {!checked && <>
      {kind !== 'sound' && <div className="space-y-2">
        <p className="text-sm text-text-secondary" role="status">
          {kind === 'order' ? '按顺序点下面的词句。点上面排好的词句可以拿掉。'
            : active === -1 ? '想改一改？先点上面填好的答案。'
            : `选一个填到第 ${active + 1} 空。` + (kind === 'pair' ? '每个只用一次。' : '可以重复选。')}
        </p>
        <div className="flex flex-wrap gap-2">
          {options.map(option => <Button key={option} type="button" size="3" color="orange" variant="soft"
            className="h-auto! min-h-11 max-w-full py-2! whitespace-normal!"
            disabled={kind === 'order' ? values.includes(option) : active === -1}
            onClick={() => select(option)}>{option}</Button>)}
        </div>
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" size="3" disabled={!complete} onClick={onCheck}>检查答案</Button>
        {values.some(Boolean) && <Button type="button" size="3" color="gray" variant="ghost" onClick={() => {
          onChange(expected.map(() => ''))
          setActive(0)
        }}>重新选</Button>}
      </div>
    </>}
  </div>
}
