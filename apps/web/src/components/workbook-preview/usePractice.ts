import { useEffect, useRef, useState } from 'react'
import { cells, fresh, hasCurrentReview, type Cell, type Entry, type Practice } from './practice'
import { recognizeField } from './recognition'
import { Paddle, type OcrStatus } from './paddle'
import type { Sheet } from './sheets'
import { needsReview, reviewQuestion, type RecognitionMode } from './cloudReview'

type Change = (practice: Practice) => Practice

export function usePractice(page: number, owner: string, sheets: Sheet[], initial?: Practice) {
  const [book,setBook] = useState(() => sheets.map((_,i) => i === page && initial ? initial : fresh()))
  const [allowRegion,setAllowRegion] = useState(false)
  const [mode,setMode] = useState<RecognitionMode>(sheets[page].readingPage ? 'local' : 'smart')
  const [ocr,setOcr] = useState<OcrStatus>('idle')
  const [paddle] = useState(() => new Paddle(setOcr))
  const jobs = useRef(new Map<string,AbortController>())
  const localJobs = useRef(new Map<string,AbortController>())
  useEffect(() => {
    const pending = localJobs.current
    const requests = jobs.current
    return () => {
      pending.forEach(job => job.abort())
      pending.clear()
      paddle.close()
      requests.forEach(job => job.abort())
      requests.clear()
    }
  },[paddle])

  function update(change: Change) {
    setBook(prev => prev.map((item,i) => i === page ? change(item) : item))
  }
  function save(cell: Cell, next?: Entry) {
    if (cell.given) return
    // 混合词只识别本格，避免把不连续的必写字拼成一个假词。
    const field = cell.field.kind === 'hanzi' && !sheets[page].questions[cell.question].daily?.given.some(Boolean)
      ? cells(sheets[page].questions[cell.question],cell.question).filter(c => c.field === cell.field)
      : [cell]
    const key = page + ':' + field[0].key
    const questionKey = page + ':' + cell.question
    jobs.current.get(questionKey)?.abort()
    jobs.current.delete(questionKey)
    localJobs.current.get(key)?.abort()
    localJobs.current.delete(key)
    const entries = field.map(c => {
      const a = c.key === cell.key ? next : book[page].answers[c.key]
      return !sheets[page].questions[cell.question].region && a?.strokes.length && !a.confirmed ? { ...a, reading: true } : a
    })
    const changes = Object.fromEntries(field.map((c,i) => [c.key,entries[i]]))
    update(prev => {
      const checked = { ...prev.checked, [cell.question]: false }
      sheets[page].questions.forEach((q,i) => {
        if (q.distinctFrom === cell.question) checked[i] = false
      })
      return { ...prev, checked, reviews: { ...prev.reviews, [cell.question]: undefined },
        answers: { ...prev.answers, ...changes } }
    })
    if (!entries.some(a => a?.reading)) return
    const job = new AbortController()
    localJobs.current.set(key,job)
    const timer = setTimeout(async () => {
      const result = await recognizeField(paddle,cell.field.kind,entries,job.signal)
      if (job.signal.aborted) return
      localJobs.current.delete(key)
      update(prev => ({
        ...prev, answers: { ...prev.answers, ...Object.fromEntries(field.map((c,i) => [c.key,result[i]])) },
      }))
    },420)
    job.signal.addEventListener('abort',() => clearTimeout(timer),{ once: true })
  }

  function stop() {
    if (!jobs.current.size) return
    jobs.current.forEach(job => job.abort())
    jobs.current.clear()
    setBook(prev => prev.map(item => ({
      ...item, reviews: Object.fromEntries(Object.entries(item.reviews).filter(([,v]) => !v?.pending)),
    })))
  }

  async function check(only?: number) {
    const sheet = sheets[page]
    const state = book[page]
    if (jobs.current.size || Object.values(state.answers).some(a => a?.reading)) return
    const indexes = only === undefined ? sheet.questions.map((_,i) => i) : [only]
    const queue = indexes.filter(i => {
      const q = sheet.questions[i]
      if (q.reviewOnly || q.selfOnly) return false
      if (!q.region) return needsReview(sheet,i,state,mode)
      return allowRegion && mode !== 'local' && !!state.answers[i+'-0-0']?.strokes.length && !hasCurrentReview(state.reviews[i])
    }).map(i => {
      const key = page + ':' + i
      const job = new AbortController()
      jobs.current.set(key,job)
      return { i,key,job }
    })
    update(prev => ({
      ...prev,
      checked: { ...prev.checked, ...Object.fromEntries(indexes.map(i => [i,true])) },
      reviews: { ...prev.reviews, ...Object.fromEntries(queue.map(({i}) => [i,{ pending: true }])) },
    }))
    // Keep requests serial and stop a page batch if the provider is unavailable.
    let failure: string | undefined
    for (const { i,key,job } of queue) {
      if (job.signal.aborted) continue
      const { edits,review } = failure ? { edits: {}, review: { error: failure } } :
        await reviewQuestion(owner,sheet,i,state,mode,job.signal)
      if (job.signal.aborted) continue
      jobs.current.delete(key)
      if (review.error && review.error !== '内容不适合自动批改') failure = review.error
      update(prev => ({ ...prev, answers: { ...prev.answers, ...edits }, reviews: { ...prev.reviews, [i]: review } }))
    }
  }

  const practice = book[page]
  return {
    practice, mode, check, stop, ocr,
    allowRegion, setAllowRegion,
    finishGuide: () => update(prev => ({...prev,checked:{0:true},reviews:{0:{read:true}}})),
    retryQuestion: () => update(prev => {
      const answers = { ...prev.answers }
      const checked = { ...prev.checked, [prev.index]:false }
      const questions = sheets[page].questions
      for (const c of cells(questions[prev.index],prev.index)) if (!c.given) delete answers[c.key]
      questions.forEach((q,i) => { if (q.distinctFrom === prev.index) checked[i]=false })
      return { ...prev,active:0,answers,checked,reviews:{...prev.reviews,[prev.index]:undefined} }
    }),
    mark: (result: '正确' | '错误') => update(prev => sheets[page].questions[prev.index].reviewOnly ? prev : ({
      ...prev, checked: { ...prev.checked, [prev.index]: true },
      reviews: { ...prev.reviews, [prev.index]: { result, self:true, reason: '对照答案自评' } },
    })),
    skip: () => update(prev => {
      const q = sheets[page].questions[prev.index]
      if (!q.reviewOnly && !q.selfOnly) return prev
      return { ...prev, checked:{ ...prev.checked,[prev.index]:true },
        reviews:{ ...prev.reviews,[prev.index]:{ skipped:true } } }
    }),
    retryOcr: () => {
      void paddle.load()
      const handled = new Set<Cell['field']>()
      const question = sheets[page].questions[practice.index]
      for (const c of cells(question,practice.index)) {
        if (c.given) continue
        const a = practice.answers[c.key]
        if (a?.strokes.length && !a.confirmed && !handled.has(c.field)) {
          if (c.field.kind === 'hanzi' && !question.daily?.given.some(Boolean)) handled.add(c.field)
          save(c,a)
        }
      }
    },
    busy: Object.values(practice.reviews).some(r => r?.pending),
    reading: Object.values(practice.answers).some(a => a?.reading),
    changeMode: (next: RecognitionMode) => { stop(); setMode(next) },
    select: (index: number, active = 0) => update(prev => ({ ...prev,index,active })),
    write: (cell: Cell, strokes: Entry['strokes']) => save(cell,strokes.length ? { strokes, text: '' } : undefined),
    type: (cell: Cell, text: string) => {
      const current = practice.answers[cell.key]
      // Deleting the transcription to retype it must not erase the underlying pen strokes.
      save(cell,text || current?.strokes.length ? {
        ...current, strokes: current?.strokes ?? [], text, confirmed: true, reading: false,
      } : undefined)
    },
  }
}
