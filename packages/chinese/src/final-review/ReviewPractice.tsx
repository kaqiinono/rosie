'use client'

import { useEffect, useRef, useState } from 'react'
import { AppDialog, InlineHandwritingPad, StickerCard, Volume2 } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { shuffle } from '../utils/chinese-helpers'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import { speakChinese } from '../utils/speak-chinese'
import { OptionalWritingHint, useWritingOptions } from '../writing-options'
import { writingOrigin } from './dailyScope'
import { ScopeLookup } from './WordHandbook'
import { exerciseOf } from './exerciseBank'
import { ExerciseBoard } from './exerciseBoard'
import { ExerciseRecorder } from './exerciseRecorder'
import { SpellingPractice } from './SpellingPractice'
import { topics, type ReviewItem } from './types'
import { ReadingMarks } from './ReadingMarks'
import SentenceBoard from './SentenceBoard'
import { PictureEditor } from './PictureEditor'
import { storyNumber } from './picture-writing'
import { StoryAnswer, StoryPrompt } from './PictureWriting'
import { useReviewDraft, type ReviewInk } from './useReviewDraft'
import type { Result } from './useReviewProgress'

const checkpoints: Record<string, string> = {
  'read-express-note': '称呼写给小乐了吗？写清去哪儿、找谁拿书了吗？末尾有小宁的名字和留条日期吗？',
  'read-express-note-repair': '约定的时间、地点和要做的事写全了吗？签名下面写的是留条那天吗？',
  'read-express-request': '有礼貌地说清换值日的原因、谁哪天值日，还问了对方愿不愿意吗？',
  'read-express-craft': '作品、材料和做法都说到了吗？别人听完能按顺序做出来吗？',
  'read-express-toy': '有没有写出玩具的样子和喜欢它的理由？每句话都加标点了吗？',
  'read-express-mouse': '写了看见什么、怎么做、后来怎样了吗？句子读得通吗？',
}

function checkpoint(item: ReviewItem) {
  if (checkpoints[item.id]) return checkpoints[item.id]
  if (item.write) return '题目问的都写到了吗？读一遍，看看句子和标点有没有漏。'
  if (item.topic === 'recite') return '顺序对吗？有没有漏字、添字或换字？'
  if (item.topic === 'writing') return '笔画、部首和组词都对了吗？'
  if (item.ink) return '从左往右对一对，手写的字都写对了吗？'
  if (item.topic === 'reading') return '每个问题都答到了吗？回到短文里找一找根据。'
  if (item.topic === 'sentence') return '句子说完整了吗？读一遍，意思和题目要求一样吗？'
  if (item.topic === 'dictionary') return '查找的步骤对吗？读音和组词都说了吗？'
  return '每个问题都说清楚了吗？意思说对就可以。'
}

function Knowledge({ item }: { item: ReviewItem }) {
  return <AppDialog title="看知识点" presentation="bottom-drawer"
    trigger={<Button type="button" color="gray" variant="soft">看知识点</Button>}>
    <div className="mx-auto max-w-xl space-y-3 pb-4">
      {item.topic === 'words' ? <ScopeLookup word={item.title} /> : <h4 className="text-lg font-black">{item.title}</h4>}
      <p className="text-lg leading-8 whitespace-pre-line">{item.study}</p>
      <p className="leading-7">{item.tip}</p>
      {item.source && item.source !== item.study && <p className="text-sm text-text-secondary">{item.source}</p>}
    </div>
  </AppDialog>
}

function OptionalBox({ char, pinyin, reading, disabled }: {
  char: string; pinyin: string; reading: boolean; disabled: boolean
}) {
  const { autoSkip, allowChallenge, showMarks } = useWritingOptions()
  const [shown, setShown] = useState(false)
  const visible = reading || autoSkip || shown
  return <StickerCard tone="paper" elevation="flat" className="flex h-full flex-col items-center justify-center gap-3 px-1!">
    {showMarks && <Badge color="violet">{reading ? '认读' : visible ? '已给出' : '选写'}</Badge>}
    {visible && <strong className="text-5xl">{char}</strong>}
    {visible && showMarks && <p className="text-center text-sm text-text-secondary">{writingOrigin(char)}</p>}
    <div className="flex flex-wrap justify-center gap-2">
      <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} onReveal={() => setShown(true)} />
      {allowChallenge && <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} challengeOnly />}
      {!visible && <Button color="gray" variant="soft" disabled={disabled} onClick={() => setShown(true)}>看这个字</Button>}
    </div>
  </StickerCard>
}

function WritingBoxes({ item, locked, ink, onChange }: {
  item: ReviewItem; locked: boolean; ink: ReviewInk; onChange: (ink: ReviewInk) => void
}) {
  const [drawing, setDrawing] = useState<number | null>(null)
  const characters = Array.from(item.dailySyllables ? item.title : item.answer)
  return <div className={characters.length === 1 ? 'mx-auto max-w-64' : 'mx-auto grid max-w-xl grid-cols-2 gap-3'}>
    {characters.map((char, i) => <div key={i} className="flex min-w-0 flex-col gap-2">
      {item.dailySyllables && <span className="text-center text-xl font-bold">{item.dailySyllables[i]}</span>}
      {item.dailySyllables && item.outside?.includes(char)
        ? <OptionalBox char={char} pinyin={item.dailySyllables[i]} reading={!item.ink || locked} disabled={drawing !== null} />
        : <InlineHandwritingPad fullWidth crossGuides compactTools
            canvasSize={{ width: 1000, height: 1000 }} maxStrokes={64} label={`第${i + 1}个字`}
            readOnly={locked || (drawing !== null && drawing !== i)} strokes={ink[i] ?? []}
            onDrawingChange={active => setDrawing(prev => active ? i : prev === i ? null : prev)}
            onChange={value => onChange({ ...ink, [i]: value })} />}
    </div>)}
  </div>
}

type ReviewPracticeProps = {
  autoAdvance?: boolean
  item: ReviewItem
  saving: boolean
  remaining: number
  completed?: number
  draftKey?: string
  owner?: string
  onWritingBusy?: (value: boolean) => void
  onMark: (result: Result, submittedToParent?: boolean, attempted?: boolean) => void
  onContinue?: () => void
}

export function ReviewPractice(props: ReviewPracticeProps) {
  const key = `${props.draftKey ?? ''}:${props.item.id}`
  return props.item.spelling
    ? <SpellingPractice key={key + ':' + props.item.spelling.readings.join(' ')}
        {...props} spelling={props.item.spelling} knowledge={<Knowledge item={props.item} />} />
    : <PracticeQuestion key={key} {...props} />
}

function PracticeQuestion({ item, autoAdvance = true, saving, remaining, completed, draftKey, owner, onWritingBusy, onMark }: ReviewPracticeProps) {
  const exercise = exerciseOf(item)
  const [choices] = useState(() => shuffle(item.choices ?? []))
  const editor = useReviewDraft(item, draftKey)
  const { draft, update, failed } = editor
  const { picked, values } = draft
  const [selfChecked, setSelfChecked] = useState(false)
  const [recorded, setRecorded] = useState(false)
  const [drawing, setDrawing] = useState(false)
  const graded = !!choices.length || !!exercise
  const readingReply = !!owner && item.topic === 'reading' && !graded
  const sentence = !graded && !item.story && !readingReply && !item.ink &&
    (item.write || item.topic === 'sentence' || item.topic === 'reading')
  // Only work entered before revealing the answer can earn a self-assessment reward.
  const attempted = item.ink
    ? Array.from(item.dailySyllables ? item.title : item.answer).every((ch, i) =>
        (item.dailySyllables && item.outside?.includes(ch)) || !!draft.ink?.[i]?.length)
    : recorded || ((sentence || !!item.write) && !!draft.text?.replace(/[□\s]/gu, ''))
  const [speechError, setSpeechError] = useState(false)
  const feedback = useRef<HTMLDivElement>(null)
  const { showMarks } = useWritingOptions()
  const revealed = !!picked || !!draft.checked || selfChecked
  const correct = exercise ? exercise.expected.every((value, i) => values?.[i] === value) : picked === item.answer
  const next = remaining === 1 ? '完成' : '下一题'
  const edited = useRef(false)
  function markAnswer() {
    edited.current = false
    onMark(correct ? 'correct' : 'wrong')
  }
  useEffect(() => {
    if (revealed) feedback.current?.scrollIntoView?.({ block: 'nearest' })
  }, [revealed])
  useEffect(() => {
    if (!autoAdvance || !edited.current || !revealed || !correct || saving) return
    const timer = window.setTimeout(() => {
      if (!edited.current) return
      edited.current = false
      onMark('correct')
    }, 500)
    return () => window.clearTimeout(timer)
  }, [revealed, correct, saving, onMark, autoAdvance])
  return <div className={item.story || readingReply ? 'mx-auto max-w-5xl space-y-4 pb-4' : 'mx-auto max-w-2xl space-y-4 pb-4'}>
    <div className="flex flex-wrap items-center gap-2">
      <Badge size="2" color="teal">{topics[item.topic][0]}</Badge>
      {item.topic === 'words' && !item.id.startsWith('retry-') && <Button color="teal" variant="soft"
        onClick={() => {
          if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) setSpeechError(true)
          else speakChinese(item.title)
        }}><Volume2 size={16} />听一听</Button>}
      {item.outside && !item.dailySyllables && showMarks && <Badge color="orange">只补一个字</Badge>}
      <span className="ml-auto text-sm text-text-secondary">{completed !== undefined
        ? `已完成 ${completed} / ${completed + remaining} 题`
        : remaining === 1 ? '最后一题' : `还剩 ${remaining} 题`}</span>
    </div>
    {speechError && <p role="status" className="text-sm text-text-secondary">设备暂时不能朗读，可以看拼音练习。</p>}
    {(item.topic === 'text' || item.topic === 'expression') && <p className="font-bold">
      {item.story && <Badge size="2" color="teal" className="mr-2">{storyNumber(item.story)}</Badge>}{item.title}</p>}
    {item.topic === 'reading' && <p className="font-bold">{item.group}</p>}
    {item.passage && <StickerCard tone="paper" elevation="flat" className="text-lg leading-9 whitespace-pre-line">
      {item.topic === 'reading' ? <ReadingMarks passage={item.passage} /> : item.passage}
    </StickerCard>}
    {item.story ? <StoryPrompt story={item.story} /> :
      <h3 className="text-xl leading-relaxed font-black whitespace-pre-line sm:text-2xl">
        <QuizBlankText display={item.prompt} selection={picked} />
      </h3>}
    {item.dailySyllables && <p className="text-text-secondary">只核对手写格里的字。</p>}
    {item.outside && !item.dailySyllables && <div className="flex flex-wrap items-center gap-2">
      {[...item.outside].map(char => <div key={char} className="flex items-center gap-2">
        <strong>{char}</strong>{showMarks && <span className="text-sm text-text-secondary">{writingOrigin(char)}</span>}
        <OptionalWritingHint char={char} word={item.title} />
        <OptionalWritingHint char={char} word={item.title} challengeOnly />
      </div>)}
    </div>}
    {item.ink && <WritingBoxes item={item} locked={revealed}
      ink={draft.ink ?? {}} onChange={ink => update({ ink })} />}
    {item.story || readingReply ? <PictureEditor owner={owner} story={item.story} readingKey={readingReply ? item.id : undefined}
      editor={editor} locked={revealed} onSubmitted={() => onMark('self', true)}
      onBusy={onWritingBusy} onReveal={() => setSelfChecked(true)} /> : sentence && <SentenceBoard label="我的答案" entry={draft}
      drawing={drawing} onDrawing={setDrawing} disabled={saving} locked={revealed}
      onChange={(paper, text) => update({ paper, text })} />}
    {exercise && <ExerciseBoard exercise={exercise} checked={revealed} values={values ?? exercise.expected.map(() => '')}
      onChange={values => {
        edited.current = true
        update({ values, checked: values.every(Boolean) })
      }} onCheck={() => update({ checked: true })} />}
    {!!choices.length && <div className="grid gap-3">
      {choices.map(value => <Button key={value} size="3" className="h-auto! min-h-12 justify-start! py-3! text-left whitespace-normal!"
        color={revealed && value === item.answer ? 'green' : picked === value ? 'red' : 'orange'}
        variant={revealed && (value === picked || value === item.answer) ? 'solid' : 'soft'}
        aria-pressed={picked === value} aria-disabled={revealed} onClick={() => {
          if (!revealed) {
            edited.current = true
            update({ picked: value })
          }
        }}>{value}</Button>)}
    </div>}
    {failed && <p role="alert" className="text-sm text-red-800">本机未能暂存这道题的作答，退出前请先完成本题。</p>}
    {item.oral && <ExerciseRecorder key={item.id} finished={revealed} onRecorded={setRecorded}/>}
    {!revealed && !graded && !item.story && !readingReply && <div className="space-y-3">
      {(item.ink || sentence) && !failed && <p className="text-sm text-text-secondary">
        也可以写在纸上。{draftKey ? '未提交的作答只暂存在这台设备上。' : '离开本题后，笔迹和草稿会清除。'}
      </p>}
      <Button size="3" color="orange" disabled={drawing || saving || draft.paper?.some(m => !m.char && !m.choices)}
        onClick={() => setSelfChecked(true)}>
        {item.topic === 'recite' && !item.ink ? '背好了，对照原文' : sentence && item.oral ? '对照参考答案' : item.ink || sentence ? '写好了，对一对' : '说好了，对一对'}
      </Button>
    </div>}
    {revealed && <div ref={feedback} className="space-y-4" aria-live="polite">
      <StickerCard tone={graded && !correct ? 'warning' : 'mint'} elevation="flat" className="space-y-2">
        {item.story ? <StoryAnswer story={item.story} /> : <>
          <h4 className="font-black">{graded ? correct ? '答对了！' : '再看一遍，记住这道题。'
            : item.dailySyllables ? '只核对手写格' : item.topic === 'recite' ? '对照原文' : '参考答案'}</h4>
          {(!graded || !correct) && <p className={item.ink ? 'text-4xl font-black tracking-widest' : 'text-lg leading-8 whitespace-pre-line'}>
            {item.dailySyllables ? [...item.title].map((c, i) =>
              <span key={i} className={item.outside?.includes(c) ? 'font-normal text-text-secondary' : 'text-teal-800 underline underline-offset-8'}>{c}</span>
            ) : item.answer}
          </p>}
          {item.topic === 'writing' && <p className="leading-7">{item.study}</p>}
          <p className="leading-7 text-text-secondary">{item.tip}</p>
          {!graded && <p className="font-bold leading-7">{checkpoint(item)}</p>}
        </>}
      </StickerCard>
      <div className="flex flex-wrap items-center gap-3">
        {(item.story || readingReply) && <Button color="gray" variant="soft" disabled={saving} onClick={() => setSelfChecked(false)}>再改一改</Button>}
        {graded
          ? <Button size="3" color={correct ? 'teal' : 'orange'} disabled={saving} onClick={markAnswer}>
              {correct ? next : '留着再练 · ' + next}
            </Button>
          : <>
            <Button size="3" color="teal" disabled={saving} onClick={() => onMark('self', false, attempted)}>我会了</Button>
            <Button size="3" color="orange" variant="soft" disabled={saving} onClick={() => onMark('weak')}>再练练</Button>
          </>}
        <Knowledge item={item}/>
      </div>
    </div>}
  </div>
}
