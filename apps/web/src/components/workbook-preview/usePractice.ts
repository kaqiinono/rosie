import { useEffect, useRef, useState } from 'react'
import { matchesInkStrokeCount } from '@rosie/chinese'
import { advanceHanzi, assess, autoCheck, canAutoCheck, canAdvanceHanzi, cells, clearScratch, forCheck, fresh, nextAutoQuestion, nextReadingBlank, setScratch,
  type Cell, type Entry, type Practice, type SentencePaper } from './practice'
import { recognizeField } from './recognition'
import { Paddle, type OcrStatus } from './paddle'
import type { Sheet } from './sheets'
import { needsReview, reviewQuestion } from './cloudReview'

type Change = (practice: Practice) => Practice

export function usePractice(page: number, owner: string, sheets: Sheet[], initial?: Practice, autoSkip = true, manualNext = false) {
  const [book,setBook] = useState(() => sheets.map((_,i) => i === page && initial ? initial : fresh()))
  // Reading answers and scans of entire regions require separate permission for this page.
  const [permittedSheet, setPermittedSheet] = useState<Sheet>()
  const allowPageReview = permittedSheet === sheets[page]
  const [ocr,setOcr] = useState<OcrStatus>('idle')
  const [paddle] = useState(() => new Paddle(setOcr))
  const jobs = useRef(new Map<string,AbortController>())
  const localJobs = useRef(new Map<string,AbortController>())
  const interaction = useRef(0)
  const autoRequest = useRef<{ page: number; index: number } | undefined>(undefined)
  const readingTimer = useRef<number | undefined>(undefined)
  function cancelAdvance() {
    interaction.current++
    autoRequest.current = undefined
    window.clearTimeout(readingTimer.current)
  }
  useEffect(() => {
    const pending = localJobs.current
    const requests = jobs.current
    return () => {
      window.clearTimeout(readingTimer.current)
      pending.forEach(job => job.abort())
      pending.clear()
      paddle.close()
      requests.forEach(job => job.abort())
      requests.clear()
    }
  },[paddle])

  const practice = book[page]
  const sheet = sheets[page]
  useEffect(() => {
    const request = autoRequest.current
    const { index, checked, answers } = practice
    if (manualNext || request?.page !== page || request.index !== index || !checked[index] ||
        assess(sheet,index,answers) !== '答对了') return
    const next = nextAutoQuestion(sheet,practice,autoSkip)
    if (next < 0) return
    const timer = window.setTimeout(() => {
      if (autoRequest.current !== request) return
      autoRequest.current = undefined
      setBook(prev => prev.map((item,i) => i === page && item === practice ? { ...item, index: next, active: 0 } : item))
      window.scrollTo({ top: 0 })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [practice, page, sheet, autoSkip, manualNext])

  function update(change: Change) {
    setBook(prev => prev.map((item,i) => i === page ? change(item) : item))
  }
  function save(cell: Cell, next?: Entry, addedStroke = false) {
    if (cell.given) return
    cancelAdvance()
    const turn = interaction.current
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
    const automatic = canAutoCheck(question) && (addedStroke || !!next?.confirmed)
    if (automatic && !manualNext) autoRequest.current = { page, index: cell.question }
    update(prev => {
      const checked = { ...prev.checked, [cell.question]: !!question.stroke && !!next?.text }
      sheets[page].questions.forEach((q,i) => {
        if (q.distinctFrom === cell.question) checked[i] = false
      })
      const state = { ...prev, checked, reviews: { ...prev.reviews, [cell.question]: undefined },
        answers: { ...prev.answers, ...changes } }
      return automatic ? autoCheck(sheet,state,cell.question) : state
    })
    if (!entries.some(a => a?.reading)) return
    const job = new AbortController()
    localJobs.current.set(key,job)
    const timer = setTimeout(async () => {
      const result = await recognizeField(paddle,cell.field.kind,entries,job.signal)
      if (job.signal.aborted) return
      const edits = Object.fromEntries(field.map((c,i) => [c.key,result[i]]))
      if (automatic && !sheet.readingPage && cell.field.kind === 'hanzi') {
        await Promise.all(field.map(async c => {
          const a = edits[c.key]
          if (a?.text && !a.confirmed && !await matchesInkStrokeCount(a.text,a.strokes.length)) {
            edits[c.key] = { ...a, text: '' }
          }
        }))
      }
      if (job.signal.aborted) return
      localJobs.current.delete(key)
      update(prev => {
        const state = { ...prev, answers: { ...prev.answers, ...edits } }
        return automatic ? autoCheck(sheet,state,cell.question) : state
      })
      // 未完成时只跳格。整题判分后的跳题由同一个定时器处理。
      const recognized = edits[cell.key]
      if ((sheet.readingPage || automatic) && addedStroke && turn === interaction.current &&
          (cell.field.kind === 'hanzi' || cell.field.kind === 'digit') &&
          recognized?.local && recognized.text === recognized.local) {
        readingTimer.current = window.setTimeout(() => {
          if (turn !== interaction.current) return
          update(prev => {
            if (prev.index !== cell.question || prev.checked[prev.index] || prev.answers[cell.key] !== recognized) return prev
            const list = cells(question, prev.index)
            if (!list[prev.active]?.given && list[prev.active]?.key !== cell.key) return prev
            if (!sheet.readingPage && canAdvanceHanzi(question)) {
              const moved = advanceHanzi(sheet,prev,cell,autoSkip)
              return moved.index === prev.index && moved.checked === prev.checked ? moved : prev
            }
            const active = nextReadingBlank(list, prev.answers, list.findIndex(c => c.key === cell.key))
            return active < 0 ? prev : { ...prev, active }
          })
        }, 500)
      }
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
    cancelAdvance()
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

  return {
    markParent,
    writeScratch: (objects: NonNullable<Practice['scratch']>[number]) =>
      update(prev=>setScratch(prev,practice.index,objects)),
    practice, check, stop, ocr, cancelAdvance,
    allowPageReview, setAllowPageReview: (allow: boolean) => setPermittedSheet(allow ? sheets[page] : undefined),
    finishGuide: () => update(prev => ({...prev,checked:{0:true},reviews:{0:{read:true}}})),
    retryQuestion: () => update(prev => {
      const answers = { ...prev.answers }
      const checked = { ...prev.checked, [prev.index]:false }
      const questions = sheets[page].questions
      for (const c of cells(questions[prev.index],prev.index)) if (!c.given) delete answers[c.key]
      questions.forEach((q,i) => { if (q.distinctFrom === prev.index) checked[i]=false })
      return { ...clearScratch(prev,[prev.index]),active:0,answers,checked,reviews:{...prev.reviews,[prev.index]:undefined} }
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
    write: (cell: Cell, strokes: Entry['strokes']) => {
      const entry = practice.answers[cell.key]
      if (sheet.questions[cell.question].sentenceBoard && entry?.paper?.length) {
        save(cell, { ...entry, strokes })
        return
      }
      save(cell,strokes.length ? { strokes, text: '' } : undefined, strokes.length > (entry?.strokes.length ?? 0))
    },
    writeSentence: (cell: Cell, paper: SentencePaper) => {
      // 旧版整行原稿仍用于家长对照。逐字笔迹不再走整行识别。
      const strokes = practice.answers[cell.key]?.strokes ?? []
      save(cell, paper.length || strokes.length ? {
        strokes, paper, text: paper.map(mark => mark.char || '□').join(''), confirmed: true,
      } : undefined)
    },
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
