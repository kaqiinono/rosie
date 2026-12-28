'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { Picture } from './art/QuestionArt'
import { AppDialog } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { ScratchObject } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-types'
import type { ReviewQuestion } from '@rosie/workbook'
import type { Sheet } from '../workbook-preview/sheets'

const ScratchPaper = dynamic(()=>import('./ScratchPaper'),{loading:()=> <p role="status">正在打开草稿纸…</p>})

export type ScratchProps = {
  index: number
  objects?: ScratchObject[]
  onChange: (objects:ScratchObject[])=>void
} & ({question:ReviewQuestion; sheet?:never} | {sheet:Sheet; question?:never})

export default function WorkbookScratch(props:ScratchProps & {onOpen?:()=>void}) {
  const [open,setOpen] = useState(false)
  return <AppDialog title={`第 ${props.index+1} 题 · 草稿纸`} presentation="bottom-drawer" size="preview" contentLayout="fill"
    open={open} onOpenChange={show=>{if (show) props.onOpen?.();setOpen(show)}}
    trigger={<Button size="2" color="indigo" variant="soft"><Picture symbol="✏" size={22} decorative/>草稿{props.objects?.length?' · 已写':''}</Button>}>
    {open && <ScratchPaper {...props}/>}
  </AppDialog>
}
