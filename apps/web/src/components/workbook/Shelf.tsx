'use client'

import { useState } from 'react'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { accumulationId, isTenPage } from '@rosie/workbook'
import Image from 'next/image'
import { useAuth } from '@rosie/core'
import { WorkbookIcon } from './art/WorkbookIcon'
import { FormSelect,PageShell,StickerCard } from '@rosie/ui'
import { Badge,Button,Progress,SegmentedControl,TextField } from '@rosie/ui/themes'
import { books,bookByPage,isGuide,mathQuestions,mathReviewBook,mixedPages,pageChoices,pageLabel,resumePage,shelfHref,stageLabels,type Book,type Page,type Moderation } from '@rosie/workbook'
import MathDirectory from './MathDirectory'
import RestartSection from './RestartSection'
import { MathPreview } from './MathFigure'
import { useLibrary } from './useLibrary'
import PageImages from './PageImages'
import { readingQuestions } from './reading'

const TenPreview = dynamic(()=>import('./TenReader').then(m=>m.TenPreview))
const AccumulationDirectory = dynamic(()=>import('./accumulation/Directory'))
const AccumulationPreview = dynamic(()=>import('./accumulation/Preview'))

const stageOptions = Object.entries(stageLabels).map(([value,label]) => ({
  value,label,disabled:!books.some(book=>book.stage===value),
}))

function ReviewRow({page,flag,owner,save,busy}: {
  page:Page; flag?:Moderation; owner:string; busy:boolean
  save:(flag:Moderation)=>void
}) {
  const [note,setNote] = useState(flag?.note ?? '')
  const items = pageChoices(page.key)
  const math = mathQuestions(page)
  const reading = readingQuestions(page)
  const handwritten = items?.filter(item => !item.options).length ?? 0
  const choices = (items?.length ?? 0) - handwritten
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      {page.accumulation && <AccumulationPreview section={page.accumulation}/>}
      {math ? <MathPreview page={page} questions={math}/> : page.image && <PageImages page={page} owner={owner} admin/>}
      {isTenPage(page.key) && <TenPreview page={page}/>}
      <Badge color={flag?.status==='hold' ? 'red' : flag?.status==='reviewed' ? 'green' : 'orange'}>
        {flag?.status==='hold' ? '已暂停' : flag?.status==='reviewed' ? '已复核' : '已开放 · 待复核'}
      </Badge>
      {!page.accumulation && !isTenPage(page.key) && page.sample === null && <span className="text-sm">{math ? mixedPages.includes(page)?'按练习记录组题':math.length+' 题组' : reading ? '阅读理解 · '+reading.length+' 题' : isGuide(page) ? '阅读页' : items ?
        [choices && choices+' 道点选题', handwritten && handwritten+' 道手写题'].filter(Boolean).join(' · ') :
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

export default function Shelf({admin=false,initialBook,initialStage}: {admin?:boolean;initialBook?:string;initialStage?:string}) {
  const {user} = useAuth()
  if (!user) return null
  const selected = books.find(b=>b.id===initialBook && b.stage===initialStage)
    ?? books.find(b=>b.id===initialBook) ?? books.find(b=>b.stage===initialStage) ?? books[0]
  if (!admin && selected===mathReviewBook) return <MathDirectory key={user.id} owner={user.id}/>
  if (!admin && selected.id===accumulationId) return <AccumulationDirectory key={user.id} owner={user.id} book={selected}/>
  return <Library key={[user.id,selected.stage,selected.id].join(':')} owner={user.id} admin={admin} initialBook={selected}/>
}

function Library({owner,admin,initialBook}: {owner:string;admin:boolean;initialBook:Book}) {
  const {data,error,refresh,busy,remove,moderate} = useLibrary(owner)
  const [book,setBook] = useState(initialBook)
  const [subject,setSubject] = useState('全部')
  const [filter,setFilter] = useState<string | null>(null)
  const stageBooks = books.filter(b=>b.stage===book.stage)
  const subjects = [...new Set(stageBooks.map(b=>b.subject))]
  const shown = subjects.filter(s=>subject==='全部' || subject===s).flatMap(s=>stageBooks.filter(b=>b.subject===s))
  function openBook(item: Book, view: string | null = null) {
    setBook(item)
    setFilter(view)
  }
  const byKey = new Map(data?.records.map(r=>[r.page_key,r.summary]))
  const dates = new Map(data?.plan.map(r=>[r.page_key,r.planned_on]))
  const flags = new Map(data?.flags.map(f=>[f.page_key,f]))
  const hidden = new Set(data?.flags.filter(f=>f.status==='hold').map(f=>f.page_key))
  const resumes = new Map(shown.map(item =>
    [item, resumePage(item, data?.records ?? [], hidden)] as const))
  const latest = data?.records.find(r=>{
    const source = bookByPage.get(r.page_key)
    return source && !hidden.has(r.page_key) && resumes.get(source)
  })
  const next = latest && resumes.get(bookByPage.get(latest.page_key)!)
  const showDetails = admin || filter !== null
  const filters = ['练习记录','错题','待复核']
  if (book.pages.some(p=>dates.has(p.key) && !hidden.has(p.key))) filters.push('已排期')
  const activeFilter = filter && filters.includes(filter) ? filter : '练习记录'
  const visible = book.pages.filter(p=>{
    if (admin) return true
    if (!showDetails || hidden.has(p.key)) return false
    if (activeFilter==='错题') return byKey.get(p.key)?.wrong.length
    if (activeFilter==='待复核') return byKey.get(p.key)?.pending.length
    if (activeFilter==='已排期') return dates.has(p.key)
    return byKey.has(p.key) || dates.has(p.key)
  })
  return <PageShell title={admin ? '练习册审核' : '我的练习册'} icon={<WorkbookIcon/>}
    backHref={admin ? '/admin' : '/'} width="default">
    <div className="space-y-5">
      {error && <p role="alert">{error} <Button onClick={refresh}>重新读取</Button></p>}
      {!data && !error && <p role="status">正在整理书架…</p>}
      <div className="flex flex-wrap items-center gap-3">
        <FormSelect ariaLabel="选择年级和册次" value={book.stage} options={stageOptions}
          onValueChange={value=>{
            const first = books.find(b=>b.stage===value)
            if (first) { setSubject('全部'); openBook(first) }
          }}/>
        {subjects.length>1 && <SegmentedControl.Root aria-label="选择学科" value={subject}
          onValueChange={value=>{
            const first = stageBooks.find(b=>b.subject===value)
            if (value==='全部' || first) setSubject(value)
            if (first && book.subject!==value) openBook(first)
          }}>
          {['全部',...subjects].map(s=><SegmentedControl.Item key={s} value={s}>{s}</SegmentedControl.Item>)}
        </SegmentedControl.Root>}
        <span className="text-text-secondary text-sm">共 {shown.length} 本</span>
      </div>
      {!admin && <StickerCard tone="paper" className="flex items-center justify-between gap-2">
        <div className="space-y-2">
          <Badge color="orange">{next ? bookByPage.get(next.key)?.title : stageLabels[book.stage]}</Badge>
          <h2 className="text-xl font-bold">{next ? pageLabel(next) : '今天想练哪一本？'}</h2>
          {next && <Button asChild color="teal"><Link href={'/workbook/'+next.key}>接着上次练</Link></Button>}
        </div>
        <Image src="/home-stickers/rosie-star.webp" alt="" width={120} height={100} className="w-24 sm:w-32"/>
      </StickerCard>}
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map(item=>{
          const pages = admin ? item.pages : item.pages.filter(p=>!hidden.has(p.key)&&!mixedPages.includes(p))
          const done = pages.filter(p=>byKey.get(p.key)?.done).length
          const wrong = pages.reduce((n,p)=>n+(byKey.get(p.key)?.wrong.length ?? 0),0)
          const resume = resumes.get(item)
          const current = resume && byKey.get(resume.key)
          const started = pages.some(p=>byKey.has(p.key))
          const entry = resume ?? pages[0]
          const special = item===mathReviewBook || item.id===accumulationId
          return <StickerCard key={item.id} tone={item.subject==='语文'?'peach':'sky'} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center gap-2"><WorkbookIcon book={item} size={48}/>
              <h2 className="font-bold">{special && !admin ? <Link href={shelfHref(item)}>{item.title}</Link> : item.title}</h2></div>
            {!admin && <Progress aria-label={item.title+'完成进度'} color="teal" value={100*done/(pages.length || 1)}/>}
            <div className="flex flex-1 flex-col justify-between gap-3">
              <span className="text-sm">{admin ? pages.length+(special?' 组练习':' 页') : done+'/'+pages.length+(special?' 组练习':' 页')+' · '+wrong+' 错题'}
                {!admin && current && !special && <span className="ml-3 inline-block text-text-secondary">本页已填 {current.complete}/{current.count} 题</span>}
              </span>
              {!admin ? data && <div className="flex flex-wrap items-center gap-2 border-t-2 border-kid-line pt-3 [&>*]:min-h-10 [&>*]:grow">
                {!special && (started || pages.some(p=>dates.has(p.key))) &&
                  <Button variant="soft" aria-expanded={book===item && showDetails}
                    onClick={()=>openBook(item,book===item && showDetails ? null : '练习记录')}>练习记录</Button>}
                {entry && special ? <Button asChild color="teal"><Link href={shelfHref(item)}>选择专项</Link></Button> :
                entry ? <Button asChild color="teal" variant={resume ? 'solid' : 'soft'}><Link prefetch={false} href={'/workbook/'+entry.key}>
                  {!resume ? '回顾练习' : started ? '继续练习 · 第 '+resume.page+' 页' : '开始练习'}
                </Link></Button> : <Badge color="gray">暂未开放</Badge>}
                {!special && entry && !resume && <RestartSection shelf={{owner}}
                  pages={pages} records={data.records} disabled={busy || !!error}/>}
              </div> : <Button variant={book===item?'solid':'soft'} aria-pressed={book===item} onClick={()=>openBook(item)}>
                {item===book?'当前练习册':'打开'}
              </Button>}
            </div>
          </StickerCard>
        })}
      </div>
      {data && !admin && showDetails && <div className="space-y-3">
        <h2 className="text-lg font-bold">{book.title}</h2>
        <div className="flex flex-wrap gap-2">{filters.map(value=>
          <Button key={value} variant={activeFilter===value?'solid':'soft'} onClick={()=>setFilter(value)}>{value}</Button>)}</div>
      </div>}
      {data && showDetails && !visible.length && <p>这一栏暂时没有练习。</p>}
      {data && visible.map((page,i)=>{
        const id=page.key, summary=byKey.get(id), flag=flags.get(id)
        const reading = readingQuestions(page)
        const focus = activeFilter==='错题' ? summary?.wrong : activeFilter==='待复核' ? summary?.pending : undefined
        return <section className="space-y-3" key={id}>
          {visible[i-1]?.group!==page.group && <h3 className="text-lg font-bold">{page.group}</h3>}
          <StickerCard size="sm" className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {!page.accumulation && <strong>第 {page.page} {mathQuestions(page)?'专项':'页'}{isGuide(page) ? ' · 考点清单' : ''}</strong>}
              {!admin && reading && <span>{reading.length} 题</span>}
              {admin ? null : <>
                <Badge color={summary?.done?'green':'gray'}>{summary?.done?'已提交':summary ? '已填 '+summary.complete+'/'+summary.count : '还没练'}</Badge>
                {!!summary?.assessed && <span className="text-sm">答对 {summary.correct}/{summary.assessed}</span>}
                <Button asChild color="teal" className="ml-auto"><Link prefetch={false} href={'/workbook/'+id}>{summary?.done?'回顾':summary?'继续':'开始'}</Link></Button>
                {dates.has(id) && <Button color="gray" variant="soft" disabled={busy} onClick={()=>void remove([id])}>{dates.get(id)} · 取消排期</Button>}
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
