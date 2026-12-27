'use client'

import { GRADE_LABEL } from '@rosie/math-kit/utils/lesson-grade'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAuth } from '@rosie/core'
import { PracticeScore, StickerCard } from '@rosie/ui'
import { Badge, Button, TextArea, TextField } from '@rosie/ui/themes'
import { QUIZ_PRINT_STYLE } from '@rosie/math-kit/components/shared/quiz-print-style'
import NumberPadField from '@rosie/math-kit/components/shared/NumberPadField'
import { ExtraPracticeRequestError, requestExtraPractice } from '@/lib/math-extra-practice/client'
import { EXTRA_ANSWER_MAX_LENGTH, extraAnswerSlotCount, type ExtraAnswers, type ExtraPaper, type ExtraQuestionView } from '@/lib/math-extra-practice/model'
import WorksheetFigure from '../../../worksheets/WorksheetFigure'
import ExtraVerticalPuzzle from './ExtraVerticalPuzzle'

function questionBlocks(questions: ExtraQuestionView[]) {
  let number = 0
  let first = 0
  return questions.map((question, index) => {
    const startsStem = Boolean(question.sharedStem && question.sharedStem !== questions[index - 1]?.sharedStem)
    if (!question.sharedStem || startsStem) {
      number++
      first = index
    }
    return { question, startsStem, label: question.sharedStem ? `${number}-${index - first + 1}` : String(number) }
  })
}

function PrintablePractice({ paper, showAnswers }: { paper: ExtraPaper; showAnswers: boolean }) {
  return <article className="print-sheet hidden print:block">
    <h1 className="text-xl font-bold">{paper.title} · {showAnswers ? '参考答案' : '练习卷'}</h1>
    {!showAnswers && <p className="mt-3">姓名 __________</p>}
    {paper.sections.map((section, index) => <section key={`${section.grade ?? 2}-${section.seq}`} className={index ? 'print:break-before-page' : 'mt-4'}>
      <h2 className="mb-2 text-lg font-bold">{GRADE_LABEL[section.grade ?? 2]}第 {section.seq} 讲 · {section.title}</h2>
      {!showAnswers && section.instruction && <p className="mb-2 text-sm">{section.instruction}</p>}
      <ol className="list-none">
        {questionBlocks(section.questions).map(({ question, startsStem, label }) => <li key={question.id} className="problem-item">
          {!showAnswers && startsStem && <p className="mb-1 whitespace-pre-line font-bold">已知：{question.sharedStem}</p>}
          <p className="problem-text whitespace-pre-line"><strong>{label}. </strong>{showAnswers ? question.answer : question.text}</p>
          {showAnswers ? question.answerFigure && <WorksheetFigure figure={question.answerFigure} />
            : question.figure && <WorksheetFigure figure={question.figure} />}
          {!showAnswers && <div className="solution-space" aria-hidden="true" />}
        </li>)}
      </ol>
    </section>)}
  </article>
}

export default function ExtraPracticePaper({ id }: { id: string }) {
  const { user } = useAuth()
  if (!user) return null
  return <AccountPaper key={`${user.id}/${id}`} userId={user.id} id={id} />
}

function AccountPaper({ userId, id }: { userId: string; id: string }) {
  const [paper, setPaper] = useState<ExtraPaper | null>(null)
  const [draft, setDraft] = useState<ExtraAnswers>({})
  const [pending, setPending] = useState<'save' | 'submit' | null>(null)
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState('')
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [printAnswers, setPrintAnswers] = useState(false)
  const lock = useRef(false)
  const query = `?id=${encodeURIComponent(id)}`
  const slotsByQuestion = useMemo(() => new Map(paper?.sections.flatMap(section =>
    section.questions.map(q => [q.id, extraAnswerSlotCount(q)] as const))), [paper])

  useEffect(() => {
    const controller = new AbortController()
    void requestExtraPractice<ExtraPaper>(userId, query, { signal: controller.signal }).then(value => {
      if (controller.signal.aborted) return
      setPaper(value)
      setDraft(value.answers)
      setError('')
      setConflict(false)
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : '试卷读取失败，请重试。')
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [query, reload, userId])

  useEffect(() => {
    const resetPrint = () => setPrintAnswers(false)
    window.addEventListener('afterprint', resetPrint)
    return () => window.removeEventListener('afterprint', resetPrint)
  }, [])

  function reloadPaper() {
    setLoading(true)
    setNotice('')
    setConfirmSubmit(false)
    setReload(current => current + 1)
  }

  function updateAnswers(questionId: string, values: string[]) {
    setDraft(current => ({ ...current, [questionId]: values }))
    setNotice('')
    setConfirmSubmit(false)
  }

  function updateAnswer(question: ExtraQuestionView, index: number, value: string) {
    const fields = Array.from({ length: question.fields.length || 1 }, (_, i) =>
      i === index ? value : draft[question.id]?.[i] ?? '')
    updateAnswers(question.id, fields)
  }

  async function persist(action: 'save' | 'submit') {
    if (!paper || paper.submittedAt || lock.current || loading || conflict) return
    lock.current = true
    setPending(action)
    setError('')
    setNotice('')
    try {
      const value = await requestExtraPractice<ExtraPaper>(userId, '', {
        method: 'PATCH', body: JSON.stringify({ id: paper.id, revision: paper.revision, action, answers: draft }),
      })
      setPaper(value)
      setDraft(value.answers)
      setConfirmSubmit(false)
      if (action === 'submit') window.scrollTo({ top: 0 })
      else setNotice('已暂存，下次可继续作答。')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '答题记录保存失败，请重试。')
      if (failure instanceof ExtraPracticeRequestError && failure.code === 'paper_changed') setConflict(true)
    } finally {
      lock.current = false
      setPending(null)
    }
  }

  async function print(showAnswers: boolean) {
    setError('')
    flushSync(() => setPrintAnswers(showAnswers))
    try {
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>('.print-sheet img'), image => image.decode()))
      window.print()
    } catch {
      setPrintAnswers(false)
      setError('题图尚未加载完整，请再次打印。')
    }
  }

  if (!paper) return <main className="mx-auto max-w-3xl space-y-3 px-4 py-6">
    <Button asChild variant="ghost"><Link href="/math/ny/quiz/extra">返回课外题</Link></Button>
    {loading ? <p role="status">正在读取试卷…</p> : <div role="alert" className="flex items-center gap-3">{error}<Button onClick={reloadPaper} variant="soft">重试</Button></div>}
  </main>

  const gradedSlots = [...slotsByQuestion].filter(([, count]) => count > 0)
  const autoGradeCount = gradedSlots.length
  const unanswered = gradedSlots.filter(([questionId, count]) => {
    const answers = draft[questionId]
    if (!answers) return true
    for (let i = 0; i < count; i++) if (!answers[i]?.trim()) return true
    return false
  }).length
  return <main className="print-root mx-auto max-w-3xl px-4 py-6 text-text-primary print:max-w-none print:p-0">
    <style>{QUIZ_PRINT_STYLE}</style>
    <div className="no-print space-y-5">
      <div className="flex flex-wrap justify-between gap-2">
        <Button asChild variant="ghost"><Link href="/math/ny/quiz/extra">返回课外题</Link></Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => void print(false)}>打印题目</Button>
          {paper.submittedAt && <Button variant="soft" onClick={() => void print(true)}>打印答案</Button>}
        </div>
      </div>
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">{paper.title}</h1>
        <p className="text-sm text-text-secondary">共 {paper.questionCount} 题 · 自动判分 {autoGradeCount} 题 · 自评 {paper.questionCount - autoGradeCount} 题</p>
        {paper.result && (paper.result.graded
          ? <PracticeScore correct={paper.result.correct} graded={paper.result.graded} />
          : <p role="status" className="font-bold">本卷全部使用参考答案自评</p>)}
        {paper.sections.length > 1 && <nav aria-label="试卷讲次" className="flex flex-wrap gap-2">
          {paper.sections.map(section => <Button asChild key={`${section.grade ?? 2}-${section.seq}`} size="1" variant="soft"><a href={`#extra-lesson-${section.grade ?? 2}-${section.seq}`}>{GRADE_LABEL[section.grade ?? 2]}第 {section.seq} 讲</a></Button>)}
        </nav>}
      </header>
      {paper.sections.map(section => <section key={`${section.grade ?? 2}-${section.seq}`} id={`extra-lesson-${section.grade ?? 2}-${section.seq}`} className="scroll-mt-20 space-y-3">
        <h2 className="text-lg font-bold">{GRADE_LABEL[section.grade ?? 2]}第 {section.seq} 讲 · {section.title}</h2>
        {section.instruction && <p className="text-sm text-text-secondary">{section.instruction}</p>}
        <ol className="space-y-3">
          {questionBlocks(section.questions).map(({ question, startsStem, label }) => {
            const answers = draft[question.id] ?? []
            const result = paper.result?.checks[question.id]
            const slotCount = slotsByQuestion.get(question.id) ?? 0
            const gridAnswer = !!question.verticalPuzzle && !question.verticalPuzzle.readonly
            return <li key={question.id}>
              {startsStem && <p className="mb-2 whitespace-pre-line font-bold">已知：{question.sharedStem}</p>}
              <StickerCard size="md">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{label}.</span><span className="text-sm text-text-secondary">{question.variant ?? question.type}</span>
                  {!slotCount && <Badge variant="soft">自评题</Badge>}
                  {result !== undefined && <Badge color={result ? 'green' : 'red'} variant="soft">{result ? '正确' : answers.some(answer => answer.trim()) ? '有误' : '未作答'}</Badge>}
                </div>
                <p className="mt-2 whitespace-pre-line leading-relaxed">{question.text}</p>
                {question.verticalPuzzle ? <ExtraVerticalPuzzle spec={question.verticalPuzzle}
                  saved={paper.answers[question.id]} slotCount={slotCount} submitted={!!paper.submittedAt}
                  disabled={!!pending || loading || conflict} onChange={values => updateAnswers(question.id, values)} />
                  : question.figure && <WorksheetFigure figure={question.figure} />}
                {paper.submittedAt ? <div className="mt-3 space-y-1 text-sm">
                  {!gridAnswer && answers.some(answer => answer.trim()) && <p className="whitespace-pre-line">我的作答：{question.fields.length > 1
                    ? question.fields.map((field, index) => `${field.label} ${answers[index] || '未填写'}`).join('，') : answers[0]}</p>}
                  <p className="whitespace-pre-line font-semibold">参考答案：{question.answer}</p>
                  {question.answerFigure && <WorksheetFigure figure={question.answerFigure} />}
                </div> : gridAnswer ? null : question.fields.length ? <div className="mt-3 flex flex-wrap gap-3">
                  {question.fields.map((field, index) => <label key={index} className="min-w-32 flex-1 space-y-1 text-sm">
                    <span>{field.label}</span>
                    {field.kind === 'choice' ? (
                      <TextField.Root className="w-full" size="3" maxLength={EXTRA_ANSWER_MAX_LENGTH}
                        disabled={!!pending || loading || conflict} value={answers[index] ?? ''} aria-label={`第 ${section.seq} 讲 ${label} 题 ${field.label}`}
                        onChange={event => updateAnswer(question, index, event.target.value)} />
                    ) : (
                      <NumberPadField className="min-h-11 w-full" size="3" maxLength={EXTRA_ANSWER_MAX_LENGTH}
                        mode={field.kind === 'sequence' ? 'list' : field.kind}
                        placeholder="点这里填写" disabled={!!pending || loading || conflict}
                        value={answers[index] ?? ''} aria-label={`第 ${section.seq} 讲 ${label} 题 ${field.label}`}
                        onValueChange={value => updateAnswer(question, index, value)} />
                    )}
                  </label>)}
                </div> : <label className="mt-3 block space-y-1 text-sm">
                  <span>可在纸上作答，或记录思路</span>
                  <TextArea rows={2} maxLength={EXTRA_ANSWER_MAX_LENGTH} disabled={!!pending || loading || conflict} value={answers[0] ?? ''}
                    aria-label={`第 ${section.seq} 讲 ${label} 题作答`} onChange={event => updateAnswer(question, 0, event.target.value)} />
                </label>}
              </StickerCard>
            </li>
          })}
        </ol>
      </section>)}
      {(!paper.submittedAt || error) && <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t-2 border-kid-line bg-kid-paper py-3">
        {error && <p role="alert" className="w-full text-sm text-red-800">{error}</p>}
        {conflict ? <Button onClick={reloadPaper} disabled={loading}>{loading ? '正在读取…' : '重新读取试卷'}</Button> : !paper.submittedAt && <>
          <span role="status" className="text-sm">{notice || (unanswered ? `还有 ${unanswered} 道判分题未填完` : '可以交卷')}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            {confirmSubmit && <Button variant="ghost" onClick={() => setConfirmSubmit(false)} disabled={!!pending}>继续作答</Button>}
            <Button variant="soft" disabled={!!pending || loading} onClick={() => void persist('save')}>{pending === 'save' ? '暂存中…' : '暂存答案'}</Button>
            <Button disabled={!!pending || loading} onClick={() => {
              if (unanswered && !confirmSubmit) setConfirmSubmit(true)
              else void persist('submit')
            }}>{pending === 'submit' ? '交卷中…' : confirmSubmit ? '确认交卷' : '交卷'}</Button>
          </div>
        </>}
      </div>}
    </div>
    <PrintablePractice paper={paper} showAnswers={printAnswers} />
  </main>
}
