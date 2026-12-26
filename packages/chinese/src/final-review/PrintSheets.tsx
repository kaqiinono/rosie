import { firstPanelHint, laterPanelHint } from './picture-writing'
import { QuizBlankText } from '../components/chars/QuizBlankSentence'
import { Handbook } from './Handbook'
import { PrintedStoryAnswers, PrintedStoryImage, PrintingStories } from './HandbookRows'
import { WordHandbook } from './WordHandbook'
import { sectionKeys, sectionOf, sections } from './sections'
import type { ReviewItem } from './types'
import type { WordCoverage } from './wordBank'

export type SheetKind = '全册知识总结' | '当前专项' | '拼音写词空白卷' | '生字组词表' | '多音字表' | '错题复习单'

type Props = {
  items: ReviewItem[]
  weak: ReviewItem[]
  coverage: WordCoverage[]
  kind: SheetKind
}

const printOnly = () => undefined

function StudySheets({ items, coverage, kind }: Omit<Props, 'weak'>) {
  const list = kind === '多音字表'
    ? items.filter(item => item.topic === 'polyphone' && item.group !== '轻声、儿化和易错音')
    : items
  if (!list.length) return <p>所选范围内没有复习内容。</p>
  return <div>{sectionKeys.map(key => {
    const rows = list.filter(item => sectionOf(item.topic) === key)
    if (!rows.length) return null
    return <section key={key} className="break-before-page first:break-before-auto">
      <h2 className="mb-2 break-after-avoid text-xl font-bold">
        {kind === '多音字表' ? '按词义读准字音' : sections[key][0]} · {rows.length} 项
      </h2>
      {key === 'words'
        ? <WordHandbook items={rows} coverage={coverage} masked={false} practice={printOnly} />
        : <PrintingStories.Provider value={true}>
            <Handbook section={key} items={rows} masked={false} practice={printOnly} />
          </PrintingStories.Provider>}
    </section>
  })}</div>
}

function LetterExamples({ coverage }: Pick<Props, 'coverage'>) {
  const units = [...new Set(coverage.map(row => row.unit))]
  return <>
    <p className="mb-3">共 {coverage.length} 字。按课内读音认字，再读右边的词。标有“补字”的例子只要求写出字头。</p>
    {units.map(unit => <section key={unit} className="mb-3">
      <h2 className="break-after-avoid border-y-2 border-kid-line py-1 text-lg font-bold">第 {unit} 单元</h2>
      <ul className="grid grid-cols-2 gap-x-5">
        {coverage.filter(row => row.unit === unit).map(row =>
          <li key={row.char} className="grid break-inside-avoid grid-cols-[1.5rem_3.5rem_1fr] items-baseline gap-1 border-b border-dotted border-kid-line py-1">
            <strong className="text-xl">{row.char}</strong>
            <span>{row.pinyin}</span>
            <span>{row.words.join('、') || (row.example ? '补字 · ' + row.example : '待核对')}</span>
          </li>)}
      </ul>
    </section>)}
  </>
}

function WritingGrid({ item }: { item: ReviewItem }) {
  // 补字只留一个格。错题中若有每日练选练，按原词的字位保留给字。
  const letters = [...(item.dailySyllables ? item.title : item.answer)]
  return <div className="mt-1 flex flex-wrap gap-1">
    {letters.map((char, i) => <svg key={i} className="size-[12mm]" viewBox="0 0 48 48" aria-hidden="true">
      <rect x=".5" y=".5" width="47" height="47" fill="none" stroke="currentColor" />
      <path d="M1 24H47 M24 1V47" stroke="currentColor" strokeOpacity=".4" strokeDasharray="2 2" />
      {item.dailySyllables && item.outside?.includes(char) &&
        <text x="24" y="35" textAnchor="middle" fontSize="32" fill="currentColor">{char}</text>}
    </svg>)}
  </div>
}

function Dictation({ items }: Pick<Props, 'items'>) {
  const words = items.filter(item => item.topic === 'words' && item.group === '课本词语表' && !item.outside)
  const blanks = items.filter(item => item.topic === 'words' && item.group === '补字练习')
  if (!words.length && !blanks.length) return <p>所选范围内没有课本词语或补字练习。</p>
  return <>
    <p className="mb-3">整词 {words.length} 题，补字 {blanks.length} 题。读句子，看拼音，每格写一个字。补字题只写括号里的字。</p>
    {[words, blanks].map((list, part) => {
      const units = [...new Set(list.map(item => item.unit))].sort((a, b) => a - b)
      return units.map(unit => {
        const rows = list.filter(item => item.unit === unit)
        return <table key={part + '-' + unit} className="mb-3 w-full table-fixed border-collapse text-left">
          <thead>
            <tr><th colSpan={2} className="break-after-avoid border-y-2 border-kid-line py-1 text-base">
              第 {unit} 单元 · {part ? '看拼音补一个字' : '看拼音写词语'} · {rows.length} 题
            </th></tr>
          </thead>
          <tbody>{Array.from({ length: Math.ceil(rows.length / 2) }, (_, i) =>
            <tr key={i} className="break-inside-avoid border-b border-dotted border-kid-line">
              {rows.slice(i * 2, i * 2 + 2).map((item, j) =>
                <td key={item.id} className="py-2 pr-3 align-bottom">
                  <div className="flex items-baseline gap-1">
                    <span className="shrink-0 text-sm tabular-nums">{i * 2 + j + 1}.</span>
                    <div>
                      <p className="text-base leading-6">{item.prompt.split(/(（[^（）]+）)/).map((part, k) =>
                        k % 2 ? <strong key={k} className="whitespace-nowrap">{part}</strong> : part)}</p>
                      <WritingGrid item={item} />
                    </div>
                  </div>
                </td>)}
            </tr>)}</tbody>
        </table>
      })
    })}
  </>
}

function Corrections({ weak }: Pick<Props, 'weak'>) {
  if (!weak.length) return <p>所选范围内没有需要再练的题。</p>
  const rows = sectionKeys.flatMap(key => weak.filter(item => sectionOf(item.topic) === key))
  return <>
    <p className="mb-3">共 {rows.length} 题。先独立订正，再看后面的参考答案。口头题可以说给家人听。</p>
    {rows.map((item, i) => {
      const firstPassage = item.passage && item.passage !== rows[i - 1]?.passage
      const context = item.topic === 'reading' ? item.group
        : item.topic === 'text' || item.topic === 'expression' ? item.title : ''
      const choices = item.choices ?? []
      const start = choices.length ? (i + 1) % choices.length : 0
      return <section key={item.id} className="mb-4 break-inside-avoid">
        <h2 className="text-base font-bold">
          {i + 1}. {sections[sectionOf(item.topic)][0]} · 第 {item.unit} 单元{context && ' · ' + context}
        </h2>
        {firstPassage && <p className="mb-2 whitespace-pre-wrap">{item.passage}</p>}
        {item.story && <PrintedStoryImage story={item.story} />}
        <p className="whitespace-pre-line"><QuizBlankText display={item.prompt} /></p>
        {item.story && <>
          <p>第一幅　{firstPanelHint}　后三幅　{laterPanelHint(item.story)}</p>
          <p>四字词语　{item.study}　　动作词　{item.tip}</p>
        </>}
        {!!choices.length && <ol className="flex flex-wrap gap-x-4">
          {[...choices.slice(start), ...choices.slice(0, start)].map((choice, j) =>
            <li key={choice}>{String.fromCharCode(65 + j)}. {choice}</li>)}
        </ol>}
        {item.ink && <WritingGrid item={item} />}
        {item.story ? <>
          <p>写成一个自然段　开头空两格，标点也占格。</p>
          <div className="grid w-[162mm] grid-cols-[repeat(18,1fr)] border-t border-l border-current">
            {Array.from({ length: 18 * 8 }, (_, j) => <span key={j} className="h-[9mm] border-r border-b border-current" />)}
          </div>
        </> : Array.from({ length: item.write ? 4 : 1 }, (_, j) =>
          <div key={j} className="h-[9mm] border-b border-current" />)}
      </section>
    })}
    <h2 className="break-before-page border-b-2 border-current pb-2 text-xl font-bold">错题核对 · 参考答案</h2>
    <ol className="divide-y divide-kid-line">{rows.map((item, i) =>
      <li key={item.id} className="break-inside-avoid py-2">
        {item.story ? <>
          <p className="font-bold">{i + 1}. {item.title}</p>
          <PrintedStoryAnswers story={item.story} />
        </> : <>
          <p className="font-bold whitespace-pre-wrap">{i + 1}. {item.spelling ? item.title + '　' + item.spelling.readings.join(' ') : item.answer}</p>
          {!item.spelling && !item.answer.includes(item.study) && <p className="whitespace-pre-line">{item.study}</p>}
          <p className="text-text-secondary">{item.tip}</p>
        </>}
      </li>)}</ol>
  </>
}

export function PrintSheets({ items, weak, coverage, kind }: Props) {
  return <article className="mx-auto w-full max-w-[180mm] text-sm leading-6 text-black">
    <header className="mb-3 flex break-after-avoid items-end justify-between gap-3 border-b-2 border-current pb-2">
      <div>
        <p>统编语文 · 二年级上册 · 期末复习</p>
        <h1 className="text-2xl font-bold">{kind}</h1>
      </div>
      <p>姓名 __________　日期 __________</p>
    </header>
    {kind === '拼音写词空白卷' ? <Dictation items={items} />
      : kind === '错题复习单' ? <Corrections weak={weak} />
      : kind === '生字组词表' ? <LetterExamples coverage={coverage} />
      : <StudySheets kind={kind} items={items} coverage={coverage} />}
  </article>
}
