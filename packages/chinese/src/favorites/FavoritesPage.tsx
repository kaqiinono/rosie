'use client'

import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase, useAuth } from '@rosie/core'
import { AppDialog, PracticeCompanion, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, TextField } from '@rosie/ui/themes'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import CharWriter from '../components/chars/CharWriter'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import PinyinWriteRunner from '../components/chars/PinyinWriteRunner'
import { ReviewPractice } from '../final-review/ReviewPractice'
import { useChineseCharData } from '../hooks/useChineseCharData'
import { CHINESE_BOOKS, getChineseBook } from '../utils/chinese-books'
import { isDictationHeld, isTextHeld } from '../utils/chinese-book-content'
import { refreshChineseRewards } from '../utils/chineseRewards'
import { FavoriteButton, favoriteKey, favorites } from './FavoriteButton'
import { SpecialDrill } from './SpecialDrill'
import type { Favorite, WorkbookQuestion } from './questions'

type Finish = (correct:boolean, message?:string) => void
type ViewProps = { workbook: (item:WorkbookQuestion, finish:Finish, onBusy:(value:boolean)=>void) => ReactNode }

function held(row: Favorite, holds: string[]) {
  const p = row.payload
  if (p.type === 'word') return isDictationHeld(holds,p.item.lessonKey,p.item.word)
  if (p.type === 'choice' && p.lesson) return isTextHeld(holds,p.lesson,p.prompt+p.answer)
  if (p.type === 'review') {
    if (p.item.id.startsWith('poem-') && holds.includes('poem:'+p.item.id.slice(5))) return true
    const lesson = p.item.lessonKey
    return !!lesson && (isDictationHeld(holds,lesson,p.item.title) || isDictationHeld(holds,lesson,p.item.answer)
      || isTextHeld(holds,lesson,p.item.prompt))
  }
  return false
}

function Drill({ owner, row, workbook, next, last, onBusy }: ViewProps & {
  owner:string; row:Favorite; next:()=>void; last:boolean; onBusy:(value:boolean)=>void
}) {
  const [picked,setPicked] = useState('')
  const [notice,setNotice] = useState('')
  const [working,setWorking] = useState(false)
  const [failed,setFailed] = useState(false)
  const [operation] = useState(() => crypto.randomUUID())
  const [writing,setWriting] = useState(false)
  const p = row.payload
  useEffect(() => { onBusy(working || writing) },[onBusy,working,writing])

  async function credit() {
    setWorking(true)
    setFailed(false)
    try {
      const gain = capturePracticeGain(owner,'chinese','favorite')
      const {data,error} = await supabase.rpc('credit_chinese_favorite',{
        p_owner:owner,p_book:row.book,p_key:row.question_key,p_operation:operation,
      })
      if (error) throw error
      if (data) gain('favorite:'+operation)
      refreshChineseRewards(owner)
      setNotice(data ? '答对了！云朵 +' + data : '答对了！今天这题已奖励过。')
    } catch { setFailed(true) }
    finally { setWorking(false) }
  }
  const finish: Finish = (correct,message) => {
    if (working || notice || failed) return
    if (correct) void credit()
    else setNotice(message ?? '再练一次，试试独立答对。')
  }

  return <div className="space-y-4 pb-4">
    {p.type === 'choice' && <>
      <p className="text-xl font-bold whitespace-pre-line"><QuizBlankText display={p.prompt} selection={picked} /></p>
      <div className="grid grid-cols-2 gap-3">
        {p.options.map(value => <Button key={value} size="3" aria-disabled={!!picked}
          variant={picked && (picked === value || value === p.answer) ? 'solid' : 'soft'}
          color={picked && value === p.answer ? 'teal' : picked === value ? 'red' : 'orange'}
          onClick={() => {
            if (picked) return
            setPicked(value)
            finish(value===p.answer,'正确答案是“'+p.answer+'”。')
          }}>{value}</Button>)}
      </div>
    </>}
    {p.type === 'write' && <div className="mx-auto max-w-[340px]">
      <h3 className="text-center text-xl font-bold">按笔顺写“{p.char}”</h3>
      <CharWriter char={p.char} mode="quiz" edgeToEdge showModes showOutline={false}
        onQuizComplete={r => finish(!r.assisted && r.totalMistakes===0,r.assisted ? '辅助练写完成' : undefined)} />
    </div>}
    {p.type === 'word' && <PinyinWriteRunner item={p.item} onComplete={result =>
      finish(result===true,result==='practice' ? '辅助练写完成' : undefined)} />}
    {p.type === 'special' && <SpecialDrill owner={owner} source={p.source} finish={setNotice} onBusy={setWriting} />}
    {p.type === 'workbook' && workbook(p,finish,setWriting)}
    {p.type === 'review' && <ReviewPractice item={p.item} remaining={p.item.spelling && last ? 0 : 1} owner={owner}
      onContinue={p.item.spelling && notice ? next : undefined}
      saving={working || !!notice || failed} onWritingBusy={setWriting}
      onMark={(result,manual,attempted) => {
        const scored = result==='correct' || (result==='self' && attempted && !manual &&
          !p.item.story && p.item.topic!=='reading')
        finish(!!scored,manual ? '已交家长批改' : result==='self' ? '已完成对照' : undefined)
      }} />}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span role="status" className="font-bold text-teal-800">{working ? '正在结算…' : failed ? '奖励未确认' : notice}</span>
      {failed && <Button onClick={() => void credit()}>重试结算</Button>}
      {!(p.type === 'review' && p.item.spelling && notice) && <Button color={notice ? 'orange' : 'gray'} variant={notice ? 'solid' : 'soft'}
        disabled={working || writing} onClick={next}>{last ? notice ? '完成' : '结束加练' : notice ? '下一题' : '跳过这题'}</Button>}
    </div>
  </div>
}

export function ChineseFavoritesPage(props: ViewProps) {
  const { user } = useAuth()
  return user ? <Shelf key={user.id} {...props} owner={user.id} /> : null
}

function Shelf({ owner, workbook }: ViewProps & {owner:string}) {
  const {user} = useAuth()
  const { data, isLoading, error } = favorites.useSessionData(user)
  const { holds, isLoading: loadingBook, error: bookError } = useChineseCharData(user)
  const [book,setBook] = useState('')
  const [category,setCategory] = useState('')
  const [query,setQuery] = useState('')
  const [selected,setSelected] = useState<string[]>([])
  const returnFocus = useRef<HTMLElement | null>(null)
  const [locked,setLocked] = useState(false)
  const [queue,setQueue] = useState<Favorite[]>([])
  const [index,setIndex] = useState(0)
  const [retry,setRetry] = useState(0)
  const [limit,setLimit] = useState(30)
  useEffect(() => {
    const reload = () => { void favorites.refreshInBackground(owner).catch(() => undefined) }
    if (favorites.getSnapshot(owner).status === 'ready') reload()
    window.addEventListener('focus',reload)
    return () => window.removeEventListener('focus',reload)
  },[owner])

  const rows = data.filter(item => !book || item.book===book)
  const categories = [...new Set(rows.map(row => row.category))]
  const visible = rows.filter(row => (!category || row.category===category) &&
    (row.title+row.category).includes(query.trim()))
  const available = visible.filter(row => !held(row,holds[row.book] ?? []))
  const chosen = available.filter(row => selected.includes(favoriteKey(row)))
  const current = queue[index]
  const disabled = !!bookError || loadingBook
  function start(list:Favorite[]) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setIndex(0)
    setQueue(list)
    setRetry(0)
  }
  function reset() { setSelected([]); setLimit(30) }

  return <ChinesePageShell className="space-y-4">
    <ChinesePageHeader title="我的收藏" eyebrow="语文 · 选题加练" description="加练不改变原计划进度。同一道题每天只奖励一次。" />
    <StickerCard className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {[{slug:'',label:'全部教材'},...CHINESE_BOOKS].map(b =>
          <Button key={b.slug} color="orange" variant={book===b.slug?'solid':'soft'} aria-pressed={book===b.slug}
            onClick={() => { setBook(b.slug); setCategory(''); reset() }}>{b.label}</Button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {['',...categories].map(kind => <Button key={kind} color="teal" size="2"
          variant={kind===category?'solid':'soft'} aria-pressed={kind===category}
          onClick={() => { setCategory(kind); reset() }}>{kind || '全部题型'}</Button>)}
      </div>
      <TextField.Root value={query} aria-label="搜索收藏" placeholder="搜索字词、题目或课文"
        onChange={e => { setQuery(e.target.value); reset() }} />
      <div className="flex flex-wrap items-center gap-2">
        <strong className="mr-auto">共 {visible.length} 题</strong>
        <Button variant="soft" disabled={!available.length} onClick={() =>
          setSelected(chosen.length===available.length ? [] : available.map(favoriteKey))}>
          {chosen.length && chosen.length===available.length ? '取消全选' : '全选'}
        </Button>
        <Button color="orange" disabled={disabled || !available.length} onClick={() => start(chosen.length ? chosen : available)}>
          {chosen.length ? '加练选中的 '+chosen.length+' 题' : '全部加练'}
        </Button>
      </div>
    </StickerCard>
    {isLoading ? <p role="status">正在读取收藏…</p> : error ? <Button onClick={() => {
      favorites.invalidate(owner); void favorites.ensureLoaded(owner).catch(() => undefined)
    }}>读取失败，重新加载</Button> : !visible.length && <p>{data.length ? '没有符合条件的题目。' : '在练习题旁点星星，就能在这里找到它。'}</p>}
    {!!bookError && <p role="alert">教材暂时无法读取，请稍后再试。</p>}
    {visible.slice(0,limit).map(row => {
      const key = favoriteKey(row)
      const paused = held(row,holds[row.book] ?? [])
      return <StickerCard key={key} size="sm" className="flex flex-wrap items-center gap-3">
        <Checkbox aria-label={'选择'+row.title} checked={selected.includes(key)} disabled={paused}
          onCheckedChange={v => setSelected(ids => v===true ? [...ids,key] : ids.filter(id => id!==key))} />
        <div className="min-w-40 flex-1 space-y-1">
          <Badge color="orange">{getChineseBook(row.book)?.label}</Badge> <Badge color="teal">{row.category}</Badge>
          <p className="line-clamp-2 font-bold break-words">
            {row.payload.type === 'choice' ? <QuizBlankText display={row.title} /> : row.title}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          <FavoriteButton compact question={row}/>
          <Button color="orange" disabled={paused || disabled} onClick={() => start([row])}>{paused ? '已暂停' : '加练'}</Button>
        </div>
      </StickerCard>
    })}
    {limit<visible.length && <Button variant="soft" onClick={() => setLimit(v => v+30)}>查看更多</Button>}
    {current && <AppDialog returnFocusRef={returnFocus} open closeDisabled={locked} presentation="bottom-drawer" title={'加练 '+(index+1)+' / '+queue.length+' · '+current.category}
      onOpenChange={open => { if (!open && !locked) setQueue([]) }}
      footer={<Button variant="soft" disabled={locked} onClick={() => setRetry(n => n+1)}>重练本题</Button>}>
      <PracticeCompanion subject="chinese" track={['favorite','special']} compact />
      <Drill key={index+'-'+retry} onBusy={setLocked} owner={owner} row={current} workbook={workbook} last={index+1===queue.length}
        next={() => index+1===queue.length ? setQueue([]) : setIndex(index+1)} />
    </AppDialog>}
  </ChinesePageShell>
}
