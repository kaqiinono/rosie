import { notFound, redirect } from 'next/navigation'

export default async function FinalReviewRoute({ params }: { params: Promise<{ bookSlug: string }> }) {
  if ((await params).bookSlug !== 'g2a') notFound()
  redirect('/chinese/g2a/special?view=summary')
}
