import { NavigationLink, StickerCard } from '@rosie/ui'
import { Heading } from '@rosie/ui/themes'
import { theaterTime } from '@/lib/theater/subtitle-timeline'
import { theaterLanguageLabel, type TheaterCollectionSummary, type TheaterFilm } from '@/lib/theater/types'
import styles from './TheaterShelfCards.module.css'

function Cassette() {
  return (
    <svg aria-hidden="true" viewBox="0 0 72 52" className={styles.cassette} fill="none">
      <g stroke="#69392d" strokeWidth="2.5" strokeLinejoin="round">
        <rect x="3" y="5" width="66" height="43" rx="6" fill="#e9aa65" />
        <rect x="9" y="11" width="54" height="23" rx="5" fill="#fff4d5" />
        <path d="M19 24h34" />
        <g fill="#fff4d5">
          <circle cx="20" cy="23" r="7" /><circle cx="52" cy="23" r="7" />
        </g>
        <path d="M17 23h6m-3-3v6m29-3h6m-3-3v6" strokeWidth="2" />
        <path d="m16 47 4-8h32l4 8" />
      </g>
    </svg>
  )
}

export function CollectionBox({ collection }: { collection: TheaterCollectionSummary }) {
  return (
    <div className={styles.stack}>
      <StickerCard asChild interactive tone="warning" size="sm" elevation="sm" radius="md">
        <NavigationLink href={'/english/theater/collections/' + encodeURIComponent(collection.slug)} className={styles.box}>
          <Cassette />
          <div className={styles.boxLabel}>
            <Heading as="h4" size="4" className={styles.title}>{collection.title}</Heading>
            <span className={styles.meta}>合集 · {collection.episodeCount} {collection.kind === 'film_series' ? '部' : '集'}</span>
          </div>
          <span className={styles.chevron} aria-hidden="true">›</span>
        </NavigationLink>
      </StickerCard>
    </div>
  )
}

const editions = ['reel', 'popcorn', 'clapper'] as const

function CoverArt({ edition }: { edition: typeof editions[number] }) {
  return (
    <svg viewBox="0 0 140 96" aria-hidden="true" className={styles.art}>
      <path d="m19 17 2 6 6 2-6 2-2 6-2-6-6-2 6-2Zm102 41 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="var(--poster-accent)" />
      <g stroke="var(--poster-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {edition === 'reel' && <>
          <path d="M80 71q16 14 29 0l8 5q-16 22-42 4" fill="var(--poster-paper)" />
          <circle cx="66" cy="47" r="32" fill="var(--poster-paper)" />
          <g fill="var(--poster-accent)">
            <circle cx="66" cy="30" r="7" /><circle cx="82" cy="43" r="7" />
            <circle cx="76" cy="61" r="7" /><circle cx="56" cy="61" r="7" /><circle cx="50" cy="43" r="7" />
          </g>
          <circle cx="66" cy="47" r="3" fill="var(--poster-ink)" />
        </>}
        {edition === 'popcorn' && <g transform="rotate(7 70 48)">
          <path d="M45 43q-8-9 1-15-3-12 9-11 4-10 12-4 10-11 16 0 12-3 12 10 12 1 8 13l-5 9Z" fill="var(--poster-accent)" />
          <path d="m43 36 10 45h34l11-45-8 4-8-4-9 4-9-4-10 4Z" fill="var(--poster-paper)" />
          <path d="m54 40 8 38m11-38-1 38m17-38-9 38" stroke="var(--poster-base)" strokeWidth="5" />
        </g>}
        {edition === 'clapper' && <g transform="rotate(-8 70 47)">
          <rect x="37" y="39" width="65" height="39" rx="4" fill="var(--poster-paper)" />
          <path d="m36 31 60-15 3 12-60 15Z" fill="var(--poster-accent)" />
          <path d="m47 29 9 8m7-12 9 8m7-12 9 8" />
          <path d="M47 52h45m-45 8h29m-29 8h20" />
        </g>}
      </g>
    </svg>
  )
}

export function FilmPoster({ film, position }: { film: TheaterFilm; position: number }) {
  const edition = editions[Array.from(film.id).reduce((sum, char) => sum + char.charCodeAt(0), 0) % editions.length]
  return (
    <StickerCard asChild interactive tone="paper" size="none" radius="md" elevation="sm">
      <NavigationLink href={'/english/theater/' + film.id} className={styles.poster}>
        <div className={styles.cover} data-edition={edition} aria-hidden="true">
          <CoverArt edition={edition} />
        </div>
        <div className={styles.caption}>
          <Heading as="h4" size="3" className={styles.title}>{film.title}</Heading>
          {film.languages.length > 0 && <span className={styles.meta}>
            {film.languages.map(language => theaterLanguageLabel[language]).join(' / ')}字幕
          </span>}
          {position > 0 && <span className={styles.progress}>看到 {theaterTime(position)}</span>}
        </div>
      </NavigationLink>
    </StickerCard>
  )
}
