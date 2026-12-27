import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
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

const steps = [
  ['看', '先读标题和题目，想一想要找什么。'],
  ['标', '从第一个自然段开始数。段首空两格，换行不一定换段。'],
  ['审', '圈出题目里的关键词，数数有几问，看清要填、选，还是画线。'],
  ['括', '回到文中找依据。在纸上可以用括号标出起点和终点，再对照题目作答。'],
  ['查', '逐题看看有没有漏答。画线时再看一次线型和句子的开头、结尾。'],
]

export function showReadingSolution(practice: Practice, index: number, status: Status) {
  return !!practice.checked[index] && (graded(status) || status === '待复核')
}

export function ReadingSolution({ question, page }: { question: Question; page: number }) {
  const { readingControl: control, explanation, reference } = question
  const text = passages[page - 1].flat()
  return <div className="space-y-2 text-left leading-7">
    {control?.kind === 'mark' ? control.lines.map(line => <p key={line.style} className="leading-8">
      <strong>{line.style === 'wavy' ? '波浪线' : '直线'} · {line.label}　</strong>
      <span className={line.style === 'wavy' ? 'underline decoration-wavy underline-offset-4' : 'underline underline-offset-4'}>
        {line.expected.map(id => text[id]).join('')}
      </span>
    </p>) : <p className="font-bold">{question.open ? '参考示例' : '参考答案'}　{reference}</p>}
    {explanation && <>
      <p><strong className="text-teal-800">解题方法　</strong>{explanation.method}</p>
      <p><strong>原文依据　</strong>{explanation.clue}</p>
      <p><strong>解析　</strong>{explanation.reason}</p>
      <p><strong className="text-orange-800">易错提醒　</strong>{explanation.tip}</p>
    </>}
  </div>
}

export function ReadingColumns({ children }: { children: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = grid.current
    if (!element) return
    // 用两栏起点计算吸顶位置，避免滚动和右栏内容变化影响阅读区高度。
    function measure() {
      if (!element) return
      const top = element.getBoundingClientRect().top + window.scrollY
      element.style.setProperty('--reading-top', top + 'px')
    }
    measure()
    const observer = new ResizeObserver(measure)
    const header = element.closest('main')?.previousElementSibling
    if (header) observer.observe(header)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  return <div ref={grid} className="grid items-start gap-3 lg:grid-cols-2">{children}</div>
}

export function ReadingText({ page, question, practice, status, disabled, onText, onActivate, inColumns }: Props & {page: number; inColumns?: boolean}) {
  const { index, active, answers } = practice
  const control = question.readingControl
  const list = cells(question, index)
  const show = showReadingSolution(practice, index, status)
  const evidence = control?.kind === 'select' ? control.evidence : question.explanation?.evidence
  const marks = control?.kind === 'mark' ? control.lines.map((line,i) => {
    const selected = selectedIds(answers[list[i].key]?.text)
    return { style: line.style, selected, expected: show ? line.expected : undefined }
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

  return <StickerCard as="article" className={inColumns
    ? 'min-w-0 lg:sticky lg:top-[var(--reading-top)] lg:flex lg:h-[calc(100dvh-var(--reading-top)-16px)] lg:flex-col'
    : 'min-w-0 lg:sticky lg:top-20'}>
    <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
      <strong>{show && evidence?.length ? '原文 · 黄色标出依据' : '阅读原文'}</strong>
      <AppDialog presentation="bottom-drawer" title="阅读五步法" description="看、标、审、括、查"
        trigger={<Button variant="soft" color="teal" size="3">阅读五步法</Button>}>
        <ol className="space-y-3">
          {steps.map(([name, detail]) => <li key={name} className="flex gap-3 leading-7">
            <strong className="text-lg text-teal-800">{name}</strong><span>{detail}</span>
          </li>)}
        </ol>
      </AppDialog>
    </div>
    <div className={inColumns
      ? 'max-h-[60dvh] overflow-auto px-2 py-1 lg:min-h-0 lg:max-h-none lg:flex-1'
      : 'max-h-[60dvh] overflow-auto px-2 py-1 lg:max-h-[82dvh]'} tabIndex={0} aria-label="阅读原文">
      <ReadingPassage page={page} paragraphs={passages[page-1]} pronunciation={pronunciations[page]}
        numbered={show} evidence={show ? evidence : undefined}
        marks={marks} active={active} onMark={toggle} blanks={blanks} disabled={disabled}
        onBlank={(i, value) => { onActivate(i); onText(list[i], value) }}/>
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
    <p>点原文括号里的字词，全部选完后自动检查。</p>
    <p className="text-lg font-bold" aria-live="polite">{list.map(cell => answers[cell.key]?.text || '＿').join('　')}</p>
  </div>

  const selections = list.map(cell => selectedIds(answers[cell.key]?.text))
  return <div className="space-y-3 text-center">
    <p>点原文片段画线，再点一次取消。画完整句时，从句首一直选到句末。</p>
    <div className="flex flex-wrap justify-center gap-2">
      {control.lines.map((line,i) => <Button key={i} size="3" color="teal" variant={i === active ? 'solid' : 'soft'}
        disabled={disabled} aria-pressed={i === active} onClick={() => onActivate(i)}>
        {line.style === 'wavy' ? '波浪线' : '直线'} · {line.label}（{selections[i].length}）
      </Button>)}
    </div>
    <Button variant="ghost" color="gray" disabled={disabled || !answers[list[active].key]}
      onClick={() => onText(list[active],'')}>清除当前画线</Button>
    {checked[index] && (status === '未写完' || status === '再想想') && <div role="status" className="space-y-1 text-orange-800">
      {control.lines.map((line,i) => {
        const selected = selections[i]
        const style = line.style === 'wavy' ? '波浪线' : '直线'
        if (!selected.length) return <p key={style}>还没画{style}，请找一找{line.label}。</p>
        if (!show) return null
        const missing = line.expected.filter(id => !selected.includes(id))
        const extra = selected.filter(id => !line.expected.includes(id))
        const wrongStyle = extra.filter(id => control.lines.some(other => other !== line && other.expected.includes(id)))
        const omitted = missing.filter(id => !selections.some(ids => ids.includes(id)))
        if (!omitted.length && !extra.length) return null
        return <p key={style}><strong>{style}　</strong>
          {wrongStyle.length > 0 && '有地方用错了线型，请对照原文换一种线。'}
          {omitted.length > 0 && (omitted.length < line.expected.length ? '还没画完整，请补上漏画的部分。' : '漏画了题目要找的内容。')}
          {extra.length > wrongStyle.length && '多画了内容，点标红的部分取消。'}
        </p>
      })}
    </div>}
  </div>
}
