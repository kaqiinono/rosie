'use client'

import { useEffect, useState } from 'react'
import { supabase, useAuth } from '@rosie/core'
import { PageShell } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { bookByPage, pageByKey, shelfHref, type Page } from '@rosie/workbook'
import { Session } from '../workbook-preview/WorkbookPreview'
import { cells, fresh, type Practice } from '../workbook-preview/practice'
import { buildSheet, pageURL } from './material'
import type { Target } from './SaveIndicator'

export default function Reader({pageKey,focus}: {pageKey:string; focus:number}) {
  const {user} = useAuth()
  const page = pageByKey.get(pageKey)
  if (!page || !user) return null
  return <Load key={user.id+pageKey+':'+focus} owner={user.id} page={page} focus={focus}/>
}

function Load({owner,page,focus}: {owner:string; page:Page; focus:number}) {
  const [session,setSession] = useState<{target:Target;sheet:ReturnType<typeof buildSheet>} | null>(null)
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let src = ''
    async function load() {
      const {data,error} = await supabase.from('workbook_progress').select('revision,attempt,summary')
        .eq('user_id',owner).eq('page_key',page.key).abortSignal(controller.signal).maybeSingle()
      if (error) throw Error('未能读取进度，已暂停写入')
      src = await pageURL(owner,page,controller.signal)
      if (controller.signal.aborted) { URL.revokeObjectURL(src); return }
      const sheet = buildSheet(page,src)
      const initial: Practice = data?.attempt ?? fresh()
      if (initial.priorSummary === undefined) initial.priorSummary = data?.summary ?? null
      if (focus>=0 && focus<sheet.questions.length) { initial.index=focus; initial.active=0 }
      if (!sheet.questions[initial.index]) initial.index=0
      if (!cells(sheet.questions[initial.index],initial.index)[initial.active]) initial.active=0
      setSession({sheet,target:{owner,page,initial,revision:data?.revision ?? 0,wrong:data?.summary?.wrong ?? []}})
    }
    load().catch(e => { if (!controller.signal.aborted) setError(e.message || '读取失败') })
    return () => { controller.abort(); if (src) URL.revokeObjectURL(src) }
  },[owner,page,focus,retry])
  if (session) return <Session owner={owner} target={session.target} sheets={[session.sheet]}/>
  return <PageShell title={page.group} backHref={shelfHref(bookByPage.get(page.key)!)}>
    <p role="status" className="mb-4">{error || '正在打开练习册…'}</p>
    {error && <Button onClick={() => { setError('');setRetry(i => i+1) }}>重试</Button>}
  </PageShell>
}
