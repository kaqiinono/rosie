'use client'

import type { ReactNode } from 'react'
import { Button } from '@rosie/ui/themes'

type Mark = { style: 'solid' | 'wavy'; selected: number[]; expected?: number[] }
type Blank = { token: string; options: string[]; selected?: string; correct?: string }
type Props = {
  page: number
  paragraphs: string[][]
  pronunciation: Record<string, string>
  evidence?: number[]
  marks?: Mark[]
  active: number
  onMark: (sentence: number) => void
  blanks?: Blank[]
  onBlank: (i: number, value: string) => void
  disabled: boolean
}

// 卷面已有的提示与学生的画线分开保留。
const underlined: Record<number, string> = {
  2: '“我们要把食物搬回洞里，这样冬天就有吃的啦！”',
  10: '不过，那天小老鼠再也没有抬头望向天空。',
}
const dotted: Record<number, string> = { 1: '五颜六色', 2: '搬', 4: '羡慕' }

function markedText(content: ReactNode, mark: Mark, index: number) {
  const selected = mark.selected.includes(index)
  const expected = mark.expected?.includes(index)
  if (!selected && !expected) return content
  const label = expected === undefined ? '' : !selected ? '漏画' : expected ? '✓' : '×'
  const color = expected === undefined ? 'bg-amber-100 decoration-orange-600' :
    expected === false ? 'bg-rose-100 text-rose-900' :
      selected ? 'bg-emerald-100 text-emerald-900' : 'bg-sky-100 text-sky-900'
  const line = mark.style === 'wavy' ? 'decoration-wavy underline-offset-8' : 'decoration-solid underline-offset-4'
  return <span className={color}>
    <span className={`underline decoration-2 ${line}`}>{content}</span>
    {label && <strong className="text-sm">〔{label}〕</strong>}
  </span>
}

export default function ReadingPassage({ page, paragraphs, pronunciation, evidence, marks, active, onMark,
  blanks, onBlank, disabled }: Props) {
  const tool = marks?.[active]
  const slots = tool ? [] : blanks ?? []
  const tokens = [...Object.keys(pronunciation), ...slots.map(b => b.token), dotted[page]]
    .filter(Boolean).sort((a, b) => b.length - a.length)
  const pattern = tokens.length ? new RegExp('(' + tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'u') : null

  function sentenceText(sentence: string) {
    const parts = pattern ? sentence.split(pattern) : [sentence]
    const text = parts.map((part, i) => {
      const slot = slots.findIndex(b => b.token === part)
      if (slot >= 0) {
        const blank = slots[slot]
        return <span className="inline-flex items-center gap-1 align-middle" key={i}>
          （{blank.options.map(value => {
            const selected = blank.selected === value
            const correct = blank.correct === value
            return <Button key={value} type="button" size="3" variant={selected ? 'solid' : 'soft'}
              color={correct ? 'green' : blank.correct && selected ? 'red' : 'blue'}
              disabled={disabled} aria-pressed={selected} onClick={() => onBlank(slot, value)}>
              {value}{correct ? '✓' : blank.correct && selected ? '×' : ''}
            </Button>
          })}）
        </span>
      }
      const sounds = pronunciation[part]?.split(' ')
      const letters = Array.from(part)
      const accented = part === dotted[page] && (page !== 2 || parts[i + 1]?.startsWith('饼干'))
      if (!accented && !sounds) return part
      return <span key={i} style={accented ? { textEmphasis: 'filled dot', textEmphasisPosition: 'under right' } : undefined}>
        {!sounds ? part : letters.length === sounds.length
          ? letters.map((c, j) => <ruby key={j}>{c}<rt className="text-xs">{sounds[j]}</rt></ruby>)
          : <ruby>{part}<rt className="text-xs">{pronunciation[part]}</rt></ruby>}
      </span>
    })
    return sentence === underlined[page] ? <span className="underline underline-offset-4">{text}</span> : text
  }

  let index = 0
  return <div className="space-y-2 text-lg leading-10 text-text-primary">
    {paragraphs.map((paragraph, p) => <p key={p} className="indent-[2em]">
      {paragraph.map(sentence => {
        const id = index++
        let content: ReactNode = sentenceText(sentence)
        if (!marks || !tool) return <span key={id} className={evidence?.includes(id) ? 'bg-amber-100' : undefined}>{content}</span>
        for (const mark of marks) content = markedText(content, mark, id)
        // 行内文本可在同一行接着上一句排，换行处也能点选整句。
        return <Button asChild key={id} variant="ghost" m="0" color="gray" highContrast
          className="inline! h-auto! p-0! text-lg! leading-10! whitespace-normal!">
          <span role="button" aria-pressed={tool.selected.includes(id)} aria-disabled={disabled}
            tabIndex={disabled ? -1 : 0} onClick={() => !disabled && onMark(id)}
            onKeyDown={event => {
              if (event.key !== ' ' && event.key !== 'Enter') return
              event.preventDefault()
              if (!disabled && !event.repeat) onMark(id)
            }}>{content}</span>
        </Button>
      })}
    </p>)}
  </div>
}
