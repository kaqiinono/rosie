import type { Metadata } from 'next'
import WorkbookPreview from '@/components/workbook-preview/WorkbookPreview'

export const metadata: Metadata = { title: '果果的期末练习册 · Rosie' }

export default function WorkbookPage() {
  return <WorkbookPreview />
}
