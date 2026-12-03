import { notFound } from 'next/navigation'
import { worksheetTopic, loadWorksheetLesson } from '@rosie/math-content/utils/g2/worksheets/catalog'
import { lessonMenu, readSettings } from '@rosie/math-content/utils/g2/worksheets/model'
import WorksheetSettingsForm from './WorksheetSettingsForm'
import { optionQuery, type PageQuery } from './query'

export default async function Page({ params, searchParams }: {
  params: Promise<{ topic: string }>; searchParams: Promise<PageQuery>
}) {
  const { topic } = await params
  const address = worksheetTopic(topic)
  if (!address) notFound()
  const { grade, seq } = address
  const menu = lessonMenu(await loadWorksheetLesson(seq, grade))
  const options = optionQuery(await searchParams)
  let initial
  try {
    initial = readSettings(menu, new URLSearchParams(options))
  } catch {
    initial = readSettings(menu, new URLSearchParams())
  }
  return <WorksheetSettingsForm key={topic + options} topic={topic} menu={menu} initial={initial} />
}
