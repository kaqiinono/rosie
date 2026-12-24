'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { AppDialog, ImageZoomTarget, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { loadPhoto } from './pictureClient'
import type { PictureFeedback } from './picture-writing'

export function WritingPhoto({ src }: { src: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <>
    <ImageZoomTarget label="放大作答照片" onOpen={event => { trigger.current = event.currentTarget; setOpen(true) }}>
      <Image src={src} width={800} height={600} unoptimized alt="我的手写作答"
        className="mx-auto h-auto max-h-64 w-full rounded-xl object-contain" />
    </ImageZoomTarget>
    <AppDialog title="我的手写作答" returnFocusRef={trigger} size="preview" presentation="bottom-drawer" open={open} onOpenChange={setOpen}>
      <Image src={src} width={1600} height={1200} unoptimized alt="作答照片大图" className="h-auto w-full" />
    </AppDialog>
  </>
}

export function Feedback({ value }: { value: PictureFeedback }) {
  return <StickerCard tone="mint" elevation="flat" className="space-y-3 leading-7">
    <h4 className="text-lg font-black">AI 批改</h4>
    <p>{value.suggestion}</p>
    <ol className="space-y-1">
      {value.panels.map((note, index) => <li key={index}><strong>第 {index + 1} 幅</strong>　{note}</li>)}
    </ol>
    <p><strong>开头六要素</strong>　{value.opening}</p>
    <p><strong>字词、标点和句子</strong>　{value.language}</p>
    <h5 className="font-bold">试试这样写</h5>
    <p className="indent-[2em]">{value.polished}</p>
    <p className="text-sm text-text-secondary">AI 也可能看错，读一读再决定怎么改。</p>
  </StickerCard>
}

export function SavedPhoto({ owner, id }: { owner: string; id: string }) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    let objectUrl = ''
    void loadPhoto(owner, id).then(url => {
      if (!current) return URL.revokeObjectURL(url)
      objectUrl = url
      setSrc(url)
    }).catch(() => { if (current) setFailed(true) })
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [owner, id, retry])
  return src ? <WritingPhoto src={src} /> : failed
    ? <Button variant="soft" onClick={() => { setFailed(false); setRetry(retry + 1) }}>重新读取照片</Button>
    : <p role="status">正在读取照片…</p>
}

