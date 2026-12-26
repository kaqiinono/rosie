'use client'

import { useEffect, useState } from 'react'
import { Button } from '@rosie/ui/themes'
import ChoiceBoard from '../special/ChoiceBoard'
import PracticeBoard from '../special/PracticeBoard'
import { openFavorite, submitFavorite } from '../special/client'
import { finishGrading } from '../special/useSpecialRequests'
import type { GradedCell, SpecialAttempt, SpecialCell } from '../special/types'

export function SpecialDrill({ owner, source, finish, onBusy }: {
  owner: string; source: string; finish: (message:string) => void; onBusy:(value:boolean)=>void
}) {
  const [pass] = useState(() => crypto.randomUUID())
  const [questions,setQuestions] = useState<SpecialAttempt['question'][]>([])
  const [index,setIndex] = useState(0)
  const [graded,setGraded] = useState<GradedCell[]>()
  const [busy,setBusy] = useState(false)
  const [pending,setPending] = useState(false)
  const [error,setError] = useState('')
  const [reload,setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void openFavorite(owner,source,controller.signal).then(result => {
      if (!controller.signal.aborted) setQuestions(result.questions)
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [owner,source,reload])

  const question = questions[index]
  if (!question) return <p role="status">{error || '正在读取原题…'}
    {error && <Button variant="soft" onClick={() => { setError(''); setReload(n => n+1) }}>重试</Button>}
  </p>

  async function save(input: SpecialCell[]) {
    setBusy(true)
    onBusy(true)
    setError('')
    try {
      const { attempt } = await submitFavorite(owner,source,pass,question.key,input)
      const result = await finishGrading(owner,attempt,input).catch(() => undefined)
      const cells = result ?? attempt.cells!
      setGraded(cells)
      const awaitingParent = pending || cells.some(c => c.outcome === 'pending')
      setPending(awaitingParent)
      if (index+1 === questions.length) finish(awaitingParent
        ? '有字待家长批改' : '已保存加练结果')
    } catch (e) {
      setError(e instanceof Error ? e.message : '请重新提交')
      throw e
    } finally { setBusy(false); onBusy(false) }
  }
  const footer = graded && index+1 < questions.length && <Button color="orange" onClick={() => {
    setGraded(undefined); setIndex(n => n+1)
  }}>继续默写</Button>
  return <div className="space-y-3">
    {questions.length>1 && <p className="text-sm text-text-secondary">
      先练收藏的这一行，完成整组后结算奖励 · {index+1} / {questions.length}
    </p>}
    {busy && <p role="status">正在保存和批改…</p>}
    {error && <p role="alert">{error}</p>}
    {question.choice ? <ChoiceBoard char={question.answer} choice={question.choice}
      saved={graded?.[0]?.selection} disabled={busy} onCompare={() => {}} footer={footer}
      onSubmit={selection => void save([{selection, strokes:[], recognized:null}]).catch(() => undefined)} />
      : <PracticeBoard key={question.key} question={question} disabled={busy}
          graded={graded ? {cells:graded} : undefined} reviewFooter={footer}
          onSubmit={async prepare => save(await prepare())} />}
  </div>
}
