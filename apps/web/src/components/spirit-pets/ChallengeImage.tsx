'use client'

import { useEffect, useState } from 'react'
import { pageByKey } from '@rosie/workbook'
import { Button, Spinner } from '@rosie/ui/themes'
import type { Prompt } from '@/lib/spirit-pets'
import { pageURL } from '../workbook/material'

export default function ChallengeImage({ owner,image }: { owner:string; image:NonNullable<Prompt['image']> }) {
  const [url,setUrl] = useState('')
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  const { page,crop,box } = image
  useEffect(() => {
    const sheet = pageByKey.get(page)
    if (!sheet) return
    const controller = new AbortController()
    let objectUrl = ''
    pageURL(owner,sheet,controller.signal).then(value => {
      if (controller.signal.aborted) URL.revokeObjectURL(value)
      else { objectUrl = value; setUrl(value) }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  },[owner,page,retry])
  if (!pageByKey.has(page)) return <p role="alert">本页已下架</p>
  if (error) return <Button type="button" variant="soft" onClick={() => { setError(''); setRetry(n => n+1) }}>{error} · 重试</Button>
  if (!url) return <Spinner />
  return <svg role="img" aria-label="练习册原题" viewBox={crop.join(' ')} className="mx-auto block h-auto w-full bg-white"
    style={{ maxWidth:Math.max(220,crop[2]*1.55) }}>
    <image href={url} width={714} height={1010} preserveAspectRatio="none" />
    {box && <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill="none" stroke="var(--accent-9)" strokeWidth={1.5} />}
  </svg>
}
