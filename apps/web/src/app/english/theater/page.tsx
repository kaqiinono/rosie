import type { Metadata } from 'next'
import TheaterHome from '@/components/theater/TheaterHome'

export const metadata: Metadata = { title: 'Rosie 的小影院' }

export default function Page() {
  return <TheaterHome />
}
