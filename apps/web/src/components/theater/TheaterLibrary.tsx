'use client'

import { useEffect, useState } from 'react'
import { useAuth, supabase } from '@rosie/core'
import { LoadingOverlay, NavigationLink, PageBreadcrumb, StickerCard } from '@rosie/ui'
import { Badge, Button, Flex, Heading, Text } from '@rosie/ui/themes'
import { requestTheater } from '@/lib/theater/client'
import { theaterTime } from '@/lib/theater/subtitle-timeline'
import { theaterLanguageLabel, type TheaterCollection, type TheaterEpisode, type TheaterFilm, type TheaterShelf } from '@/lib/theater/types'

type LibraryData = (TheaterShelf | TheaterCollection) & { progress: Record<string, number> }

export default function TheaterLibrary({ collectionSlug }: { collectionSlug?: string }) {
  const { user } = useAuth()
  return user ? <Library key={user.id + ':' + (collectionSlug ?? '')} userId={user.id} collectionSlug={collectionSlug} /> : null
}

function FilmCard({ film, position, episodeNumber }: { film: TheaterFilm; position: number; episodeNumber?: number }) {
  return (
    <StickerCard asChild interactive>
      <NavigationLink href={'/english/theater/' + film.id} className="block focus-visible:outline-2">
        <Flex direction="column" gap="2">
          <Heading as="h2" size="4" className="break-words">
            {episodeNumber === undefined ? film.title : '第 ' + episodeNumber + ' 集'}
          </Heading>
          <Flex gap="2" wrap="wrap">
            {film.languages.map(language => <Badge key={language}>{theaterLanguageLabel[language]}字幕</Badge>)}
          </Flex>
          <Text size="2" color="gray">{position > 0 ? '继续观看 · ' + theaterTime(position) : '开始观看'}</Text>
        </Flex>
      </NavigationLink>
    </StickerCard>
  )
}

function Library({ userId, collectionSlug }: { userId: string; collectionSlug?: string }) {
  const [data, setData] = useState<LibraryData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [seasonId, setSeasonId] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const options = { signal: controller.signal }
        const library = collectionSlug
          ? await requestTheater<TheaterCollection>(userId, '/api/theater?collection=' + encodeURIComponent(collectionSlug), options)
          : await requestTheater<TheaterShelf>(userId, '/api/theater?shelf=1', options)
        const hasFilms = 'films' in library ? library.films.length > 0 : library.seasons.length > 0
        const result = hasFilms
          ? await supabase.from('theater_progress').select('film_id,position_ms').eq('user_id', userId)
            .abortSignal(controller.signal)
          : { data: [], error: null }
        if (controller.signal.aborted) return
        setData({ ...library, progress: Object.fromEntries(
          (result.data ?? []).map(item => [item.film_id, item.position_ms]),
        ) })
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : '暂时无法打开片库。')
      }
    }
    void load()
    return () => controller.abort()
  }, [attempt, collectionSlug, userId])

  const collection = data && 'seasons' in data ? data : null
  const shelf = data && 'films' in data ? data : null
  const season = collection?.seasons.find(item => item.id === seasonId) ?? collection?.seasons[0]
  const films: (TheaterFilm | TheaterEpisode)[] = shelf?.films ?? season?.episodes ?? []

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-[1040px] flex-col gap-4 px-4 pb-8 pt-14 sm:px-6">
      <PageBreadcrumb variant="inline" />
      <Heading as="h1" size="7">{collection?.title ?? (collectionSlug ? '合集' : '电影剧场')}</Heading>
      {!data && !error && <div className="relative flex min-h-48 flex-1 flex-col"><LoadingOverlay visible placement="content" /></div>}
      {error && <StickerCard><Flex gap="3" align="center" wrap="wrap">
        <Text role="alert">{error}</Text>
        <Button onClick={() => { setError(''); setAttempt(value => value + 1) }}>重新读取</Button>
      </Flex></StickerCard>}
      {shelf && !shelf.films.length && !shelf.collections.length &&
        <StickerCard><Text>片库暂时没有影片，家长上架后会出现在这里。</Text></StickerCard>}
      {collection && <Flex gap="2" wrap="wrap" role="group" aria-label="选择季">
        {collection.seasons.map(item =>
          <Button key={item.id} variant={season?.id === item.id ? 'solid' : 'soft'}
            aria-pressed={season?.id === item.id} onClick={() => setSeasonId(item.id)}>
            {item.title}
          </Button>,
        )}
      </Flex>}
      {data && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shelf?.collections.map(item => (
          <StickerCard key={item.slug} asChild interactive>
            <NavigationLink href={'/english/theater/collections/' + item.slug} className="block focus-visible:outline-2">
              <Flex direction="column" gap="2">
                <Heading as="h2" size="4" className="break-words">{item.title}</Heading>
                <Text size="2" color="gray">{item.episodeCount} 集</Text>
              </Flex>
            </NavigationLink>
          </StickerCard>
        ))}
        {films.map(film => (
          <FilmCard key={film.id} film={film} position={data.progress[film.id] ?? 0}
            episodeNumber={'episodeNumber' in film ? film.episodeNumber : undefined} />
        ))}
      </div>}
    </main>
  )
}
