import { useRef, useState, type ReactNode } from 'react'
import { sendToParent, StudentReviews } from '@rosie/chinese/parent-reviews'
import { writingOrigin } from '@rosie/chinese/daily-word-scope'
import { OptionalWritingHint, useWritingOptions } from '@rosie/chinese/writing-options'
import { ChevronRight, Eraser, HandwritingCell, HandwritingCandidates, InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import { canAutoCheck, cells, fixedFieldResult, inkCandidates, nextReadingBlank, values, visibleText,
  type Cell, type Practice, type SentencePaper, type Status } from './practice'
import type { Sheet } from './sheets'
import { inkHint } from './inkCheck'
import { ReadingControls, ReadingSolution, showReadingSolution } from '../workbook/ReadingExercise'
import SentenceBoard from './SentenceBoard'

const empty: readonly HandwritingStroke[] = []
const padSize = { width: 1000, height: 1000 }

type Props = {
  parent?: {
    owner: string
    questionKey: string
    busy: boolean
    sending: boolean
    setSending: (sending: boolean) => void
    markParent: (index: number, id: string) => void
    synced: boolean
    onRevision?: () => void
  }
  sheet: Sheet
  practice: Practice
  status: Status
  navigation: (action?: ReactNode, compact?: boolean) => ReactNode
  disabled: boolean
  givenVisible: (cell: Cell) => boolean
  onReveal: (cell: Cell) => void
  onActivate: (index: number) => void
  onWrite: (cell: Cell, strokes: readonly HandwritingStroke[]) => void
  onSentence: (cell: Cell, paper: SentencePaper) => void
  onText: (cell: Cell, text: string) => void
  onCheck: () => void
  onRetry?: () => void
  onMark?: (result: '正确' | '错误') => void
}

export default function AnswerEditor({ parent, sheet, practice, status, navigation, disabled, givenVisible, onReveal, onActivate, onWrite, onSentence, onText, onCheck, onRetry, onMark }: Props) {
  const { allowChallenge,showMarks } = useWritingOptions()
  const { index,active,answers } = practice
  const q = sheet.questions[index]
  const list = cells(q,index)
  const cell = list[active]
  const next = list.findIndex((c,i) => i > active && (!c.given || !givenVisible(c)))
  const { kind,options } = cell.field
  const entry = answers[cell.key]
  const [drawing,setDrawing] = useState(false)
  const [typing,setTyping] = useState(false)
  const [editing, setEditing] = useState<string>()
  const [error,setError] = useState('')
  const submission = useRef<{ id: string; answers: Practice['answers'] } | undefined>(undefined)
  const checked = practice.checked[index]
  const automatic = canAutoCheck(q)
  const sentenceBoard = kind === 'sentence'
  const pendingChar = entry?.paper?.find(mark => !mark.char || mark.char === '□')
  const liveFields = automatic || (!!sheet.readingPage && !q.readingControl && kind !== 'sentence')
  const compactActions = liveFields || sentenceBoard
  const text = visibleText(entry,checked || liveFields)
  const canConfirmChar = liveFields ? /^[\p{Script=Han}⻊]$/u.test(text.trim()) : !!text.trim()
  const saved = practice.reviews[index]
  const review = !saved?.manualId && (q.reviewOnly || status === '选写') ? undefined : saved
  const reason = (review?.result === '正确' && status === '答对了') || (review?.result === '错误' && status === '再想想') ||
    (review?.result === '待复核' && status === '待复核') ? review?.reason : undefined
  const feedback = checked && (status === '答对了' || status === '再想想' || status === '待复核')
  const showFeedback = feedback && (!q.reviewOnly || !!q.solution)
  const inlineCells = !sheet.readingPage && q.fields.every(field => field.kind === 'digit' || field.kind === 'op' || field.kind === 'choice')
  const resultBadge = checked && status !== '选写' && <Badge size="3"
    color={status === '答对了' ? 'green' : status === '再想想' ? 'red' : 'orange'}>{status}</Badge>
  const comment = review?.self ? '对照答案自评' : reason ? 'AI 评语 · ' + reason : undefined
  const keys = options ?? (kind === 'op' ? ['+','−','×','÷'] : '1234567890'.split(''))
  if (parent && review?.manualId) return <div className="space-y-3 text-center">
    <p role="status" className="font-bold">{review.reason || status}</p>
    {status === '待复核' && <p>已提交原稿，等待家长批改。这题先不计分，可以继续做题。</p>}
    {parent.synced ? <StudentReviews owner={parent.owner} source="reading" questionKey={parent.questionKey}
      onUpdated={parent.onRevision} /> : <p className="text-sm">同步后可查看原稿和订正。</p>}
    {navigation()}
    {sheet.readingPage && showReadingSolution(practice,index,status) &&
      <ReadingSolution page={sheet.readingPage} question={q}/>}
  </div>
  const fixed = checked && q.fields.some(field => field.fixedAnswer !== undefined)
    ? fixedFieldResult(q, values(sheet,index,answers)) : undefined
  const variable = q.fields.some(field => field.variableLength)
  const filled = (c: Cell) => !!(answers[c.key]?.text.trim() || answers[c.key]?.strokes.length)
  const hasInk = list.some(c => answers[c.key]?.strokes.length)
  const hasPaperInk = entry?.paper?.some(mark => mark.ink?.length)
  const complete = list.every(c => c.given || c.field.variableLength || c.field.optionalTens || filled(c))
  const canSend = sheet.readingPage ? hasInk || (q.open && list.some(c => answers[c.key]?.text.trim())) :
    (hasInk || hasPaperInk) && complete && status !== '答对了' && status !== '选写' &&
      (checked || status === '请确认')
  const hints = list.flatMap((c,i) => {
    if (review?.pending || (i === active && (drawing || typing)) || (!checked && !complete && i !== active)) return []
    const hint = inkHint(q,c,answers[c.key])
    return hint ? [{ i, hint }] : []
  })
  async function submitParent() {
    if (!parent || !canSend || parent.sending || parent.busy || drawing) return
    parent.setSending(true)
    setError('')
    try {
      // 可省略的格子不当作识别失败，也不发给家长补认。
      const submitted = list.filter(c => !c.field.variableLength || filled(c))
      const originals = submitted.map(c => ({
        hint: inkHint(q,c,answers[c.key]),
        text: c.given || answers[c.key]?.text || '', strokes: c.given ? [] : answers[c.key]?.strokes ?? [],
        width: c.field.kind === 'sentence' ? 1000 * c.box[2] / c.box[3] : 1000,
      }))
      const answer = q.fields.map(field => submitted.filter(c => c.field === field)
        .map(c => c.given || answers[c.key]?.text.trim() || '□').join('') || '□').join('　')
      if (submission.current?.answers !== answers) submission.current = { id: crypto.randomUUID(), answers }
      const paper = hasPaperInk ? entry?.paper : undefined
      const { id } = await sendToParent(parent.owner, submission.current.id, {
        source: 'workbook', question_key: parent.questionKey, answer,
        evidence: { paper, cells: paper && !hasInk ? undefined : originals },
      })
      parent.markParent(index, id)
    } catch (e) {
      setError(e instanceof Error ? e.message : '提交失败，原稿已保留。')
    } finally { parent.setSending(false) }
  }

  function choose(value: string, from = active) {
    setEditing(undefined)
    if (liveFields) setTyping(false)
    const target = liveFields ? nextReadingBlank(list, answers, from) : next
    if (target >= 0) onActivate(target)
    onText(list[from],value)
  }

  function activate(i: number, correct = false) {
    if (liveFields) {
      setTyping(false)
      setEditing(correct ? list[i].key : undefined)
    }
    onActivate(i)
  }

  const nextCell = next >= 0 && <Button size="3" variant="soft" disabled={drawing} onClick={() => activate(next)}>
    {cell.field.variableLength ? list[next].field === cell.field ? '再写一字' : '下一个词' : '下一格'}
    {kind !== 'hanzi' && <ChevronRight size={16}/>}
  </Button>
  const pad = <InlineHandwritingPad key={cell.key} label={`第${active+1}格`} strokes={entry?.strokes ?? empty}
    readOnly={false} onDrawingChange={setDrawing} onChange={ink => {
      if (liveFields) { setEditing(undefined); setTyping(false) }
      onWrite(cell,ink)
    }}
    fullWidth crossGuides compactTools canvasSize={padSize} maxStrokes={36}
    trailingAction={kind === 'hanzi' ? nextCell : undefined} />
  const parentButton = parent && canSend && <Button size="3" variant="soft" color="teal"
    aria-label="提交家长批改" disabled={drawing || parent.busy || parent.sending || (!!pendingChar && !pendingChar.choices)}
    loading={parent.sending} onClick={submitParent}>
    {compactActions ? <><span className="@[22rem]:hidden">交家长</span><span className="hidden @[22rem]:inline">家长批改</span></> : '提交家长批改'}
  </Button>
  return <div className={compactActions ? 'space-y-3 @container' : 'space-y-3'}>
    {q.readingControl ? <ReadingControls question={q} practice={practice} status={status}
      disabled={disabled} onText={onText} onActivate={onActivate}/> : <>
    {q.languageTask?.startsWith('偏旁') && <p className="text-center text-sm text-text-secondary">
      第 1 格写加偏旁后的完整汉字，后两格用这个字组词。
    </p>}
    {variable && <p className="text-center text-sm text-text-secondary">
      每个编号写一个词。认准后会自动跳格，词写完了可以直接点下一个编号，多余的格子可以留空。
    </p>}
    {!inlineCells && kind !== 'sentence' && <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="答题格">
      {list.map((c,i) => {
        if (c.given) return <Button key={c.key} size="3" color="teal" variant={i === active ? 'solid' : 'soft'}
          aria-label={`第${i+1}格 选写 ${givenVisible(c) ? c.given : ''}`} aria-pressed={i === active}
          disabled={drawing || givenVisible(c)} onClick={() => onActivate(i)}>{givenVisible(c) ? c.given : '○'}</Button>
        if (c.field.variableLength && c.offset > 0 && active !== i && !filled(c)) {
          if (c.field !== cell.field || !filled(list[i-1])) return null
          return <Button key={c.key} size="2" variant="soft" color="gray" disabled={drawing}
            aria-label={'给词语' + c.field.before + '加一格'} onClick={() => activate(i)}>＋</Button>
        }
        const a = answers[c.key]
        const shown = visibleText(a,checked || liveFields)
        const handwritten = liveFields && !!a?.strokes.length
        const uncertain = handwritten && !a?.reading && !shown
        const inkLabel = handwritten ? (a?.reading ? '识别中' : '待确认') : a?.strokes.length ? '已书写' : '空白'
        return <div key={c.key} className="flex items-center gap-1">
          {!c.offset && c.field.before && <span className="text-xl font-bold">{c.field.before}</span>}
          <HandwritingCell active={i === active} value={shown} hasInk={!!a?.strokes.length}
            reading={handwritten && a?.reading} uncertain={uncertain} disabled={drawing}
            label={(c.field.variableLength ? `词语${c.field.before}第${c.offset+1}格` : `第${i+1}格`) +
              ' ' + (shown || inkLabel) + (handwritten ? '，点选可改字' : '')}
            onSelect={() => activate(i, handwritten && editing !== c.key)} />
        </div>
      })}
      {kind === 'hanzi' && !cell.given && <Button size="3" color="gray" variant="ghost" disabled={drawing}
        aria-expanded={typing} onClick={() => {
          if (liveFields) onActivate(active)
          setEditing(undefined)
          setTyping(!typing)
        }}>
        {typing ? '收起' : entry?.strokes.length ? '改字' : '打字'}
      </Button>}
    </div>}

    {cell.given ? <div className="flex flex-wrap items-center justify-center gap-3">
      <span className="text-text-secondary text-sm">{status === '选写' ? '这个词不用写。' : '这一格不计入原卷成绩。'}</span>
      {nextCell}
    </div> : sentenceBoard ? <SentenceBoard entry={entry} originalAspect={cell.box[2] / cell.box[3]} label={q.title} disabled={disabled || !!parent?.sending}
      drawing={drawing} onDrawing={setDrawing} onChange={paper => onSentence(cell,paper)} />
    : kind === 'pinyin' ? <div className="space-y-2 text-center">
      <p className="text-sm">选一个完整读音，也可以输入拼音，用数字标声调。</p>
      <TextField.Root size="3" aria-label="填写读音" autoCapitalize="none" autoCorrect="off"
        value={text} maxLength={12} onChange={event => onText(cell,event.target.value)}/>
      {cell.field.syllables && <div className="flex flex-wrap justify-center gap-2">
        {cell.field.syllables.map(sound => <Button key={sound} color="blue" size="3"
          aria-pressed={text === sound} variant={text === sound ? 'solid' : 'soft'}
          onClick={() => onText(cell, sound)}>{sound}</Button>)}
      </div>}
    </div> : kind === 'hanzi' ? <div className="mx-auto w-[clamp(12rem,27svh,16rem)] max-w-full space-y-2 sm:w-72">
      {typing && <div className="flex flex-wrap items-center justify-center gap-2">
        <TextField.Root size="3" className="w-36" value={text} aria-label="手动修正这个字"
          placeholder="也可以打字" disabled={drawing} autoFocus={liveFields} onFocus={e => { if (liveFields) e.target.select() }}
          onChange={e => onText(cell,e.target.value)}
          onBlur={e => {
            const char = Array.from(e.target.value.trim())[0] ?? ''
            if (char !== text) onText(cell,char)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && canConfirmChar) choose(Array.from(text.trim())[0])
          }} />
        {liveFields && <Button size="3" variant="soft" color="teal"
          disabled={drawing || !canConfirmChar} onClick={() => choose(text.trim())}>确认</Button>}
        {(!liveFields || !entry?.strokes.length) && <Button aria-label="清空本格" variant="soft" color="gray" disabled={drawing || !entry} onClick={() => onWrite(cell,[])}>
          <Eraser size={16}/>
        </Button>}
      </div>}
      <div className="text-blue-800">{pad}</div>
      {!liveFields && !!entry?.strokes.length && <div className="flex min-h-10 flex-wrap items-center justify-center gap-2" role="status">
        {!entry.reading && !drawing && !text && <span className="text-sm">可继续写或重写</span>}
        <Button size="3" variant="soft" color="orange" disabled={drawing}
          aria-label={'重写第'+(active+1)+'格'} onClick={() => { setTyping(false); onWrite(cell,[]) }}>
          <Eraser size={16}/> 重写
        </Button>
      </div>}
    </div> : <div className="flex flex-wrap items-center justify-center gap-4">
      {!options && <div className="w-44 max-w-full text-blue-800">{pad}</div>}
      <div className="flex max-w-full flex-col items-center gap-3">
        <div className={inlineCells && text && (entry?.confirmed || !entry?.strokes.length) ? 'sr-only' : 'text-text-secondary text-sm font-bold'} aria-live="polite">
          {options ? '点选答案' : entry?.reading ? '正在识别…' : text ? (entry?.strokes.length && !entry.confirmed ? '识别为 ' : '已填 ') + text :
            entry?.strokes.length ? '可以检查、重写或直接输入' :
            cell.field.optionalTens ? '一位数只填一格，另一格可以跳过' :
            '一格写一个' + (kind === 'op' ? '符号' : '数字')}
        </div>
        <div className={options ? 'flex flex-wrap justify-center gap-2' : 'grid grid-cols-4 gap-2'}>
          {keys.map(key => <Button key={key} size="3" variant={text === key ? 'solid' : 'soft'} color="blue" aria-pressed={text === key}
            disabled={drawing} onClick={() => choose(key)}>{key}</Button>)}
        </div>
        <div className="flex items-center gap-2">
          {inlineCells && liveFields && !!entry?.strokes.length && text && <Button variant="soft" color="gray"
            disabled={drawing} aria-expanded={editing === cell.key} onClick={() => activate(active, editing !== cell.key)}>
            {editing === cell.key ? '收起候选' : '改选'}
          </Button>}
          {(!liveFields || !entry?.strokes.length) && <Button variant="ghost" color="gray" disabled={drawing || !entry} onClick={() => onWrite(cell,[])}>
            <Eraser size={16}/> 清空
          </Button>}
          {nextCell}
        </div>
      </div>
    </div>}

    {hints.length > 0 && <StickerCard variant="soft" tone="paper" size="sm" className="space-y-2">
      <div className="space-y-2" role="status" aria-label="未自动确认的原因">
        {hints.map(({i,hint}) => <div key={i} className="flex items-center gap-2">
          <Button size="2" variant="soft" color="orange" disabled={drawing} aria-pressed={active === i}
            aria-label={`查看第 ${i+1} 格笔迹`} onClick={() => { setTyping(false); activate(i) }}>第 {i+1} 格</Button>
          <span className="min-w-0 flex-1 text-sm leading-5">{hint}</span>
        </div>)}
      </div>
      {!sheet.readingPage && parentButton && <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm">不用选字，可以直接交原稿</span>
        {parentButton}
      </div>}
    </StickerCard>}
    {!sheet.readingPage && !hints.length && parentButton && <div className="text-center">{parentButton}</div>}
    {!sentenceBoard && (liveFields || (checked && status === '请确认')) && list.map((c,i) => {
      const a = answers[c.key]
      if (c.given || !a?.strokes.length || a.reading) return null
      const correcting = liveFields && editing === c.key && i === active
      if (a.text.trim() && !correcting) return null
      if (liveFields && ((i === active && typing) || (i !== active && !checked))) return null
      if (c.field.kind === 'sentence') return <p key={c.key} role="status" className="text-center text-sm">请在上方补充或修正这句话。</p>
      if (a.inkCheck === 'order' && !a.confirmed) {
        if (!liveFields && i === active) return null
        return <div key={c.key} className="text-center">
          <Button variant="soft" color="orange" disabled={drawing}
            onClick={() => { activate(i); onWrite(c,[]) }}>重写第 {i+1} 格</Button>
        </div>
      }
      const candidates = inkCandidates(a)
      return <HandwritingCandidates key={c.key} index={i} candidates={candidates} value={a.text} disabled={drawing}
        onChoose={value => liveFields ? choose(value,i) : onText(c,value)}
        onClear={() => { activate(i); onWrite(c,[]) }}>
        {liveFields && c.field.kind === 'hanzi' && <Button variant="soft" color="teal" disabled={drawing}
          onClick={() => { activate(i); setTyping(true) }}>打字</Button>}
      </HandwritingCandidates>
    })}
    </>}
    {error && <p role="alert" className="text-center text-red-800">{error}</p>}
    {navigation(<>
      {(!automatic || (!checked && (status === '请确认' || status === '答对了' || status === '再想想'))) && status !== '选写' && <Button size="3" onClick={onCheck} loading={review?.pending} aria-label={q.reviewOnly ? '提交本题' : '检查本题'}
        disabled={drawing || disabled || !!pendingChar || status === '未做' || practice.reviews[index]?.skipped}>
        {q.reviewOnly ? '提交本题' : compactActions ? <span>检查<span className="hidden @[22rem]:inline">本题</span></span> : '检查本题'}
      </Button>}
      {!!sheet.readingPage && parentButton}
    </>, compactActions)}
    {resultBadge && !showFeedback && <div className="text-center" role="status">{resultBadge}</div>}
    {list.map((c,i) => c.given && <div key={c.key} className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
      <span>第 {i+1} 格{givenVisible(c) && ' · ' + c.given}</span>
      {showMarks && <Badge color="teal">{givenVisible(c) ? '已给出' : '选写'}</Badge>}
      {givenVisible(c) && showMarks && <span className="text-text-secondary">{writingOrigin(c.given)}</span>}
      <OptionalWritingHint char={c.given} word={q.daily?.word} position={i} disabled={drawing} onReveal={() => onReveal(c)}/>
      {allowChallenge && <OptionalWritingHint char={c.given} word={q.daily?.word} position={i} disabled={drawing} challengeOnly/>}
      {!givenVisible(c) && <Button type="button" variant="soft" color="gray" disabled={drawing}
        aria-label={`看第${i+1}格的字`} onClick={() => {
          onReveal(c)
          if (i === active && next >= 0) onActivate(next)
        }}>看这个字</Button>}
    </div>)}
    {fixed && <p role="status" className="text-center font-bold">
      {fixed.label}{fixed.correct ? '答对了' : '不对，再数一数自然段吧'}{fixed.correct && status === '待复核' && '，请核对颜色词'}
    </p>}
    {review?.error && <p className="text-center text-sm" role="status">{review.error}，可以使用本地结果或手动改填。</p>}
    {checked && status === '换个算式' && <p className="text-center font-bold text-orange-800">
      {q.distinctMethod ? '试试先补齐再减，或者先分组再加。只交换数字的位置还是同一种方法。' : '这道算式写过了，试试交换两个乘数。'}
    </p>}
    {feedback && !showFeedback && q.reference && <p className="text-center font-bold">参考写法　{q.reference}</p>}
    {showFeedback && <StickerCard variant="soft" tone={status === '答对了' ? 'mint' : 'paper'} size="sm"
      className={q.solution ? 'mx-auto max-w-2xl space-y-3' : 'mx-auto w-fit max-w-full space-y-2'}>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div role="status" className="flex min-w-0 flex-wrap items-center justify-center gap-x-3 gap-y-1">
          {resultBadge}
          {!sheet.readingPage && q.reference && <p className="min-w-0 text-center">
            <span className="mr-2 text-sm text-text-secondary">
              {q.distinctFrom !== undefined ? '两行示例（可交换顺序）' : q.open ? '参考示例' : '参考答案'}
            </span>
            <strong>{q.distinctFrom !== undefined && sheet.questions[q.distinctFrom].reference + ' 和 '}{q.solution?.answer ?? q.reference}</strong>
          </p>}
        </div>
        {status === '再想想' && onRetry && <Button color="orange" variant="soft" disabled={drawing || disabled}
          aria-label="清空这题重新练" onClick={onRetry}><Eraser size={15}/>重新练习</Button>}
      </div>
      {q.solution && <section className="space-y-2 border-t-2 border-kid-line pt-3 text-left">
        <h3 className="font-bold">解题思路</h3>
        <ol className="space-y-2">
          {q.solution.steps.map((step,i) => <li key={i} className="flex items-baseline gap-2 leading-7">
            <Badge size="2" color="blue">{i+1}</Badge>
            <span>{step}</span>
          </li>)}
        </ol>
        {q.solution.correction && <p className="text-sm leading-6 text-orange-800">
          <strong>核对提示　</strong>{q.solution.correction}
        </p>}
      </section>}
      {comment && <p className="text-center text-sm">{comment}</p>}
      {sheet.readingPage && <ReadingSolution page={sheet.readingPage} question={q}/>}
      {status === '待复核' && !q.reviewOnly && <p className="mt-1 text-center text-sm">还有其他答法，这题先不计分。</p>}
      {q.open && onMark && fixed?.correct !== false && <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {fixed ? '对照后自评颜色词' : '对照后自评'}
        <Button disabled={disabled} color="green" variant="soft" onClick={() => onMark('正确')}>答对了</Button>
        <Button disabled={disabled} color="orange" variant="soft" onClick={() => onMark('错误')}>需订正</Button>
      </div>}
    </StickerCard>}
  </div>
}
