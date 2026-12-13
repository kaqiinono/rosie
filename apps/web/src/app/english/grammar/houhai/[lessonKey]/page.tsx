import { HouhaiGrammarPage } from '@rosie/english'

export default async function HouhaiLessonRoute({
  params,
}: {
  params: Promise<{ lessonKey: string }>
}) {
  const { lessonKey } = await params
  return <HouhaiGrammarPage key={lessonKey} lessonKey={lessonKey} />
}
