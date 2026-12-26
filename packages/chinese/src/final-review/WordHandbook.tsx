import { useRef, useState } from 'react'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { writingScope } from './dailyScope'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import { byGroup } from './sections'
import type { WordCoverage } from './wordBank'
import type { ReviewItem } from './types'

type Props = {
  items: ReviewItem[]
  coverage: WordCoverage[]
  masked: boolean
  practice: (items: ReviewItem[]) => void
}

export function ScopeLookup({ word }: { word: string }) {
  const { letters, textbook } = writingScope(word)
  const required = letters.filter(c => c.required).length
  const pattern = letters.map(c => c.required ? '□' : c.char).join(' ')
  return <div className="space-y-3">
    <h3 className="text-lg font-bold">{word}　{required === letters.length ? '全部要求会写' : required ? '只写虚线处的字' : '本题只认读'}</h3>
    {required > 0 && required < letters.length && <p className="text-2xl font-bold text-teal-800"><QuizBlankText display={pattern} /></p>}
    <ul className="divide-y divide-kid-line">{letters.map(({ char, required, source }, i) =>
      <li key={i} className="flex items-center gap-3 py-2">
        <strong className="text-2xl">{char}</strong>
        <Badge color={required ? 'teal' : 'gray'}>{required ? '必写' : '选写'}</Badge>
        <span className="text-sm">{source}</span>
      </li>)}</ul>
    {word.length > 1 && <p>{textbook ? '收录在二上课本词语表中。' : '二上课本词语表未列这个整词。'}</p>}
    <p className="text-sm leading-6 text-text-secondary">期末按一上、一下和二上写字表逐字判断，包含语文园地。只在识字表里的字要求会认。样题出现次数和练习记录不影响书写要求。</p>
  </div>
}

function Term({ item, masked, inspect }: { item: ReviewItem; masked: boolean; inspect: (word: ReviewItem, trigger: HTMLButtonElement) => void }) {
  const [show, setShow] = useState(false)
  const cloze = !item.dailySyllables && item.answer.length === 1
  const pinyin = item.study.split('　')[0]
  const hidden = masked && !show
  return <li className="break-inside-avoid py-1">
    <div className="text-sm text-text-secondary">{masked && item.spelling ? item.title : cloze ? item.prompt : pinyin}</div>
    {masked ? <Button variant="soft" color="teal" onClick={() => setShow(v => !v)} aria-expanded={show}>
      {hidden ? '看答案' : item.spelling ? pinyin : item.title}
    </Button> : <>
      <Button variant="ghost" m="0" color="gray" highContrast size="3" className="h-auto! gap-0! p-0! text-xl! font-bold! print:hidden!"
        aria-label={'查看“' + item.title + '”的书写要求'} onClick={e => inspect(item, e.currentTarget)}>
        {[...item.title].map((c, i) => <span key={i} className={item.outside?.includes(c) ? 'text-text-secondary' : undefined}>{c}</span>)}
      </Button>
      <strong className="hidden print:inline">{item.title}</strong>
    </>}
    {!hidden && item.outside && <p className="text-sm text-teal-800">{item.answer ? '给出“' + item.outside + '”' : '只认读'}</p>}
    {!hidden && item.frequent && <p className="text-xs text-orange-800">样题复现</p>}
    {!hidden && !item.dailySyllables && !cloze && !item.tip.startsWith('把“') &&
      <p className="text-sm leading-5 text-orange-900">{item.tip}</p>}
  </li>
}

function Examples({ row, masked }: { row: WordCoverage; masked: boolean }) {
  const [shown, setShown] = useState(false)
  const examples = row.words.join('、') || row.example
  return <li className="grid break-inside-avoid grid-cols-[2rem_4rem_1fr] items-baseline gap-1 py-1.5">
    <strong className="text-xl">{row.char}</strong><span>{row.pinyin}</span>
    {masked && !shown ? <Button color="teal" size="1" variant="soft" onClick={() => setShown(true)}>看组词</Button> :
      <span>{examples || '待核对'}</span>}
  </li>
}

export function WordHandbook({ items, coverage, masked, practice }: Props) {
  const [detail, setDetail] = useState<ReviewItem>()
  const returnFocus = useRef<HTMLButtonElement | null>(null)
  function inspect(word: ReviewItem, trigger: HTMLButtonElement) {
    returnFocus.current = trigger
    setDetail(word)
  }
  const groups = byGroup(items)
  return <div key={String(masked)} className="space-y-5">
    <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold text-teal-800 print:hidden">
      {groups.map(([name], i) => <a key={name} href={'#word-list-' + i} className="underline underline-offset-4">{name}</a>)}
      {!!coverage.length && <a href="#word-coverage" className="underline underline-offset-4">逐字查组词</a>}
    </nav>
    <StickerCard variant="soft" tone="mint" size="sm" className="text-sm leading-6 print:hidden">
      {masked ? '先拼读，再点开答案。' : '点词语查每个字的书写要求。灰色选写字由系统给出。'}
      样题复现表示至少两份练习中出现过这个词。
    </StickerCard>
    {groups.map(([name, list], i) => <section key={name} id={'word-list-' + i} className="scroll-mt-20">
      <div className="flex break-after-avoid items-center gap-2 border-y-2 border-kid-line bg-orange-50 px-2 py-2">
        <h3 className="flex-1 text-lg font-bold">{name} · {list.length}</h3>
        <Button size="2" color="orange" variant="soft" className="print:hidden!" onClick={() => practice(list)}>练这组</Button>
      </div>
      {Array.from(new Set(list.map(item => item.unit))).sort().map(unit =>
        <div key={unit} className="py-2">
          <h4 className="break-after-avoid text-sm font-bold text-teal-800">第 {unit} 单元</h4>
          <ul className={'grid gap-x-3 ' + (name.includes('补字') || name.includes('读音') ?
            'sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 print:grid-cols-4')}>
            {list.filter(item => item.unit === unit).map(item => <Term key={item.id} item={item} masked={masked} inspect={inspect} />)}
          </ul>
        </div>)}
    </section>)}
    <AppDialog title="这个词怎么写" presentation="bottom-drawer" compactBottomDrawer open={!!detail}
      returnFocusRef={returnFocus} onOpenChange={open => { if (!open) setDetail(undefined) }}>
      {detail && <div className="mx-auto max-w-lg space-y-3 pb-4">
        <ScopeLookup word={detail.title} />
        <p className="leading-7">{detail.study}</p>
        <p className="text-sm text-text-secondary">{detail.source}</p>
      </div>}
    </AppDialog>
    {!!coverage.length && <section id="word-coverage" className="scroll-mt-20">
      <h3 className="break-after-avoid border-y-2 border-kid-line bg-orange-50 p-2 text-lg font-bold">逐字查组词 · {coverage.length} 字</h3>
      <ul className="divide-y divide-kid-line">{coverage.map(row => <Examples key={row.char} row={row} masked={masked} />)}</ul>
    </section>}
  </div>
}
