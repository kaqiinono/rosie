'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { sanitizeProblemText, sanitizeRichHtml } from './rich-text'

type Props = { html: string; className?: string; as?: 'div' | 'span' } & (
  | { format: 'problem'; imageBucket?: never }
  | { format: 'note'; imageBucket: string }
)

const subscribe = () => () => {}
const client = () => true
const server = () => false

/** The single display boundary for persisted HTML. Ordinary UI content stays in JSX. */
export function RichText({ as: Tag = 'div', html, className, format, imageBucket }: Props) {
  const ready = useSyncExternalStore(subscribe, client, server)
  const clean = useMemo(() => {
    if (!ready) return ''
    return format === 'note' ? sanitizeRichHtml(html, imageBucket) : sanitizeProblemText(html)
  }, [ready, format, html, imageBucket])
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: clean }} />
}
