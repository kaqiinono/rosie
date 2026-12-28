'use client'

import Link from 'next/link'
import { useAuth } from '@rosie/core'
import { WorkbookIcon } from './art/WorkbookIcon'
import { StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { bookByPage,pageByKey,pageLabel,stageLabels } from '@rosie/workbook'
import { useLibrary } from './useLibrary'

export default function ScheduledPages({today,board=false}:{today:string; board?:boolean}) {
  const {user} = useAuth()
  const {data,error,refresh} = useLibrary(user?.id ?? '')
  if (error) return <Button variant="soft" onClick={refresh}>重新读取练习册计划</Button>
  if (!data) return null
  const list = data.plan.filter(p=> (board || p.planned_on===today) && pageByKey.has(p.page_key) &&
    !data.flags.some(f=>f.page_key===p.page_key && f.status==='hold'))
  if (!list.length) return null
  return <StickerCard tone="sky" size="sm" className="mb-3 space-y-2">
    <div className="flex items-center gap-2"><WorkbookIcon/><strong>{board?'练习册作业':'今天的练习册'}</strong>
      <Button variant="soft" className="ml-auto" asChild><Link href="/workbook">我的练习册</Link></Button>
    </div>
    <div className="max-h-56 space-y-2 overflow-auto">
      {list.map(item=>{
        const record=data.records.find(r=>r.page_key===item.page_key)
        const book=bookByPage.get(item.page_key)!
        return <div key={item.page_key} className="flex items-center justify-between gap-2 text-sm">
          <div>
            <p className="text-text-secondary">{board && item.planned_on+'　'}{stageLabels[book.stage]} · {book.title}</p>
            <p>{pageLabel(pageByKey.get(item.page_key)!)}</p>
          </div>
          <Button asChild size="2" variant={record?.summary.done?'soft':'solid'} color="teal">
            <Link prefetch={false} href={'/workbook/'+item.page_key}>{record?.summary.done?'已提交':record?'继续':'开始'}</Link>
          </Button>
        </div>
      })}
    </div>
  </StickerCard>
}
