'use client'

import Link from 'next/link'
import { Button } from '@rosie/ui/themes'
import { groupName, isPictureWriting, type SectionKey } from './sections'
import { HandbookRow, LetterRow, PronunciationRow } from './HandbookRows'
import type { ReviewItem } from './types'

type Props = {
  section: SectionKey
  items: ReviewItem[]
  practice: (list: ReviewItem[]) => void
  masked: boolean
}

function grouped(items: ReviewItem[], nameOf: (item: ReviewItem) => string) {
  const groups = new Map<string, ReviewItem[]>()
  for (const item of items) {
    const name = nameOf(item)
    const group = groups.get(name)
    if (group) group.push(item)
    else groups.set(name, [item])
  }
  return [...groups]
}

function LetterList({ items, practice, masked }: Omit<Props, 'section'>) {
  const reading = items[0].topic === 'recognize'
  const units = grouped(items, item => String(item.unit))
  const anchor = 'letters-' + items[0].topic + '-'
  return <div className="space-y-3">
    {units.length > 1 && <nav aria-label="跳到本单元的字表" className="flex flex-wrap gap-x-4 py-1 text-sm font-bold text-teal-800 print:hidden">
      {units.map(([unit]) => <a key={unit} href={'#' + anchor + unit} className="py-1 underline underline-offset-4">{unit} 单元</a>)}
    </nav>}
    {units.map(([unit, letters]) => <div key={unit} id={anchor + unit} className="scroll-mt-20 space-y-3">
      {grouped(letters, item => item.group).map(([name, lesson]) => <div key={name}>
        <div className="flex break-after-avoid items-center gap-3 border-b border-kid-line py-1">
          <h4 className="flex-1 font-bold">{name}</h4>
          <span className="text-xs text-text-secondary">{lesson.length} 字</span>
          <Button size="1" color="orange" variant="soft" className="print:hidden!" aria-label={'练习' + name}
            onClick={() => practice(lesson)}>练本课</Button>
        </div>
        <ul className={reading
          ? 'grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3'
          : 'grid gap-x-6 lg:grid-cols-2 print:grid-cols-2'}>
          {lesson.map(item => <LetterRow key={item.id} item={item} masked={masked} />)}
        </ul>
      </div>)}
    </div>)}
  </div>
}

function Content({ items, masked, practice }: Omit<Props, 'section'>) {
  const first = items[0]
  if (first.topic === 'recognize' || first.topic === 'writing') {
    return <LetterList items={items} masked={masked} practice={practice} />
  }
  if (first.topic === 'polyphone' && first.group !== '轻声、儿化和易错音') {
    return <ul className="divide-y divide-kid-line">
      {grouped(items, item => item.title).map(([char, rows]) =>
        <PronunciationRow key={char} items={rows} masked={masked} />)}
    </ul>
  }
  return <>
    {first.topic === 'reading' && first.passage &&
      <p className="break-inside-avoid border-b border-kid-line py-3 text-lg leading-9 whitespace-pre-line print:text-base print:leading-7">{first.passage}</p>}
    <ul className="divide-y divide-kid-line">
      {items.map(item => <HandbookRow key={item.id} item={item} masked={masked} />)}
    </ul>
  </>
}

export function Handbook({ section, items, masked, practice }: Props) {
  const groups = grouped(items, groupName)
  const index = 'handbook-' + section
  if (!groups.length) return null
  return <div id={index} className="scroll-mt-20 space-y-5 text-base leading-7 print:space-y-3 print:text-sm print:leading-6">
    {groups.length > 1 && <nav aria-label="本类小目录"
      className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-teal-800 print:hidden">
      {groups.map(([name, list], i) => <a key={name} href={'#' + index + '-' + i}
        className="inline-flex items-center gap-1 py-1 underline underline-offset-4">{name} · {list.length}</a>)}
    </nav>}
    {groups.map(([name, list], i) => <section key={name} id={index + '-' + i} className="scroll-mt-20">
      <header className="flex break-after-avoid flex-wrap items-center gap-2 border-y-2 border-kid-line bg-orange-50 px-2 py-2 print:py-1">
        <h3 className="min-w-28 flex-1 text-lg font-bold text-orange-950">{name}</h3>
        <span className="text-sm text-text-secondary">{list.length} 项</span>
        {list.every(isPictureWriting) ? <Button asChild color="orange" variant="soft" size="2" className="print:hidden!">
          <Link href="/chinese/g2a/special?topic=picture-writing">去看图写话</Link>
        </Button> : <Button color="orange" variant="soft" size="2" aria-label={'练习' + name}
          className="print:hidden!" onClick={() => practice(list)}>练这组</Button>}
      </header>
      <Content key={masked ? 'hidden' : 'shown'} items={list} masked={masked} practice={practice} />
      {groups.length > 1 && <a href={'#' + index} className="inline-block py-1 text-sm font-bold text-teal-800 print:hidden">↑ 回到小目录</a>}
    </section>)}
  </div>
}
