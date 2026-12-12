'use client'

import Link from 'next/link'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, DropdownMenu, TextArea, TextField } from '@rosie/ui/themes'
import { useChineseContext } from '../../context/ChineseContext'
import { useUnitSummary } from '../../hooks/useUnitSummary'
import { getChineseBook } from '../../utils/chinese-books'
import { chineseRoute } from '../../utils/chinese-routes'
import type { ChineseUnitEntry } from '../../utils/g1b/types'
import { searchStudentSummary, studentSummary, type StudentGroup, type StudentItem } from '../../utils/student-unit-summary'
import type { SummaryResponse, SummaryRow } from '../../utils/unit-summary-types'
import { ChinesePageHeader, ChinesePageShell } from '../ChinesePageLayout'

const reviewOrder = [
  '整单元查漏',
  '会认字', '会写字', '会写词', '清单听写', '清单补充词', '老师补充词', '多音字', '形近字', '同音字', '归类识字',
  '读一读，记一记', '课后积累', '古诗词', '日积月累 · 古诗词', '日积月累', '积累主题', '背诵范围',
  '语文园地与拓展', '书写提示', '快乐读书吧', '课后学习要求', '课文理解', '重点句式',
  '清单组词', '一字组多词', '词语搭配', '量词', '四字词语', '描写颜色的词语', '拟声词', '词语理解',
  '表示动作的词语', '组词', '拓展词语', '教材版次补充', '清单补充字', '课次核对',
]
const filters = ['全部', '待审核', '来源差异', '需修订', '内容变更', '已通过'] as const
type Filter = typeof filters[number]
type Controls = ReturnType<typeof useUnitSummary>

function status(row: SummaryRow) {
  if (row.blocked) return '需修订'
  if (row.review?.changed) return '内容变更'
  if (row.review?.decision === 'revise') return '需修订'
  return row.review ? '已通过' : '待审核'
}

function color(section: string) {
  if (section === '会认字') return 'sky'
  if (section === '会写字') return 'ruby'
  if (section === '词语积累') return 'teal'
  if (/古诗|背诵|积累/.test(section)) return 'violet'
  if (/词|组词/.test(section)) return 'teal'
  return 'orange'
}

function SummaryDirectory({ entries }: { entries: { name: string; count: number; href: string }[] }) {
  const markerRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const [visibleCount, setVisibleCount] = useState(entries.length)

  useLayoutEffect(() => {
    const marker = markerRef.current
    if (!marker) return
    // 标记与 top-16 对齐，目录自身的展开高度不影响吸顶判断。
    const update = () => setStuck(marker.getBoundingClientRect().bottom <= 0)
    update()
    window.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    if (marker.parentElement) observer.observe(marker.parentElement)
    return () => {
      window.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [])

  useLayoutEffect(() => {
    const row = rowRef.current
    const more = moreRef.current
    if (!stuck || !row || !more) return
    // 隐藏的按钮保留原宽，只有整行放不下时才为「更多」留位。
    const links = Array.from(row.querySelectorAll('a'))
    const measure = () => {
      const ends = links.map(link => link.getBoundingClientRect().right)
      const right = row.getBoundingClientRect().right
      const limit = ends.every(end => end <= right)
        ? right
        : more.getBoundingClientRect().left - parseFloat(getComputedStyle(row).columnGap)
      setVisibleCount(ends.filter(end => end <= limit).length)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    observer.observe(more)
    links.forEach(link => observer.observe(link))
    return () => observer.disconnect()
  }, [entries, stuck])

  const overflow = stuck ? entries.slice(visibleCount) : []
  return (
    <>
      <div ref={markerRef} aria-hidden="true" className="pointer-events-none relative -top-16 mt-4 h-px" />
      <StickerCard as="nav" aria-label="单元总结目录" size="sm" radius="md" className="sticky top-16 z-10 overflow-clip">
        <div ref={rowRef} className={`relative flex items-center gap-2 whitespace-nowrap [&>a]:shrink-0 ${stuck ? '' : 'flex-wrap'}`}>
          {entries.map(({ name, count, href }, index) => (
            <Button asChild key={name} color={color(name)} variant="soft" size="2">
              <a href={href} className={stuck && index >= visibleCount ? 'invisible' : undefined}
                onClick={event => {
                  if (stuck || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  // 在浏览器定位锚点前完成收起，避免目标标题随目录高度变化上移。
                  flushSync(() => setStuck(true))
                }}>
                {name} {count}
              </a>
            </Button>
          ))}
          {stuck && (
            <div ref={moreRef} className={overflow.length ? 'absolute right-0' : 'invisible absolute right-0'}>
              <DropdownMenu.Root modal={false}>
                <DropdownMenu.Trigger>
                  <Button color="orange" variant="soft" size="2">更多 <DropdownMenu.TriggerIcon /></Button>
                </DropdownMenu.Trigger>
                {overflow.length > 0 && (
                  <DropdownMenu.Content align="end" size="2">
                    {overflow.map(({ name, count, href }) => (
                      <DropdownMenu.Item asChild key={name}>
                        <a href={href}>{name}<Badge className="ml-auto" color={color(name)}>{count}</Badge></a>
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                )}
              </DropdownMenu.Root>
            </div>
          )}
        </div>
      </StickerCard>
    </>
  )
}

function ItemText({ row }: { row: StudentItem }) {
  return (
    <div className="min-w-0 break-words">
      {(row.lesson || row.tag) && (
        <div className="mb-1 flex flex-wrap items-center gap-1">
          {row.lesson && <p className="text-xs font-medium text-text-muted">{row.lesson}</p>}
          {row.tag && <Badge color={row.tag === '补充' ? 'orange' : 'teal'}>{row.tag}</Badge>}
        </div>
      )}
      {row.pinyin && <p className="text-base font-bold text-text-secondary">{row.pinyin}</p>}
      <p className={row.label.length === 1 ? 'text-3xl font-bold' : 'text-lg leading-relaxed font-bold'}>{row.label}</p>
      {row.detail && (
        <p className={row.section.includes('古诗') ? 'mt-2 text-lg leading-9 whitespace-pre-line' : 'mt-1 text-sm leading-6 whitespace-pre-line text-text-secondary'}>
          {row.detail}
        </p>
      )}
      {!!row.examples?.length && <p className="mt-1 text-base leading-7">{row.examples.join('、')}</p>}
    </div>
  )
}

function StudentContent({ name, groups }: { name: string; groups: StudentGroup[] }) {
  const tone = name === '会认字' ? 'sky' : name === '会写字' ? 'danger' : name === '易错字' ? 'warning' : 'mint'
  return (
    <div className="space-y-5">
      {groups.map(({ title, rows, folded }) => {
        const compact = ['会认字', '会写字', '听写词语', '词语积累', '易错字'].includes(name)
          && rows.every(row => row.label.length <= 8)
        const content = (
          <ul className={compact ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4' : 'divide-kid-line divide-y-2'}>
            {rows.map((row, index) => (
              <li key={row.key} className={compact ? 'min-w-0' : 'py-4 first:pt-0 last:pb-0'}>
                {name === '课文复习' && row.section !== rows[index - 1]?.section && (
                  <h4 className="mb-2"><Badge color="orange">{row.section}</Badge></h4>
                )}
                {compact ? (
                  <StickerCard variant="soft" size="sm" tone={tone} className="h-full">
                    <ItemText row={row} />
                  </StickerCard>
                ) : <ItemText row={row} />}
              </li>
            ))}
          </ul>
        )
        return folded ? (
          <details key={title}>
            <summary className="cursor-pointer py-3 font-bold">{title} <Badge color="teal">{rows.length}</Badge></summary>
            {content}
          </details>
        ) : (
          <div key={rows[0].key}>
            {title && <h3 className="mb-3 text-base font-bold text-text-secondary">{title}</h3>}
            {content}
          </div>
        )
      })}
    </div>
  )
}

function Unlock({ controls }: { controls: Controls }) {
  const [pin, setPin] = useState('')
  const [show, setShow] = useState(false)
  if (!show) return <Button color="orange" variant="soft" onClick={() => setShow(true)}>家长审核</Button>
  return (
    <form className="space-y-2" onSubmit={event => {
      event.preventDefault()
      void controls.open(pin)
      setPin('')
    }}>
      <div className="flex flex-wrap gap-2">
        <TextField.Root autoFocus aria-label="家长密码" type="password" autoComplete="off" inputMode="numeric"
          placeholder="6 位家长密码" maxLength={6} value={pin} onChange={event => setPin(event.target.value)} />
        <Button type="submit" color="orange" loading={controls.busy} disabled={!/^\d{6}$/.test(pin)}>进入审核</Button>
        <Button type="button" color="gray" variant="soft" disabled={controls.busy} onClick={() => { setShow(false); setPin('') }}>取消</Button>
      </div>
      {controls.error && <p role="alert" className="text-sm text-rose-700">{controls.error}</p>}
    </form>
  )
}

function reviewSections(items: SummaryRow[], filter: Filter, q: string) {
  const sections = new Map<string, SummaryRow[]>()
  for (const row of items) {
    if (filter === '来源差异' ? !row.difference : filter !== '全部' && status(row) !== filter) continue
    const text = [row.label, row.lesson, row.section, ...(row.alsoIn ?? []), row.pinyin, row.detail, ...(row.examples ?? []),
      ...row.sources, row.review?.note, row.difference, row.blocked].join(' ').toLowerCase()
    if (q && !text.includes(q)) continue
    for (const name of [row.section, ...(row.alsoIn ?? [])]) {
      const list = sections.get(name) ?? []
      list.push(row)
      sections.set(name, list)
    }
  }
  sections.get('清单听写')?.sort((a, b) => (a.dictationOrder ?? 0) - (b.dictationOrder ?? 0))
  const names = [...new Set([...reviewOrder, ...sections.keys()])].filter(name => sections.has(name))
  return names.map(name => ({ name, count: sections.get(name)!.length, rows: sections.get(name)! }))
}

function Inventory({ data, controls, unit }: { data: SummaryResponse; controls: Controls; unit: ChineseUnitEntry }) {
  const { bookSlug } = useChineseContext()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('全部')
  const [editing, setEditing] = useState('')
  const [note, setNote] = useState('')
  const review = !!data.ticket
  const items = data.items
  const counts = (name: Filter) => items.filter(row =>
    name === '全部' || (name === '来源差异' ? !!row.difference : status(row) === name)).length
  const q = query.trim().toLowerCase()
  const student = useMemo(() => review ? [] : studentSummary(items, unit, bookSlug), [review, items, unit, bookSlug])
  const sections = review ? reviewSections(items, filter, q) : searchStudentSummary(student, q)
  const approved = counts('已通过')
  const total = (section: string) => review ? items.filter(r => r.section === section).length
    : student.find(s => s.name === section)?.groups.reduce((sum, group) => sum + group.rows.length, 0) ?? 0

  return (
    <>
      <StickerCard as="section" id="summary-index" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {['会认字', '会写字', review ? '会写词' : '听写词语'].map(s => {
              const count = total(s)
              return (review || count > 0) && <Badge key={s} size="3" color={color(s)}>{s} {count}</Badge>
            })}
            {review && data.checklistWords !== undefined && <Badge size="3" color="orange">清单听写 {data.checklistWords} 词</Badge>}
          </div>
          {review ? <Button color="gray" variant="soft" disabled={controls.busy} onClick={controls.close}>退出审核</Button>
            : data.canReview && <Unlock controls={controls} />}
        </div>
        {review && bookSlug === 'g2a' && (
          <p className="text-sm leading-6 text-text-secondary">
            认写按本册课次统计，含语文园地。会写词按国家平台词语表列出。清单听写与会写词有重合，补充词另列。
          </p>
        )}
        {!review && data.held > 0 && <p className="text-sm text-text-secondary">另有 {data.held} 项等待家长复核。</p>}
        {review && (
          <StickerCard variant="soft" tone="warning" size="sm" className="space-y-2">
            <p className="font-bold" aria-live="polite">本单元已核对通过 {approved} / {items.length} 项</p>
            <p className="text-sm leading-6">
              请拿孩子用的课本和清单，逐项核对单元、课次、认写类别、词中读音、例词和原句。来源不同先查原页。
              标为需修订后，相关内容暂停用于新练习。同一课的同一词只需审核一次。审核结果对全体学生生效，30 分钟后自动退出审核。
            </p>
            <p className="text-sm leading-6">
              {bookSlug === 'g2a' ? '清单页码连续编号，第二份从第 15 页开始。新补录词的注音确认后才在总结中显示。'
                : '此册汇总教学库已有内容，未提供对应背记清单。请对照纸本检查有无遗漏。'}
              {bookSlug === 'g2a' && (
                <a className="ml-1 font-bold underline" target="_blank" rel="noopener noreferrer"
                  href="https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=2ce8f153-7bff-4c97-b6db-9aac414fea19&catalogType=tchMaterial&subCatalog=dzjc">
                  打开国家平台教材
                </a>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {filters.map(name => <Button key={name} size="2" variant={filter === name ? 'solid' : 'soft'} color="orange"
                aria-pressed={filter === name} disabled={controls.busy} onClick={() => setFilter(name)}>{name} {counts(name)}</Button>)}
            </div>
          </StickerCard>
        )}
        <TextField.Root size="3" aria-label="搜索本单元" placeholder={review ? '搜索字词、课次、来源页码或审核意见' : '搜索字词、拼音或课名'}
          value={query} onChange={event => setQuery(event.target.value)} />
        {sections.length === 0 && <p className="text-text-secondary">没有符合条件的内容。</p>}
      </StickerCard>

      {sections.length > 0 && (
        <SummaryDirectory entries={sections.map(({ name, count }, index) => ({
          name, count, href: '#category-' + index,
        }))} />
      )}

      {sections.map((section, index) => {
        const { name, count } = section
        return (
          <StickerCard key={name} as="section" id={'category-' + index} className="mt-5 scroll-mt-34">
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-bold">{name}<Badge size="2" color={color(name)}>{count}</Badge></h2>
              <Button asChild size="2" color="gray" variant="ghost"><a href="#summary-index">回到目录 ↑</a></Button>
            </header>
            {'groups' in section ? <StudentContent name={name} groups={section.groups} /> : (
              <ul className="divide-kid-line divide-y-2">
                {section.rows.map(row => {
                  const state = status(row)
                  return (
                    <li key={row.key} className="space-y-2 py-4 first:pt-0 last:pb-0">
                      <ItemText row={row} />
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge color={state === '已通过' ? 'green' : state === '需修订' ? 'ruby' : 'orange'}>{state}</Badge>
                        {row.review && <span className="text-xs text-text-muted">{new Date(row.review.reviewedAt).toLocaleString('zh-CN')}</span>}
                        {row.review?.changed && row.review.decision === 'revise' && <Badge color="ruby">仍暂停</Badge>}
                      </div>
                      {row.sources.map(source => <p key={source} className="text-sm leading-6 text-text-secondary">{source}</p>)}
                      {row.difference && <p className="text-sm font-bold text-orange-800">{row.difference}</p>}
                      {row.blocked && <p className="text-sm font-bold text-rose-700">{row.blocked}</p>}
                      {row.review?.note && <p className="text-sm whitespace-pre-wrap">{row.review.changed ? '上次意见' : '审核意见'} · {row.review.note}</p>}
                      {editing !== row.key ? (
                        <Button variant="soft" color="orange" size="2" disabled={controls.busy}
                          onClick={() => { setEditing(row.key); setNote(row.review?.note ?? '') }}>
                          {row.review ? '重新核对' : '核对这一项'}
                        </Button>
                      ) : (
                        <div className="space-y-3">
                          <TextArea aria-label="审核意见" placeholder="记录核对依据或问题。需修订时请写明原因。" maxLength={500}
                            value={note} onChange={event => setNote(event.target.value)} />
                          <div className="flex flex-wrap gap-2">
                            <Button color="green" disabled={controls.busy || !!row.blocked} onClick={async () => {
                              if (await controls.save(row, 'approved', note)) setEditing('')
                            }}>核对通过</Button>
                            <Button color="ruby" variant="soft" disabled={controls.busy || !note.trim()} onClick={async () => {
                              if (await controls.save(row, 'revise', note)) setEditing('')
                            }}>需修订</Button>
                            <Button color="gray" variant="soft" disabled={controls.busy} onClick={() => setEditing('')}>取消</Button>
                          </div>
                          {controls.error && <p role="alert" className="text-sm text-rose-700">{controls.error}</p>}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </StickerCard>
        )
      })}
    </>
  )
}

export default function UnitSummary({ unit }: { unit: ChineseUnitEntry }) {
  const { bookLabel, bookSlug } = useChineseContext()
  const controls = useUnitSummary(unit.unit)
  const base = (n: number) => chineseRoute(bookSlug, 'units', String(n))
  return (
    <ChinesePageShell>
      <ChinesePageHeader eyebrow={bookLabel} title={'第 ' + unit.unit + ' 单元总结'}
        description={unit.lessons.map(l => l.title).join(' · ')}
        action={<Button asChild color="orange" variant="soft"><Link href={base(unit.unit)}>课文与生字</Link></Button>} />
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="切换单元">
        {getChineseBook(bookSlug)?.units.map(u => (
          <Button asChild key={u.unit} size="2" color="orange" variant={unit.unit === u.unit ? 'solid' : 'soft'}>
            <Link aria-current={unit.unit === u.unit ? 'page' : undefined} href={base(u.unit) + '?view=summary'}>第 {u.unit} 单元</Link>
          </Button>
        ))}
      </nav>
      {controls.data ? <Inventory key={controls.data.ticket ? 'review' : 'student'} data={controls.data} controls={controls} unit={unit} /> :
        controls.error ? <div role="alert" className="space-y-3"><p>{controls.error}</p><Button onClick={controls.close}>重新加载</Button></div> :
          <p role="status" className="py-8 text-center">正在整理本单元的字词和诗文…</p>}
    </ChinesePageShell>
  )
}
