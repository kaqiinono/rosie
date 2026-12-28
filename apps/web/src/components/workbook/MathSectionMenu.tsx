'use client'

import { useState } from 'react'
import { MathTopicIcon } from './art/MathTopicIcon'
import { AppDialog, ChevronDown } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { basicPages, variantPages, mixedPages, examPages, type Page } from '@rosie/workbook'
import { useLibrary } from './useLibrary'
import type { useSectionSwitch } from './WorkbookSectionMenu'

const groups = [
  {label:'基础',pages:basicPages},
  {label:'变体',pages:variantPages},
  {label:'混合',pages:mixedPages},
  {label:'综合试卷',pages:examPages},
]
const filters = ['全部','未开始','练习中','已完成'] as const
type Props = {
  owner:string
  current:Page
  started:boolean
  done:boolean
  menu:ReturnType<typeof useSectionSwitch>
}

export function MathSectionMenu(props:Props) {
  const {open,setOpen,busy,footer} = props.menu
  return <AppDialog title="专项筛选" presentation="bottom-drawer" open={open} onOpenChange={setOpen}
    closeDisabled={busy} footer={footer}
    trigger={<Button variant="soft" color="teal" aria-label="专项筛选">专项 <ChevronDown size={15}/></Button>}>
    {open && <SectionList {...props}/>}
  </AppDialog>
}

function SectionList({owner,current,started,done,menu}:Props) {
  const {data,error,refresh} = useLibrary(owner)
  const [group,setGroup] = useState(()=>groups.find(g=>g.pages.includes(current)) ?? groups[0])
  const [filter,setFilter] = useState<typeof filters[number]>('全部')
  if (error) return <p role="alert">{error} <Button onClick={refresh}>重试</Button></p>
  if (!data) return <p role="status">正在读取专项进度…</p>

  const hidden = new Set(data.flags.filter(f=>f.status==='hold').map(f=>f.page_key))
  const saved = new Map(data.records.map(r=>[r.page_key,r.summary]))
  const items = group.pages.flatMap(page=>{
    const active = current.key===page.key
    const row = saved.get(page.key)
    if (hidden.has(page.key) || (page===mixedPages[3] && !active && !row)) return []
    const complete = active ? done : row?.done
    const status = complete ? '已完成' : row || (active && started) ? '练习中' : '未开始'
    if (filter!=='全部' && filter!==status) return []
    return [{page,active,status}]
  })
  return <div className="space-y-4">
    <div role="group" aria-label="练习类型" className="flex flex-wrap gap-2">
      {groups.map(g=><Button key={g.label} color="teal" variant={group===g?'solid':'soft'}
        aria-pressed={group===g} onClick={()=>setGroup(g)}>{g.label}</Button>)}
    </div>
    <div role="group" aria-label="练习进度" className="flex flex-wrap gap-2">
      {filters.map(f=><Button key={f} color="indigo" variant={filter===f?'solid':'soft'}
        aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</Button>)}
    </div>
    {!items.length && <p role="status">没有符合条件的练习。</p>}
    <div className="grid gap-2 sm:grid-cols-2">
      {items.map(({page,active,status})=><Button key={page.key} size="3" disabled={menu.busy}
        aria-current={active?'page':undefined} color={active?'teal':'gray'} variant={active?'solid':'soft'}
        style={{height:'auto',minHeight:60,whiteSpace:'normal',justifyContent:'start'}}
        onClick={()=>void menu.go(page)}>
        <MathTopicIcon id={page.key}/>
        <span className="grid text-left">
          <strong>{page.group}</strong>
          <span className="text-sm">{active?'当前专项 · ':''}{status}</span>
        </span>
      </Button>)}
    </div>
  </div>
}
