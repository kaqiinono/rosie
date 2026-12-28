'use client'

import { useState } from 'react'
import { AppDialog, FileText } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { bookByPage, type Page, type Summary } from '@rosie/workbook'
import { tenQuestions } from '@rosie/workbook/ten'
import MathReader from './MathReader'
import { MathPreview } from './MathFigure'
import { Scan } from './PageImages'
import { useLibrary } from './useLibrary'

// A title without any exercises at the foot of P16 belongs with the chart on P17.
const continuation = new Set([2,6,7,8,10,14,18,23,26,33,34])

function Original({page,pages,owner,old}:{page:Page;pages:Page[];owner:string;old?:Summary}) {
  const [open,setOpen]=useState(false)
  const extra=page.page===17 ? 16 : continuation.has(page.page) ? page.page+1 : undefined
  return <AppDialog presentation="bottom-drawer" size="preview" title="原卷" open={open} onOpenChange={setOpen}
    trigger={<Button variant="soft" color="gray"><FileText size={16}/>查看原卷</Button>}>
    {open && <div className="space-y-4">
      {old && <p>本页旧版记录 · 已练 {old.complete}/{old.count}，答对 {old.correct} 题。文字版单独记录进度。</p>}
      {pages.filter(p=>p===page||p.page===extra).map(p=><div key={p.key}>
        <strong>{p.group} · P{p.page}</strong>
        <Scan page={p} owner={owner}/>
      </div>)}
    </div>}
  </AppDialog>
}

export function TenPreview({page}:{page:Page}) {
  const questions=tenQuestions(page)
  return <><MathPreview page={page} questions={questions}/><span>文字版 · {questions.length} 题组</span></>
}

export default function TenReader({owner,page,focus}:{owner:string;page:Page;focus:number}) {
  const {data,error,refresh}=useLibrary(owner)
  const book=bookByPage.get(page.key)!
  const hidden=new Set(data?.flags.filter(flag=>flag.status==='hold').map(flag=>flag.page_key))
  const pages=data?book.pages.filter(p=>!hidden.has(p.key)):[page]
  const old=data?.archived.find(row=>row.page_key===page.key)?.summary
  const previous=pages.find(p=>p.page===page.page-1 && continuation.has(p.page))
  const prior=previous && tenQuestions(previous)
  const back=previous && prior ? {page:previous,index:prior.length-1,number:prior[prior.length-1].number} : undefined
  return <MathReader owner={owner} page={page} questions={tenQuestions(page)} focus={focus}
    textBook={{book,pages,back,records:data?.records,original:<Original {...{owner,page,pages,old}}/>,
      notice:error && <Button variant="soft" onClick={refresh}>目录读取失败，点此重试</Button>}}/>
}
