import type { Book } from '@rosie/workbook'

const covers:Record<string,[string,string]>={
  'g2a-cn':['#ff9580','文'],
  'g2a-cn-special':['#ffc260','拼'],
  'g2a-cn-confusables':['#f58ba5','字'],
  'g2a-cn-unit-words':['#9ad5a8','词'],
  'g2a-cn-reading':['#94c9f9','读'],
  'g2a-cn-strokes':['#cfabf1','笔'],
  'g2a-cn-accumulation':['#ffb58e','诗'],
  'g2a-math':['#8ab9ff','×'],
  'g2a-sprint':['#ffd464','15'],
  'g2a-math-review':['#69cfc4','✓'],
}

export function WorkbookIcon({book,size=34}:{book?:Book;size?:number}) {
  const [cover,glyph]=book?covers[book.id]??(book.subject==='数学'?covers['g2a-math']:covers['g2a-cn']):['#f9bb48','★']
  return <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden
    className="shrink-0" stroke="#493b36" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
    <g transform="rotate(-7 32 32)">
      <path d="M8 13q0-8 8-8h37v52H16q-8 0-8-8Z" fill={cover}/>
      <path d="M16 6v41" fill="none"/>
      <path d="M53 46H15c-9 0-9 11 0 11h38Z" fill="#fff2d7"/>
      <path d="M17 51h27" stroke="#cb9e75" strokeWidth="1.8"/>
      <path d="M36 48h10v13l-5-3-5 3Z" fill="#ff726d" strokeWidth="2"/>
      <rect x="21" y="12" width="27" height="26" rx="7" fill="#fffcf1" strokeWidth="1.8"/>
      <text x="34.5" y="32" fontSize={glyph==='×'?27:20} fontWeight="bold" textAnchor="middle" fill="#493b36" stroke="none">{glyph}</text>
    </g>
  </svg>
}
