import { notFound } from 'next/navigation'
import TheaterPlayer from '@/components/theater/TheaterPlayer'
import { validTheaterId } from '@/lib/theater/types'

export default async function Page({ params, searchParams }: {
  params: Promise<{ filmId: string }>
  searchParams: Promise<{ at?: string | string[] }>
}) {
  const [{ filmId }, { at }] = await Promise.all([params, searchParams])
  if (!validTheaterId(filmId)) notFound()
  const position = typeof at === 'string' && /^\d{1,8}$/.test(at) ? Number(at) : undefined
  const initialPositionMs = position !== undefined && position <= 86_400_000 ? position : undefined
  return <TheaterPlayer filmId={filmId} initialPositionMs={initialPositionMs} />
}
