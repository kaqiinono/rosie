'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { supabase, useAuth } from '@rosie/core'
import { useWritingOptions, WritingOptionsProvider } from '@rosie/chinese/writing-options'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { bookByPage, isTenPage, mathQuestions, pageByKey, shelfHref, type Page } from '@rosie/workbook'
import { Session } from '../workbook-preview/WorkbookPreview'
import { cells, fresh, nextStrokeQuestion, type Practice } from '../workbook-preview/practice'
import { buildSheet, readerImage } from './material'
import { waitForWorkbookSave, type Target } from './SaveIndicator'

const MathReader = dynamic(()=>import('./MathReader'))
const TenReader = dynamic(()=>import('./TenReader'))
const AccumulationReader = dynamic(()=>import('./accumulation/Reader'))

export default function Reader({pageKey,focus,mode}: {pageKey:string; focus:number; mode?:string}) {
  const {user} = useAuth()
  const page = pageByKey.get(pageKey)
  if (!page || !user) return null
  if (page.accumulation) return <AccumulationReader key={user.id+pageKey+':'+focus+':'+mode}
    owner={user.id} page={page} focus={focus} review={mode === 'review'}/>
  if (isTenPage(page.key)) return <TenReader key={user.id+pageKey+':'+focus} owner={user.id} page={page} focus={focus}/>
  const questions = mathQuestions(page)
  if (questions) return <MathReader key={user.id+pageKey+':'+(mode??'')} owner={user.id} page={page}
    questions={questions} mode={mode}/>
  return <WritingOptionsProvider>
    <Load key={user.id+pageKey+':'+focus} owner={user.id} page={page} focus={focus}/>
  </WritingOptionsProvider>
}

function Load({owner,page,focus}: {owner:string; page:Page; focus:number}) {
  // Capture the opening preference once. Changing it later must not reload the page or lose ink.
  const { autoSkip } = useWritingOptions()
  const [skipOnOpen] = useState(autoSkip)
  const [session,setSession] = useState<{target:Target;sheet:ReturnType<typeof buildSheet>} | null>(null)
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let src = ''
    async function load() {
      await waitForWorkbookSave(owner)
      if (controller.signal.aborted) return
      const [{data,error}, image] = await Promise.all([
        supabase.from('workbook_progress').select('revision,attempt,summary')
          .eq('user_id',owner).eq('page_key',page.key).abortSignal(controller.signal).maybeSingle(),
        readerImage(owner,page,controller.signal),
      ])
      if (controller.signal.aborted) return
      if (error) throw Error('未能读取进度，已暂停写入')
      src = URL.createObjectURL(image)
      const sheet = buildSheet(page,src)
      const initial: Practice = data?.attempt ?? fresh()
      if (initial.priorSummary === undefined) initial.priorSummary = data?.summary ?? null
      if (!initial.dailyScope && sheet.questions.some(q => q.daily?.given.some(Boolean))) {
        initial.priorSummary ??= data?.summary ?? null
        initial.dailyScope = true
      }
      const current = sheet.questions[initial.index]
      if (focus>=0 && focus<sheet.questions.length) { initial.index=focus; initial.active=0 }
      else if (current?.stroke && initial.answers[cells(current, initial.index)[0].key]?.text) {
        const resume = nextStrokeQuestion(sheet, initial)
        if (resume >= 0) { initial.index=resume; initial.active=0 }
      }
      else if (skipOnOpen && !data?.attempt) {
        const first = sheet.questions.findIndex(q => !q.daily?.given.every(Boolean))
        if (first >= 0) initial.index=first
      }
      if (!sheet.questions[initial.index]) initial.index=0
      if (!cells(sheet.questions[initial.index],initial.index)[initial.active]) initial.active=0
      setSession({sheet,target:{owner,page,initial,revision:data?.revision ?? 0,wrong:data?.summary?.wrong ?? []}})
    }
    load().catch(e => { if (!controller.signal.aborted) setError(e.message || '读取失败') })
    return () => { controller.abort(); if (src) URL.revokeObjectURL(src) }
  },[owner,page,focus,retry,skipOnOpen])
  if (session) return <Session owner={owner} target={session.target} sheets={[session.sheet]}
    onRevision={() => { setSession(null); setRetry(i => i + 1) }}/>
  return <PageShell title={page.group} backHref={shelfHref(bookByPage.get(page.key)!)}>
    <p role="status" className="mb-4">{error || '正在打开练习册…'}</p>
    {error && <Button onClick={() => { setError('');setRetry(i => i+1) }}>重试</Button>}
  </PageShell>
}
