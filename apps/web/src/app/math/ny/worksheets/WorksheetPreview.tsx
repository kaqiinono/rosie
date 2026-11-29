'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useAuth } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { readTopicWorksheet, saveTopicWorksheet, worksheetAnchor, type TopicWorksheetSnapshot } from '@rosie/math/utils/topic-worksheets'
import WorksheetFigure from './WorksheetFigure'

type Props = {
  code: string; topic: string; seq: number; options?: string; savedOnly: boolean; draft?: TopicWorksheetSnapshot | null
}

export default function WorksheetPreview(props: Props) {
  const { user } = useAuth()
  if (!user) return null
  return <AccountWorksheet key={[user.id, props.topic, props.code, props.savedOnly, props.options].join('/')} userId={user.id} {...props} />
}

function AccountWorksheet({ userId, topic, seq, code, savedOnly, options = '', draft }: Props & { userId: string }) {
  const [paper, setPaper] = useState<TopicWorksheetSnapshot | null>(null)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [answers, setAnswers] = useState(false)
  const [printing, setPrinting] = useState(false)
  const base = '/math/ny/worksheets/' + topic
  const listHref = '/math/ny/quiz#' + worksheetAnchor(topic, code)
  const config = paper?.questions[0]?.settings ?? options
  const suffix = config ? '?' + config : ''

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const existing = await readTopicWorksheet(userId, topic, code)
        if (!active) return
        let snapshot = existing
        if (!snapshot && !savedOnly) {
          if (draft) snapshot = draft
          else {
            const { generateWorksheet } = await import('@rosie/math-content/utils/g2/worksheets/generate')
            snapshot = await generateWorksheet(seq, code, options)
          }
        }
        if (active) {
          setPaper(snapshot)
          setSaved(Boolean(existing))
        }
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : '试卷读取失败。')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [userId, topic, seq, code, savedOnly, draft, options, attempt])

  useEffect(() => {
    const showQuestions = () => setAnswers(false)
    window.addEventListener('afterprint', showQuestions)
    return () => window.removeEventListener('afterprint', showQuestions)
  }, [])

  async function printSheet(withAnswers: boolean) {
    if (printing) return
    setPrinting(true)
    setError('')
    flushSync(() => setAnswers(withAnswers))
    try {
      const images = document.querySelectorAll<HTMLImageElement>('.print-sheet img')
      await Promise.all(Array.from(images, image => image.decode()))
      window.print()
    } catch {
      setAnswers(false)
      setError('题图尚未加载完整，请再次打印。')
    } finally {
      setPrinting(false)
    }
  }

  async function save() {
    if (!paper || saving || saved) return
    setSaving(true)
    setError('')
    try {
      setPaper(await saveTopicWorksheet(userId, topic, code, paper))
      setSaved(true)
    } catch {
      setError('保存失败，请再次点击「保存到试卷列表」。')
    } finally {
      setSaving(false)
    }
  }

  if (!paper) return <main className="mx-auto max-w-xl space-y-4 px-4 py-8">
    <p role="status">{loading ? '正在准备试卷…' : error || '当前账号没有保存这张试卷。'}</p>
    {error && <Button size="2" variant="soft" onClick={() => setAttempt(n => n + 1)}>重试</Button>}
    {topic !== 'chicken-rabbit' && <Button asChild size="2" variant="soft"><Link href={base}>选择题型</Link></Button>}
    <Button asChild size="2" variant="ghost"><Link href="/math/ny/quiz#topic-worksheets">返回试卷列表</Link></Button>
  </main>

  return <main className="print-root min-h-screen bg-kid-paper text-text-primary">
    <nav aria-label="练习卷操作" className="no-print sticky top-0 z-10 border-b-2 border-kid-line bg-kid-paper">
      <div className="mx-auto flex max-w-[800px] flex-wrap items-center gap-2 px-4 py-3">
        <Button asChild size="2" variant="ghost" color="gray"><Link href={'/math/ny/2/' + seq + '/alltest'}>返回题库</Link></Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {topic !== 'chicken-rabbit' && <Button asChild size="2" variant="soft"><Link href={base + suffix}>选择题型与题量</Link></Button>}
          <Button asChild size="2" variant="soft"><a href={base + '/print' + suffix}>换一套</a></Button>
          {saved ? <Button asChild size="2" variant="soft"><Link href={listHref}>去试卷列表查看</Link></Button>
            : <Button size="2" variant="soft" disabled={saving} onClick={() => void save()}>{saving ? '正在保存…' : '保存到试卷列表'}</Button>}
          <Button size="2" variant="soft" disabled={printing} onClick={() => void printSheet(true)}>打印答案</Button>
          <Button size="2" disabled={printing} onClick={() => void printSheet(false)}>打印题目</Button>
        </div>
        {error && <p role="alert" className="w-full text-sm text-red-800">{error}</p>}
      </div>
    </nav>
    <div className="mx-auto max-w-[800px] px-3 py-4 sm:px-5 sm:py-6 print:max-w-none print:p-0">
      <article className="print-sheet bg-white px-5 py-6 sm:p-10">
        <header className="mb-5 border-b-2 border-current pb-4">
          <h1 className="text-xl font-bold sm:text-2xl">{paper.title} · {answers ? '参考答案' : '练习卷'}</h1>
          <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span>二年级 · 第 {seq} 讲</span><span>{paper.questions.length} 题</span><span>卷号 {code.toUpperCase()}</span>
            {!answers && <span>姓名 __________</span>}
          </div>
        </header>
        <ol className={answers ? 'grid list-none gap-3 sm:grid-cols-2 print:grid-cols-2' : 'list-none'}>
          {paper.questions.map((q, i) => <li key={i} className={answers ? 'break-inside-avoid' : 'problem-item'}>
            {answers ? <>
              <p className="whitespace-pre-line font-bold">{i + 1}. {q.answer}</p>
              {q.answerFigure && <WorksheetFigure figure={q.answerFigure} />}
              <p className="text-sm text-text-secondary">{[q.type, q.variant, q.source, q.originalId].filter(Boolean).join(' · ')}</p>
            </> : <>
              <p className="problem-text whitespace-pre-line"><strong>{i + 1}. </strong>{q.text}</p>
              {q.figure && <WorksheetFigure figure={q.figure} />}
              <div className="solution-space" aria-hidden="true" />
            </>}
          </li>)}
        </ol>
      </article>
    </div>
  </main>
}
