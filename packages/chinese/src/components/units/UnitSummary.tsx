'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, DropdownMenu, TextField } from '@rosie/ui/themes'
import { useChineseContext } from '../../context/ChineseContext'
import { useUnitSummary } from '../../hooks/useUnitSummary'
import { getChineseBook } from '../../utils/chinese-books'
import { chineseRoute } from '../../utils/chinese-routes'
import type { ChineseUnitEntry } from '../../utils/g1b/types'
import { searchStudentSummary, studentSummary, type StudentGroup } from '../../utils/student-unit-summary'
import type { SummaryResponse } from '../../utils/unit-summary-types'
import ItemText from './SummaryItemText'
import { ChinesePageHeader, ChinesePageShell } from '../ChinesePageLayout'

type Controls = ReturnType<typeof useUnitSummary>
const BookReview = dynamic(() => import('./BookReview'), {
  loading: () => <p role="status" className="py-8 text-center">正在打开整册审核…</p>,
})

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
    // 标记与目录的吸顶位置对齐，目录自身的展开高度不影响吸顶判断。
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
      <div ref={markerRef} aria-hidden="true" className="pointer-events-none relative top-[calc(-4rem-var(--app-top-inset,0px))] mt-4 h-px" />
      <StickerCard as="nav" aria-label="单元总结目录" size="sm" radius="md" className="sticky top-[calc(4rem+var(--app-top-inset,0px))] z-10 overflow-clip">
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

function Inventory({ data, controls, unit }: { data: SummaryResponse; controls: Controls; unit: ChineseUnitEntry }) {
  const { bookSlug } = useChineseContext()
  const [query, setQuery] = useState('')
  const student = useMemo(() => studentSummary(data.items, unit, bookSlug), [data.items, unit, bookSlug])
  const sections = searchStudentSummary(student, query.trim().toLowerCase())
  const total = (section: string) => student.find(s => s.name === section)?.groups.reduce((sum, group) => sum + group.rows.length, 0) ?? 0

  return (
    <>
      <StickerCard as="section" id="summary-index" className="scroll-mt-24 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {['会认字', '会写字', '听写词语'].map(s => {
              const count = total(s)
              return count > 0 && <Badge key={s} size="3" color={color(s)}>{s} {count}</Badge>
            })}
          </div>
          {data.canReview && <Button color="orange" variant="soft" onClick={() => controls.load(true)}>整册审核</Button>}
        </div>
        {data.held > 0 && <p className="text-sm text-text-secondary">本页仅显示当前可用的内容。</p>}
        <TextField.Root size="3" aria-label="搜索本单元" placeholder="搜索字词、拼音或课名"
          value={query} onChange={event => setQuery(event.target.value)} />
        {!sections.length && <p className="text-text-secondary">没有符合条件的内容。</p>}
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
            <StudentContent name={name} groups={section.groups} />
          </StickerCard>
        )
      })}
    </>
  )
}

export default function UnitSummary({ unit }: { unit: ChineseUnitEntry }) {
  const { user, bookSlug } = useChineseContext()
  return <SummaryPage key={[user?.id, bookSlug, unit.unit].join('/')} unit={unit} />
}

function SummaryPage({ unit }: { unit: ChineseUnitEntry }) {
  const { bookLabel, bookSlug } = useChineseContext()
  const controls = useUnitSummary(unit.unit)
  const { reviewing, rows, data, error, load } = controls
  if (reviewing && rows) return <BookReview rows={rows} controls={controls} />
  const base = (n: number) => chineseRoute(bookSlug, 'units', String(n))
  return (
    <ChinesePageShell>
      <ChinesePageHeader eyebrow={bookLabel} title={'第 ' + unit.unit + ' 单元总结'}
        description={unit.lessons.map(l => l.title).join(' · ')}
        action={<Button asChild color="orange" variant="soft"><Link href={base(unit.unit)}>课文与生字</Link></Button>} />
      {!reviewing && <nav className="mb-4 flex flex-wrap gap-2" aria-label="切换单元">
        {getChineseBook(bookSlug)?.units.map(u => (
          <Button asChild key={u.unit} size="2" color="orange" variant={unit.unit === u.unit ? 'solid' : 'soft'}>
            <Link aria-current={unit.unit === u.unit ? 'page' : undefined} href={base(u.unit) + '?view=summary'}>第 {u.unit} 单元</Link>
          </Button>
        ))}
      </nav>}
      {data ? <Inventory data={data} controls={controls} unit={unit} /> : (
        <div className="space-y-3 py-8 text-center">
          {error ? <div role="alert" className="space-y-3">
            <p>{error}</p>
            <Button onClick={() => load(reviewing)}>重新加载</Button>
          </div> : <p role="status">{reviewing ? '正在汇总全册审核内容…' : '正在整理本单元的字词和诗文…'}</p>}
          {reviewing && <Button color="gray" variant="soft" onClick={() => load(false)}>返回单元总结</Button>}
        </div>
      )}
    </ChinesePageShell>
  )
}
