import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { cells, graded, type Cell, type Practice, type Status } from '../workbook-preview/practice'
import type { Question } from '../workbook-preview/sheets'
import ReadingPassage from './ReadingPassage'
import { passages, pronunciations } from './reading-passages'

type Props = {
  question: Question
  practice: Practice
  status: Status
  disabled: boolean
  onText: (cell: Cell, value: string) => void
  onActivate: (index: number) => void
}

function selectedIds(value?: string) {
  return value ? value.split(',').map(Number) : []
}

export function ReadingText({ page, question, practice, status, disabled, onText, onActivate }: Props & {page: number}) {
  const { index, active, answers, checked } = practice
  const control = question.readingControl
  const list = cells(question, index)
  const show = checked[index] && graded(status)
  const marks = control?.kind === 'mark' ? control.lines.map((line,i) => {
    const selected = selectedIds(answers[list[i].key]?.text)
    const correct = line.accepted.find(ids => ids.join(',') === selected.join(','))
    return { style: line.style, selected, expected: show ? correct ?? line.accepted[0] : undefined }
  }) : undefined
  const blanks = control?.kind === 'inline' ? control.tokens.map((token,i) => ({
    token, options: list[i].field.options!, selected: answers[list[i].key]?.text,
    correct: show ? control.answers[i] : undefined,
  })) : undefined

  function toggle(sentence: number) {
    if (!marks) return
    const selected = new Set(marks[active].selected)
    if (selected.has(sentence)) selected.delete(sentence)
    else selected.add(sentence)
    onText(list[active], [...selected].sort((a,b) => a-b).join(','))
  }

  return <StickerCard as="article" className="min-w-0 lg:sticky lg:top-20">
    <div className="max-h-[42dvh] overflow-auto px-1 lg:max-h-[72dvh]" tabIndex={0} aria-label="阅读原文">
      <ReadingPassage page={page} paragraphs={passages[page-1]} pronunciation={pronunciations[page]}
        evidence={show && control?.kind === 'select' ? control.evidence : undefined}
        marks={marks} active={active} onMark={toggle} blanks={blanks} disabled={disabled}
        onBlank={(i, value) => { onText(list[i], value); onActivate(i) }}/>
    </div>
  </StickerCard>
}

export function ReadingControls({ question, practice, status, disabled, onText, onActivate }: Props) {
  const { index, active, answers, checked } = practice
  const control = question.readingControl
  const list = cells(question, index)
  const show = checked[index] && graded(status)
  if (!control) return null
  if (control.kind === 'select') {
    const cell = list[0]
    return <div className="grid gap-3">
      {control.labels.map((label,i) => {
        const value = cell.field.options![i]
        const selected = answers[cell.key]?.text === value
        const correct = show && control.answer === value
        return <Button key={value} size="3" variant={selected ? 'solid' : 'soft'}
          color={correct ? 'green' : show && selected ? 'red' : 'blue'} disabled={disabled}
          className="h-auto! min-h-12 justify-start! py-2! text-left! whitespace-normal!"
          aria-pressed={selected} onClick={() => onText(cell,value)}>
          <strong>{value}</strong> <span>{label}</span> {correct ? '✓' : show && selected ? '×' : ''}
        </Button>
      })}
    </div>
  }
  if (control.kind === 'judge') return <div className="space-y-3">
    {control.statements.map((statement,i) => <div key={i} className="space-y-2">
      <p className="text-lg">（{i+1}）{statement}</p>
      <div className="flex items-center justify-center gap-3">
        {list[i].field.options!.map(value => {
          const selected = answers[list[i].key]?.text === value
          return <Button key={value} size="3" color={show && control.answers[i] === value ? 'green' :
            show && selected ? 'red' : 'blue'} variant={selected ? 'solid' : 'soft'}
            aria-pressed={selected} disabled={disabled} onClick={() => onText(list[i],value)}>{value}</Button>
        })}
        {show && <span>{answers[list[i].key]?.text === control.answers[i] ? '答对了' : '再想想'}</span>}
      </div>
    </div>)}
  </div>
  if (control.kind === 'inline') return <div className="space-y-2 text-center">
    <p>点原文括号里的字词，选好后再检查。</p>
    <p className="text-lg font-bold" aria-live="polite">{list.map(cell => answers[cell.key]?.text || '＿').join('　')}</p>
  </div>

  return <div className="space-y-3 text-center">
    <p>点原文中的句子画线，可以选多句。再点一次就能取消。</p>
    <div className="flex flex-wrap justify-center gap-2">
      {control.lines.map((line,i) => <Button key={i} size="3" color="teal" variant={i === active ? 'solid' : 'soft'}
        disabled={disabled} aria-pressed={i === active} onClick={() => onActivate(i)}>
        {line.style === 'wavy' ? '波浪线' : '直线'} · {line.label}（{selectedIds(answers[list[i].key]?.text).length}）
      </Button>)}
    </div>
    <Button variant="ghost" color="gray" disabled={disabled || !answers[list[active].key]}
      onClick={() => onText(list[active],'')}>清除当前画线</Button>
  </div>
}
