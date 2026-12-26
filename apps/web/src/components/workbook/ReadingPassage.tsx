'use client'

import type { ReactNode } from 'react'
import { Button } from '@rosie/ui/themes'

type Mark = { style: 'solid' | 'wavy'; selected: number[]; expected?: number[] }
type Blank = { token: string; options: string[]; selected?: string; correct?: string }
type Props = {
  page: number
  paragraphs: string[][]
  pronunciation: Record<string, string>
  numbered: boolean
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

function markedText(content: ReactNode, mark: Mark, index: number, wrongStyle = false) {
  const selected = mark.selected.includes(index)
  const expected = mark.expected?.includes(index)
  if (!selected && !expected) return content
  const label = wrongStyle ? '线型不对' : expected === undefined ? '' : !selected ? '漏画' : expected ? '✓' : '多画'
  const color = expected === undefined ? 'bg-amber-100 decoration-orange-600' :
    wrongStyle || expected === false ? 'bg-rose-100 text-rose-900' :
      selected ? 'bg-emerald-100 text-emerald-900' : 'bg-sky-100 text-sky-900'
  const line = mark.style === 'wavy' ? 'decoration-wavy underline-offset-8' : 'decoration-solid underline-offset-4'
  return <span className={color}>
    <span className={`underline decoration-2 [text-decoration-skip-ink:none] ${line}`}>{content}</span>
    {label && <strong className="whitespace-nowrap text-sm">〔{label}〕</strong>}
  </span>
}

export default function ReadingPassage({ page, paragraphs, pronunciation, numbered, evidence, marks, active, onMark,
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
        return <span className="inline-flex items-center gap-1 indent-0 align-middle" key={i}>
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
          ? letters.map((c, j) => <ruby key={j}>{c}<rt className="text-[0.6em] leading-none">{sounds[j]}</rt></ruby>)
          : <ruby>{part}<rt className="text-[0.6em] leading-none">{pronunciation[part]}</rt></ruby>}
      </span>
    })
    return sentence === underlined[page] ? <span className="underline underline-offset-4">{text}</span> : text
  }

  let index = 0
  return <div lang="zh-CN" className="space-y-3 text-xl leading-[2.1] text-text-primary sm:text-[22px] [line-break:strict] [word-break:normal] [text-spacing-trim:space-all]">
    {paragraphs.map((paragraph, p) => <p key={p} className={numbered ? '' : 'indent-[2em]'}>
      {numbered && <strong className="inline-block w-[2em] text-center text-teal-800" aria-label={`第${p+1}自然段`}>
        {String.fromCodePoint(0x2460 + p)}
      </strong>}
      {paragraph.map(sentence => {
        const id = index++
        let content: ReactNode = sentenceText(sentence)
        if (!marks || !tool) return <span key={id} className={evidence?.includes(id) ? 'bg-amber-100' : undefined}>{content}</span>
        // 两种线画反时只标一次，避免同一处既报漏画又报多画。
        const expected = marks.find(mark => mark.expected?.includes(id))
        if (expected && marks.some(mark => mark !== expected && mark.selected.includes(id))) {
          content = markedText(content, expected, id, true)
        } else {
          for (const mark of marks) content = markedText(content, mark, id)
        }
        // 保持原文的行内排版，避免按钮的边距和背景覆盖相邻片段的引号、标点。
        return <span key={id} role="button" aria-pressed={tool.selected.includes(id)} aria-disabled={disabled}
          className="cursor-pointer select-none hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-teal-700 aria-disabled:cursor-default"
          tabIndex={disabled ? -1 : 0} onClick={() => !disabled && onMark(id)}
          onKeyDown={event => {
            if (event.key !== ' ' && event.key !== 'Enter') return
            event.preventDefault()
            if (!disabled && !event.repeat) onMark(id)
          }}>{content}</span>
      })}
    </p>)}
  </div>
}
