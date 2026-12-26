import type { ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import type { ReadingLayout } from './examAttemptParts'
import { useExamImageFocus } from './ExamImageFocusContext'

export function ExamReadingColumns({ layout, material, children }: {
  layout?: ReadingLayout
  material: ReactNode
  children: ReactNode
}) {
  const { expanded } = useExamImageFocus()
  if (!layout || expanded) return <>{material}{children}</>
  if (layout.kind === 'message') {
    return <StickerCard as="section" size="sm" variant="soft" aria-label={`第 ${layout.number} 题`} className="@container">
      <div className="grid items-center gap-2 @[42rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @[42rem]:gap-4">
        <div className="flex min-w-0 items-start gap-2 max-sm:relative max-sm:pt-2">
          <span className="flex max-sm:absolute max-sm:-top-2 max-sm:left-1 max-sm:z-10">
            <Badge variant="solid" size="3" radius="full">{layout.number}</Badge>
          </span>
          <div className="min-w-0 flex-1">{material}</div>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </StickerCard>
  }
  return <div className="@container">
    <div className="grid items-start gap-4 @[52rem]:grid-cols-2">
      <div className="min-w-0 @[52rem]:sticky @[52rem]:top-[calc(4.5rem+var(--app-top-inset,0px))] @[52rem]:max-h-[calc(100dvh-6rem-var(--app-top-inset,0px))] @[52rem]:overflow-y-auto">
        {material}
      </div>
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
    </div>
  </div>
}
