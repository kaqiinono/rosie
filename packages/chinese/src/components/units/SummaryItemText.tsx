import { Badge } from '@rosie/ui/themes'
import type { StudentItem } from '../../utils/student-unit-summary'

export default function ItemText({ row }: { row: StudentItem }) {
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
