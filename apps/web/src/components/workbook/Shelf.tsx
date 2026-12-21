'use client'

import { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useAuth,todayStr } from '@rosie/core'
import { LearningIcon,PageShell,StickerCard } from '@rosie/ui'
import { Badge,Button,Progress,TextField } from '@rosie/ui/themes'
import { books,isGuide,mathChoices,pageByKey,pageLabel,schedule,type Page,type Moderation } from '@rosie/workbook'
import { useLibrary } from './useLibrary'
import PageImages from './PageImages'

function ReviewRow({page,flag,owner,save,busy}: {
  page:Page; flag?:Moderation; owner:string; busy:boolean
  save:(flag:Moderation)=>void
}) {
  const [note,setNote] = useState(flag?.note ?? '')
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <PageImages page={page} owner={owner} admin/>
      <Badge color={flag?.status==='hold' ? 'red' : flag?.status==='reviewed' ? 'green' : 'orange'}>
        {flag?.status==='hold' ? '已暂停' : flag?.status==='reviewed' ? '已复核' : '已开放 · 待复核'}
      </Badge>
      {page.sample === null && <span className="text-sm">{isGuide(page) ? '阅读页' : mathChoices(page.key)?.length ? mathChoices(page.key)?.length+' 道点选题' :
        page.words.length+' 词 · '+page.regions.length+' 区'}</span>}
    </div>
    <TextField.Root aria-label="勘误说明" value={note} maxLength={500} placeholder="勘误说明，学生可见"
      onChange={event => setNote(event.target.value)}/>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy} color="teal" onClick={()=>save({page_key:page.key,note,status:'reviewed'})}>通过并开放</Button>
      <Button disabled={busy} color="orange" variant="soft" onClick={()=>save({page_key:page.key,note,status:'hold'})}>暂停本页</Button>
    </div>
  </div>
}

export default function Shelf({admin=false,initialBook}: {admin?:boolean;initialBook?:string}) {
  const {user} = useAuth()
  if (!user) return null
  return <Library key={user.id + (initialBook ?? '')} owner={user.id} admin={admin} initialBook={initialBook}/>
}

function Library({owner,admin,initialBook}: {owner:string;admin:boolean;initialBook?:string}) {
  const {data,error,refresh,busy,assign,remove,moderate} = useLibrary(owner)
  const [book,setBook] = useState(() => books.find(b=>b.id===initialBook) ?? books[0])
  const [filter,setFilter] = useState('目录')
  const [start,setStart] = useState(todayStr)
  const byKey = new Map(data?.records.map(r=>[r.page_key,r.summary]))
  const dates = new Map(data?.plan.map(r=>[r.page_key,r.planned_on]))
  const flags = new Map(data?.flags.map(f=>[f.page_key,f]))
  const hidden = new Set(data?.flags.filter(f=>f.status==='hold').map(f=>f.page_key))
  const latest = data?.records.find(r=>pageByKey.has(r.page_key) && !hidden.has(r.page_key) && !r.summary.done)
  const next = latest && pageByKey.get(latest.page_key)
  const plan = start && start.slice(0,4) !== '9999' ? schedule(book,start,hidden) : []
  const pageKeys = book.pages.map(p=>p.key)
  const visible = book.pages.filter(p=>{
    if (admin) return true
    if (hidden.has(p.key)) return false
    if (filter==='错题') return byKey.get(p.key)?.wrong.length
    if (filter==='待复核') return byKey.get(p.key)?.pending.length
    if (filter==='已排期') return dates.has(p.key)
    return true
  })
  return <PageShell title={admin ? '练习册审核' : '我的练习册'} icon={<LearningIcon name="learn" size={28}/>}
    backHref={admin ? '/admin' : '/'} width="default">
    <div className="space-y-5">
      {error && <p role="alert">{error} <Button onClick={refresh}>重新读取</Button></p>}
      {!data && !error && <p role="status">正在整理书架…</p>}
      {!admin && <StickerCard tone="paper" className="flex items-center justify-between gap-2">
        <div className="space-y-2">
          <Badge color="orange">二年级 · 上册</Badge>
          <h2 className="text-xl font-bold">{next ? pageLabel(next) : '今天想练哪一本？'}</h2>
          {next && <Button asChild color="teal"><Link href={'/workbook/'+next.key}>接着上次练</Link></Button>}
        </div>
        <Image src="/home-stickers/rosie-star.webp" alt="" width={120} height={100} className="w-24 sm:w-32"/>
      </StickerCard>}
      <div className="grid gap-3 sm:grid-cols-3">
        {books.map((item,i)=>{
          const done = item.pages.filter(p=>byKey.get(p.key)?.done).length
          const wrong = item.pages.reduce((n,p)=>n+(byKey.get(p.key)?.wrong.length ?? 0),0)
          return <StickerCard key={item.id} tone={i===0?'peach':i===1?'sky':'violet'} className="space-y-3">
            <div className="flex items-center gap-2"><LearningIcon name={i===0?'wordCards':'calculator'} size={32}/>
              <h2 className="font-bold">{item.title}</h2></div>
            {!admin && <Progress aria-label={item.title+'完成进度'} color="teal" value={100*done/item.pages.length}/>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">{admin ? item.pages.length+' 页' : done+'/'+item.pages.length+' 页 · '+wrong+' 错题'}</span>
              <Button variant={book===item?'solid':'soft'} aria-pressed={book===item} onClick={()=>{setBook(item);setFilter('目录')}}>
                {item===book?'当前练习册':'打开'}
              </Button>
            </div>
          </StickerCard>
        })}
      </div>
      {data && !admin && <div className="space-y-3">
        <div className="flex flex-wrap gap-2">{['目录','错题','待复核','已排期'].map(value=>
          <Button key={value} variant={filter===value?'solid':'soft'} onClick={()=>setFilter(value)}>{value}</Button>)}</div>
        <StickerCard variant="soft" tone="mint" size="sm" className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <TextField.Root aria-label="练习开始日期" type="date" value={start} onChange={e=>setStart(e.target.value)}/>
            <Button disabled={busy || !plan.length} color="teal" onClick={()=>void assign(plan)}>按目录排整册</Button>
            {pageKeys.some(k=>dates.has(k)) && <Button variant="soft" color="gray" disabled={busy}
              onClick={()=>void remove(pageKeys)}>取消本册排期</Button>}
          </div>
          <p className="text-sm">每天一组，同组可有多页。重新排期会替换本册日期，进度保留。也可单独安排某一页。</p>
        </StickerCard>
      </div>}
      {data && !visible.length && <p>这一栏暂时没有练习。</p>}
      {data && visible.map((page,i)=>{
        const id=page.key, summary=byKey.get(id), flag=flags.get(id)
        const focus = filter==='错题' ? summary?.wrong : filter==='待复核' ? summary?.pending : undefined
        return <section className="space-y-3" key={id}>
          {visible[i-1]?.group!==page.group && <h3 className="text-lg font-bold">{page.group}</h3>}
          <StickerCard size="sm" className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <strong>第 {page.page} 页{isGuide(page) ? ' · 考点清单' : ''}</strong>
              {admin ? null : <>
                <Badge color={summary?.done?'green':'gray'}>{summary?.done?'已提交':summary ? '已填 '+summary.complete+'/'+summary.count : '还没练'}</Badge>
                {!!summary?.assessed && <span className="text-sm">答对 {summary.correct}/{summary.assessed}</span>}
                <Button asChild color="teal" className="ml-auto"><Link prefetch={false} href={'/workbook/'+id}>{summary?'继续':'开始'}</Link></Button>
                {dates.has(id) ? <Button color="gray" variant="soft" disabled={busy} onClick={()=>void remove([id])}>{dates.get(id)} · 取消排期</Button> :
                  <Button variant="soft" disabled={!start || busy} onClick={()=>void assign([{page_key:id,planned_on:start}])}>安排到 {start}</Button>}
              </>}
            </div>
            {admin ? <ReviewRow page={page} flag={flag} owner={owner} busy={busy} save={moderate}/> :
              flag?.note && <p className="text-sm">{flag.note}</p>}
            {focus && <div className="flex flex-wrap gap-2">{focus.map(n=>
              <Button key={n} asChild variant="soft" color="orange"><Link prefetch={false} href={'/workbook/'+id+'?q='+n}>第 {n+1} 题</Link></Button>)}</div>}
          </StickerCard>
        </section>
      })}
    </div>
  </PageShell>
}
