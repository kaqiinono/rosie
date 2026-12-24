import { useState } from 'react'
import { writingOrigin } from '@rosie/chinese/daily-word-scope'
import { OptionalWritingHint, useWritingOptions } from '@rosie/chinese/writing-options'
import { ChevronRight, Eraser, InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button, TextArea, TextField } from '@rosie/ui/themes'
import { cells, type Cell, type Practice, type Status } from './practice'
import type { Sheet } from './sheets'
import type { RecognitionMode } from './cloudReview'
import { ReadingControls } from '../workbook/ReadingExercise'

const empty: readonly HandwritingStroke[] = []
const padSize = { width: 1000, height: 1000 }

type Props = {
  sheet: Sheet
  practice: Practice
  status: Status
  mode: RecognitionMode
  disabled: boolean
  givenVisible: (cell: Cell) => boolean
  onReveal: (cell: Cell) => void
  onActivate: (index: number) => void
  onWrite: (cell: Cell, strokes: readonly HandwritingStroke[]) => void
  onText: (cell: Cell, text: string) => void
  onCheck: () => void
  onMark?: (result: '正确' | '错误') => void
}

export default function AnswerEditor({ sheet, practice, status, mode, disabled, givenVisible, onReveal, onActivate, onWrite, onText, onCheck, onMark }: Props) {
  const { allowChallenge,showMarks } = useWritingOptions()
  const { index,active,answers } = practice
  const q = sheet.questions[index]
  const list = cells(q,index)
  const cell = list[active]
  const next = list.findIndex((c,i) => i > active && (!c.given || !givenVisible(c)))
  const { kind,options } = cell.field
  const entry = answers[cell.key]
  const text = entry?.text ?? ''
  const [drawing,setDrawing] = useState(false)
  const checked = practice.checked[index]
  const review = q.reviewOnly || status === '选写' ? undefined : practice.reviews[index]
  const reason = (review?.result === '正确' && status === '答对了') || (review?.result === '错误' && status === '再想想') ||
    (review?.result === '待复核' && status === '待复核') ? review?.reason : undefined
  const feedback = checked && (status === '答对了' || status === '再想想' || status === '待复核')
  const keys = options ?? (kind === 'op' ? ['+','−','×','÷'] : '1234567890'.split(''))
  function choose(value: string) {
    onText(cell,value)
    if (next >= 0) onActivate(next)
  }

  return <div className="space-y-4">
    {q.readingControl ? <ReadingControls question={q} practice={practice} status={status}
      disabled={disabled} onText={onText} onActivate={onActivate}/> : <>
    {kind !== 'sentence' && <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="答题格">
      {list.map((c,i) => {
        if (c.given) return <Button key={c.key} size="3" color="teal" variant={i === active ? 'solid' : 'soft'}
          aria-label={`第${i+1}格 选写 ${givenVisible(c) ? c.given : ''}`} aria-pressed={i === active}
          disabled={drawing || givenVisible(c)} onClick={() => onActivate(i)}>{givenVisible(c) ? c.given : '○'}</Button>
        const a = answers[c.key]
        return <div key={c.key} className="flex items-center gap-1">
          {!c.offset && c.field.before && <span className="text-xl font-bold">{c.field.before}</span>}
          <Button size="3" variant={i === active ? 'solid' : 'soft'} color={i === active ? 'blue' : a?.text ? 'teal' : 'gray'}
            aria-label={`第${i+1}格 ${a?.text ?? ''}`} aria-pressed={i === active}
            disabled={drawing} onClick={() => onActivate(i)}>
            {a?.reading ? '…' : a?.text || (a?.strokes.length ? '?' : '＿')}
          </Button>
        </div>
      })}
    </div>}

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
    {cell.given ? <div className="flex flex-wrap items-center justify-center gap-3">
      <span className="text-text-secondary text-sm">{status === '选写' ? '这个词不用写。' : '这一格不计入原卷成绩。'}</span>
      {next >= 0 && <Button variant="soft" onClick={() => onActivate(next)}>下一格 <ChevronRight size={16}/></Button>}
    </div> : kind === 'sentence' ? <div className="space-y-3">
      <p className="text-center text-sm">{mode === 'local' ? '整句在本地识别，写好后对照例句。' : '手写或打字作答，检查时由 AI 评阅。'}</p>
      {(!text || entry?.strokes.length) && <InlineHandwritingPad label={q.title}
        strokes={entry?.strokes.map(line => line.map(p => ({ x: p.x/5, y: p.y/5 }))) ?? empty}
        readOnly={false} onDrawingChange={setDrawing}
        onChange={ink => onWrite(cell,ink.map(line => line.map(p => ({ x: p.x*5, y: p.y*5 }))))}
        canvasSize={{ width: 200*cell.box[2]/cell.box[3], height: 200 }} fullWidth />}
      {(!entry?.strokes.length || checked || entry.confirmed || entry.ocr) && <TextArea size="3" rows={2} value={text} maxLength={100}
        placeholder={entry?.strokes.length ? '在这里修正识别结果' : '也可以打字…'} aria-label={q.title}
        onChange={event => onText(cell,event.target.value)} />}
    </div> : kind === 'pinyin' ? <div className="space-y-2 text-center">
      <p className="text-sm">输入带声调的拼音，也可以用数字标声调。</p>
      <TextField.Root size="3" aria-label="填写读音" autoCapitalize="none" autoCorrect="off"
        value={text} maxLength={12} onChange={event => onText(cell,event.target.value)}/>
      <div className="flex justify-center gap-2">
        {['ā','á','ǎ','à'].map(a => <Button key={a} color="blue" variant="soft" size="3"
          onClick={() => onText(cell, /[aāáǎà]/i.test(text) ? text.replace(/[aāáǎà]/i,a) : text + a)}>{a}</Button>)}
      </div>
    </div> : <div className="flex flex-wrap items-center justify-center gap-4">
      {!options && <div className="w-44 max-w-full text-blue-800">
        <InlineHandwritingPad key={cell.key} label={`第${active+1}格`} strokes={entry?.strokes ?? empty}
          readOnly={false} onDrawingChange={setDrawing} onChange={ink => onWrite(cell,ink)}
          fullWidth crossGuides compactTools canvasSize={padSize} maxStrokes={36} />
      </div>}
      <div className="flex max-w-full flex-col items-center gap-3">
        <div className="text-text-secondary text-sm font-bold" aria-live="polite">
          {options ? '点选答案' : entry?.reading ? '正在识别…' : text ? (entry?.strokes.length && !entry.confirmed ? '识别为 ' : '已填 ') + text :
            entry?.strokes.length ? (mode === 'local' || checked || q.reviewOnly ? '请确认、重写或直接输入' : '检查时会用视觉模型补认') :
            cell.field.optionalTens ? '一位数只填一格，另一格可以跳过' :
            cell.field.variableLength ? '每个词一组，多出的格子可以留空' :
            '一格写一个' + (kind === 'hanzi' ? '字' : kind === 'op' ? '符号' : '数字')}
        </div>
        {kind === 'hanzi' ? <TextField.Root size="3" className="w-36" value={text} aria-label="手动修正这个字"
          placeholder="也可以打字" disabled={drawing}
          onChange={e => onText(cell,e.target.value)}
          onBlur={e => {
            const char = Array.from(e.target.value.trim())[0] ?? ''
            if (char !== text) onText(cell,char)
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && text.trim()) choose(Array.from(text.trim())[0])
          }} />
          : <div className={options ? 'flex flex-wrap justify-center gap-2' : 'grid grid-cols-4 gap-2'}>
            {keys.map(key => <Button key={key} size="3" variant={text === key ? 'solid' : 'soft'} color="blue"
              disabled={drawing} onClick={() => choose(key)}>{key}</Button>)}
          </div>}
        <div className="flex items-center gap-2">
          <Button variant="ghost" color="gray" disabled={drawing || !entry} onClick={() => onWrite(cell,[])}>
            <Eraser size={16}/> 清空
          </Button>
          {next >= 0 && <Button variant="soft" disabled={drawing} onClick={() => onActivate(next)}>
            下一格 <ChevronRight size={16}/>
          </Button>}
        </div>
      </div>
    </div>}

    {list.some(c => !c.given && answers[c.key]?.strokes.length) && <StickerCard variant="soft" tone="sky" size="sm">
      <div className="grid grid-cols-[3rem_repeat(4,minmax(0,1fr))] items-center gap-1 text-center text-sm font-bold">
        <span>笔迹</span><span>轨迹</span><span>OCR</span><span>云端</span><span>判题用字</span>
      </div>
      {list.map((c,i) => {
        const a = answers[c.key]
        if (c.given || !a?.strokes.length) return null
        const sentence = c.field.kind === 'sentence'
        const candidates = Array.from(new Set([a.vision,a.local,...(a.candidates ?? [])]
          .filter((v): v is string => !!v))).slice(0,4)
        const sending = review?.pending && !a.confirmed && (mode === 'compare' || !a.local)
        return <div key={c.key} className="mt-2">
          <div className="grid grid-cols-[3rem_repeat(4,minmax(0,1fr))] items-center gap-1 text-center text-sm break-all">
            <Button size="2" variant={i === active ? 'solid' : 'soft'} color="blue" onClick={() => onActivate(i)}
              aria-label={`查看第${i+1}格笔迹`} disabled={drawing}>
              {sentence ? '整句' : <svg width="26" height="26" viewBox="0 0 1000 1000" aria-hidden="true">
                {a.strokes.map((line,j) => <polyline key={j} points={line.map(p => p.x+','+p.y).join(' ')}
                  stroke="currentColor" strokeWidth="48" strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
              </svg>}
            </Button>
            <span>{sentence ? '—' : a.reading ? '…' : a.trace || '未认出'}</span>
            <span>{a.reading ? '…' : a.ocr || '未认出'}</span>
            <span>{a.vision ?? (sending ? '识别中' : a.visionFailed ? '请求失败' : a.vision === null ? '未认出' : '未调用')}</span>
            <strong>{a.reading ? '…' : a.text || '待确认'}{a.confirmed && '（手动）'}</strong>
          </div>
          {a.word && a.word !== a.ocr && !a.reading && <p className="mt-1 text-center text-sm">整词识别时，第 {i+1} 格像「{a.word}」</p>}
          {!a.reading && !a.text && !a.confirmed && candidates.length > 0 && <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm">
            第 {i+1} 格，你写的是
            {candidates.map(value => <Button key={value} size="3" disabled={drawing} onClick={() => onText(c,value)}>{value}</Button>)}
            <Button variant="soft" color="gray" disabled={drawing} onClick={() => { onActivate(i); onWrite(c,[]) }}>重写</Button>
          </div>}
        </div>
      })}
    </StickerCard>}
    </>}
    {status !== '选写' && <div className="flex flex-wrap items-center justify-center gap-3">
      <Button size="3" onClick={onCheck} loading={review?.pending} disabled={drawing || disabled || status === '未做' || practice.reviews[index]?.skipped}>{q.reviewOnly ? '提交本题' : '检查本题'}</Button>
      {checked && <Badge size="3" color={status === '答对了' ? 'green' : status === '再想想' ? 'red' : 'orange'}>{status}</Badge>}
    </div>}
    {review?.error && <p className="text-center text-sm" role="status">{review.error}，可以使用本地结果或手动改填。</p>}
    {checked && status === '换个算式' && <p className="text-center font-bold text-orange-800">
      {q.distinctMethod ? '试试先补齐再减，或者先分组再加。只交换数字的位置还是同一种方法。' : '这道算式写过了，试试交换两个乘数。'}
    </p>}
    {feedback && q.reviewOnly && q.reference && <p className="text-center font-bold">参考写法　{q.reference}</p>}
    {feedback && !q.reviewOnly && <StickerCard variant="soft" tone={status === '答对了' ? 'mint' : 'paper'} size="sm" role="status">
      <p className="mb-1 text-center text-sm">{review?.self ? '对照答案自评' : reason ? 'AI 评语 · ' + reason : status === '待复核' ? '暂未判定' : '按题目答案规则判分'}</p>
      <p className="text-center font-bold">{q.distinctFrom !== undefined
        ? '两行示例（可交换顺序）　' + sheet.questions[q.distinctFrom].reference + ' 和 ' + q.reference
        : (q.open ? '参考示例　' : '参考答案　') + q.reference}</p>
      {status === '待复核' && <p className="mt-1 text-center text-sm">还有其他答法，这题先不计分。</p>}
      {q.open && onMark && <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        对照后自评
        <Button disabled={disabled} color="green" variant="soft" onClick={() => onMark('正确')}>答对了</Button>
        <Button disabled={disabled} color="orange" variant="soft" onClick={() => onMark('错误')}>需订正</Button>
      </div>}
    </StickerCard>}
  </div>
}
