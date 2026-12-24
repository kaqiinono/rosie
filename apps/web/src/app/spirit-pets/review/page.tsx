import { ActivitySession } from '@/components/spirit-pets/ActivitySession'

export default async function ReviewPage({ searchParams }: {
  searchParams: Promise<{ id?: string; subject?: string; target?: string }>
}) {
  const { id, subject, target } = await searchParams
  return <ActivitySession mode="review" id={id} subject={subject} target={target} />
}
