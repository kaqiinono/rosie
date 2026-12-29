'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import type { ChineseWorkbookQuestion } from '@rosie/chinese'
import { useAuth } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { bookByPage, pageByKey } from '@rosie/workbook'
import { Session } from '../workbook-preview/WorkbookPreview'
import { buildSheet, pageURL } from './material'

const AccumulationReader = dynamic(()=>import('./accumulation/Reader'))

export default function WorkbookDrill({ item, finish, onBusy }: {
  item: ChineseWorkbookQuestion
  onBusy: (value:boolean) => void
  finish: (correct:boolean, message?:string) => void
}) {
  const { user } = useAuth()
  const owner = user?.id
  const page = bookByPage.get(item.page)?.subject === '语文' ? pageByKey.get(item.page) : undefined
  const [sheet,setSheet] = useState<ReturnType<typeof buildSheet>>()
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  useEffect(() => {
    if (!owner || !page || page.accumulation) return
    const request = new AbortController()
    let src = ''
    pageURL(owner,page,request.signal).then(url => {
      if (request.signal.aborted) { URL.revokeObjectURL(url); return }
      src = url
      const loaded = buildSheet(page,url)
      const q = loaded.questions[item.index]
      if (!q || q.guide) throw Error('原题已调整，请重新收藏。')
      setSheet(loaded)
    }).catch(e => { if (!request.signal.aborted) setError(e.message || '题图暂时打不开') })
    return () => { request.abort(); if (src) URL.revokeObjectURL(src) }
  },[owner,page,item.index,retry])
  if (!owner || !page) return <div role="alert">这道题暂时无法打开。</div>
  if (page.accumulation) return <AccumulationReader key={owner+page.key+':'+item.index} owner={owner}
    page={page} focus={item.index} drill={{ finish, onBusy }}/>
  if (error) return <div role="alert">{error} <Button variant="soft" onClick={() => {
    setError('')
    setRetry(v => v+1)
  }}>重试</Button></div>
  if (!sheet) return <p role="status">正在读取题图…</p>
  return <Session owner={owner} sheets={[sheet]} drill={{ ...item, finish, onBusy }} />
}
