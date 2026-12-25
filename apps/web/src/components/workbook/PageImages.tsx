'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { AppDialog, FileText } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { pageNotes, type Page } from '@rosie/workbook'
import type { Sheet } from '../workbook-preview/sheets'
import { pageURL } from './material'
import { readingQuestions } from './reading'
import { ReadingSolution } from './ReadingExercise'

function Scan({ owner,page,index }: { owner: string; page: Page; index?: number }) {
  const [url,setUrl] = useState('')
  const [error,setError] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    let src = ''
    pageURL(owner,page,request.signal,index).then(result => {
      if (request.signal.aborted) URL.revokeObjectURL(result)
      else { src=result; setUrl(result) }
    }).catch(() => { if (!request.signal.aborted) setError(true) })
    return () => { request.abort(); if (src) URL.revokeObjectURL(src) }
  },[owner,page,index])
  if (!url) return <p>{error ? '图片暂不可用，请关闭后重试' : '正在取图…'}</p>
  return <ScanImage url={url} alt={index === undefined ? '原卷' : '配套答案'}
    rotation={index === undefined ? undefined : page.rotateAnswer}/>
}

function ScanImage({ url, alt, rotation, extra }: {
  url: string; alt: string; rotation?: Page['rotateAnswer']; extra?: Sheet['extra']
}) {
  const [large,setLarge] = useState(false)
  const [aspect,setAspect] = useState(3/4)
  return <div className="space-y-2">
    <Button variant="soft" onClick={() => setLarge(!large)}>{large ? '适应宽度' : '放大'}</Button>
    <div className="overflow-auto">
      <div className="relative overflow-hidden" style={{minWidth:large ? 1450 : undefined,aspectRatio:rotation ? aspect : undefined}}>
        <Image unoptimized src={url} width={1400} height={1980} alt={alt}
          onLoad={rotation ? ({currentTarget:image})=>setAspect(image.naturalHeight/image.naturalWidth) : undefined}
          style={rotation ? {width:100/aspect+'%',rotate:rotation+'deg'} : undefined}
          className={rotation ? 'absolute top-1/2 left-1/2 h-auto max-w-none -translate-x-1/2 -translate-y-1/2' : 'h-auto w-full'}/>
        {extra && <Image unoptimized src={extra} className="h-auto w-full" alt="原卷续页"/>}
      </div>
    </div>
  </div>
}

// Reuse the current sheet's authenticated image. No answer cells or answer key in this drawer.
export function OriginalSheet({sheet}: {sheet: Sheet}) {
  return <AppDialog presentation="bottom-drawer" size="preview" title="原卷" description={sheet.name}
    trigger={<Button variant="soft" color="gray"><FileText size={16}/>查看原卷</Button>}>
    <ScanImage url={sheet.image.src} alt="原卷" extra={sheet.extra}/>
  </AppDialog>
}

export default function PageImages({owner,page,admin=false,visibleAnswers}: {
  owner:string; page:Page; admin?:boolean; visibleAnswers?:boolean[]
}) {
  const [open,setOpen] = useState(false)
  const reading = readingQuestions(page)
  return <AppDialog presentation="bottom-drawer" size="preview" title={admin ? '原卷和答案' : '对照参考答案'}
    trigger={<Button variant="soft" color="gray">{admin ? '看原卷和答案' : '对照答案'}</Button>}
    open={open} onOpenChange={setOpen}>
    {open && <div className="space-y-4">
      <p className="font-bold">{page.group}{!reading && ' · 原书第 ' + page.page + ' 页'}</p>
      {admin && <Scan owner={owner} page={page}/>}
      {pageNotes[page.key] && <div className="space-y-1 text-orange-800">
        <p className="font-bold">核对提示 · 与原书答案不同时以这里为准</p>
        <p>{pageNotes[page.key]}</p>
      </div>}
      {reading && <>
        <p className="text-text-secondary text-sm">答案和解析根据原文与老师批注整理。开放题也可以有其他答法。</p>
        <ol className="list-decimal space-y-5 pl-6">
          {reading.map((q,i) => <li key={i} className="space-y-2">
            <p className="font-bold">{q.title}</p>
            {admin || visibleAnswers?.[i] ? <ReadingSolution page={page.page} question={q}/> :
              <p className="text-sm text-text-secondary">完成作答并检查后可查看解析。</p>}
          </li>)}
        </ol>
      </>}
      {page.refs.map((file,index) => <Scan key={file} owner={owner} page={page} index={index}/>)}
    </div>}
  </AppDialog>
}
