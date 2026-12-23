import { notFound, redirect } from 'next/navigation'

export default async function FinalReviewRoute({ params, searchParams }: {
  params: Promise<{ bookSlug: string }>
  searchParams: Promise<{ topic?: string | string[] }>
}) {
  if ((await params).bookSlug !== 'g2a') notFound()
  if ((await searchParams).topic === 'picture-writing') redirect('/chinese/g2a/special?topic=picture-writing')
  redirect('/chinese/g2a/special?view=summary')
}
