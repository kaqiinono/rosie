'use client'

import { useEffect, useState } from 'react'
import { InlineHandwritingPad, type HandwritingStroke } from '@rosie/ui'
import { Button, Spinner, TextField } from '@rosie/ui/themes'
import { readInk } from '@rosie/chinese/ink-reader'

// Keep the candidate selection independent from the expected answer. Only the confirmed text is sent.
export default function ChallengeWriting({ value,change,busy }: {
  value:string; change:(value:string) => void; busy:boolean
}) {
  const [ink,setInk] = useState<readonly HandwritingStroke[]>([])
  const [drawing,setDrawing] = useState(false)
  const [options,setOptions] = useState<string[]>()
  useEffect(() => {
    if (!ink.length || drawing) return
    let ignore = false
    const timer = setTimeout(async () => {
      const job = readInk(ink.map(line => [...line]))
      const reading = await job.done
      if (ignore) return
      setOptions([...new Set([reading?.trace, reading?.ocr,...job.candidates].filter((v): v is string => !!v))])
    },450)
    return () => { ignore = true; clearTimeout(timer) }
  },[drawing,ink])
  return <div className="grid gap-3">
    <TextField.Root size="3" value={value} aria-label="你的答案" disabled={busy} maxLength={160} autoComplete="off"
      placeholder="逐字手写选字，或用键盘输入" onChange={e => change(e.target.value)} />
    <div className="mx-auto w-full max-w-60">
      <InlineHandwritingPad label="写一个字" crossGuides compactTools strokes={ink} readOnly={busy}
        onDrawingChange={setDrawing} onChange={next => { setOptions(undefined); setInk(next) }} />
    </div>
    {!!ink.length && !drawing && <div aria-live="polite" className="flex flex-wrap justify-center gap-2">
      {!options ? <Spinner /> : !options.length ? '没认清，请重写或用键盘输入。' :
        options.map(char => <Button key={char} type="button" size="4" variant="soft" disabled={busy}
          onClick={() => { change((value+char).slice(0,160)); setInk([]); setOptions(undefined) }}>{char}</Button>)}
    </div>}
  </div>
}
