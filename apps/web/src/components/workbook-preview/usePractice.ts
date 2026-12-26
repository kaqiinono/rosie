import { useEffect, useRef, useState } from 'react'
import { matchesInkStrokeCount } from '@rosie/chinese'
import { advanceHanzi, canAdvanceHanzi, cells, forCheck, fresh, type Cell, type Entry, type Practice } from './practice'
import { recognizeField } from './recognition'
import { Paddle, type OcrStatus } from './paddle'
import type { Sheet } from './sheets'
import { needsReview, reviewQuestion } from './cloudReview'

type Change = (practice: Practice) => Practice
export type InkFeedback = { strokes: Entry['strokes']; text: string; correct: boolean }

export function usePractice(page: number, owner: string, sheets: Sheet[], initial?: Practice, autoSkip = true, single = false) {
  const [book,setBook] = useState(() => sheets.map((_,i) => i === page && initial ? initial : fresh()))
  // Reading answers and scans of entire regions require separate permission for this page.
  const [permittedSheet, setPermittedSheet] = useState<Sheet>()
  const allowPageReview = permittedSheet === sheets[page]
  const [ocr,setOcr] = useState<OcrStatus>('idle')
  const [paddle] = useState(() => new Paddle(setOcr))
  const jobs = useRef(new Map<string,AbortController>())
  const localJobs = useRef(new Map<string,AbortController>())
  const [inkFeedback,setInkFeedback] = useState<InkFeedback>()
  const interaction = useRef(0)
  function cancelAdvance() { interaction.current++ }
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
  function save(cell: Cell, next?: Entry, addedStroke = false) {
    if (cell.given) return
    setInkFeedback(undefined)
    const turn = ++interaction.current
    const question = sheets[page].questions[cell.question]
    // 混合词只识别本格，避免把不连续的必写字拼成一个假词。
    const field = cell.field.kind === 'hanzi' && !question.daily?.given.some(Boolean)
      ? cells(question,cell.question).filter(c => c.field === cell.field)
      : [cell]
    const key = page + ':' + field[0].key
    const questionKey = page + ':' + cell.question
    jobs.current.get(questionKey)?.abort()
    jobs.current.delete(questionKey)
    localJobs.current.get(key)?.abort()
    localJobs.current.delete(key)
    const entries = field.map(c => {
      const a = c.key === cell.key ? next : book[page].answers[c.key]
      if (!next && !a?.reading) return a
      return !sheets[page].questions[cell.question].region && a?.strokes.length && !a.confirmed ? { ...a, reading: true } : a
    })
    const changes = Object.fromEntries(field.map((c,i) => [c.key,entries[i]]))
    update(prev => {
      const checked = { ...prev.checked, [cell.question]: !!question.stroke && !!next?.text }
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
      const edits = Object.fromEntries(field.map((c,i) => [c.key,result[i]]))
      let advance = false
      if (addedStroke && canAdvanceHanzi(question) && turn === interaction.current) {
        const answers = { ...book[page].answers, ...edits }
        const list = cells(question,cell.question)
        const counts = await Promise.all(list.map(c => {
          const a = answers[c.key]
          if (c.given || !a || a.confirmed) return true
          return !!a.local && a.local === a.text && matchesInkStrokeCount(a.local,a.strokes.length)
        }))
        const current = answers[cell.key]
        if (!job.signal.aborted && turn === interaction.current && current && counts[cell.offset]) {
          const state = { ...book[page], answers }
          advance = counts.every(Boolean) && advanceHanzi(sheets[page],state,cell,autoSkip) !== state
          setInkFeedback({strokes:current.strokes,text:current.text,correct:advance})
          if (advance) {
            await new Promise<void>(resolve => setTimeout(resolve,500))
            advance = turn === interaction.current
          }
        }
      }
      if (job.signal.aborted) return
      localJobs.current.delete(key)
      update(prev => {
        const state = { ...prev, answers: { ...prev.answers, ...edits } }
        const next = advance ? advanceHanzi(sheets[page],state,cell,autoSkip) : state
        return single && next.index !== state.index ? { ...state, checked: next.checked } : next
      })
    },cell.field.kind === 'hanzi' ? 750 : 420)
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
    if (jobs.current.size || Object.values(book[page].answers).some(a => a?.reading)) return
    const indexes = only === undefined ? sheet.questions.map((_,i) => i) : [only]
    const state = forCheck(sheet,book[page],indexes)
    const queue = indexes.filter(i => needsReview(sheet,i,state,allowPageReview)).map(i => {
      const key = page + ':' + i
      const job = new AbortController()
      jobs.current.set(key,job)
      return { i,key,job }
    })
    update(prev => ({
      ...prev,
      answers: state.answers,
      checked: { ...prev.checked, ...Object.fromEntries(indexes.map(i => [i,true])) },
      reviews: { ...prev.reviews, ...Object.fromEntries(queue.map(({i}) => [i,{ pending: true }])) },
    }))
    // Keep requests serial and stop a page batch if the provider is unavailable.
    let failure: string | undefined
    for (const { i,key,job } of queue) {
      if (job.signal.aborted) continue
      const { edits,review } = failure ? { edits: {}, review: { error: failure } } :
        await reviewQuestion(owner,sheet,i,state,allowPageReview,job.signal)
      if (job.signal.aborted) continue
      jobs.current.delete(key)
      if (review.error && review.error !== '内容不适合自动批改') failure = review.error
      update(prev => ({ ...prev, answers: { ...prev.answers, ...edits }, reviews: { ...prev.reviews, [i]: review } }))
    }
  }

  function markParent(index: number, manualId: string) {
    cancelAdvance()
    const prefix = page + ':' + index + '-'
    for (const [key, job] of localJobs.current) {
      if (!key.startsWith(prefix)) continue
      job.abort()
      localJobs.current.delete(key)
    }
    setInkFeedback(undefined)
    update(prev => {
      const answers = { ...prev.answers }
      for (const c of cells(sheets[page].questions[index], index)) {
        const entry = answers[c.key]
        if (entry?.reading) answers[c.key] = { ...entry, reading: false }
      }
      return { ...prev, answers, checked: { ...prev.checked, [index]: true },
        reviews: { ...prev.reviews, [index]: { manualId, result: '待复核', reason: '待家长批改' } } }
    })
  }

  const practice = book[page]
  return {
    markParent,
    practice, check, stop, ocr, cancelAdvance, inkFeedback,
    allowPageReview, setAllowPageReview: (allow: boolean) => setPermittedSheet(allow ? sheets[page] : undefined),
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
    select: (index: number, active = 0) => {
      cancelAdvance()
      update(prev => ({ ...prev,index,active }))
    },
    write: (cell: Cell, strokes: Entry['strokes']) => save(cell,strokes.length ? { strokes, text: '' } : undefined,
      strokes.length > (practice.answers[cell.key]?.strokes.length ?? 0)),
    type: (cell: Cell, text: string, strokeOptions?: string[]) => {
      const current = practice.answers[cell.key]
      // Deleting the transcription to retype it must not erase the underlying pen strokes.
      save(cell,text || current?.strokes.length ? {
        ...current, strokes: current?.strokes ?? [], text, confirmed: true, reading: false,
        ...(strokeOptions && { strokeOptions }),
      } : undefined)
    },
  }
}
