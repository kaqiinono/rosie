import type { ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { PageBreadcrumb, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { theaterTime } from '@/lib/theater/subtitle-timeline'
import type { TheaterShelf } from '@/lib/theater/types'
import { CollectionBox, FilmPoster } from './TheaterShelfCards'
import styles from './TheaterHome.module.css'

function ResumeTicket({ resume }: { resume: NonNullable<TheaterShelf['resume']> }) {
  return (
    <section aria-labelledby="resume-title">
      <h2 id="resume-title" className={styles.sectionTitle}>继续观看</h2>
      <StickerCard asChild interactive tone="warning" size="none" elevation="lg">
        <Link href={'/english/theater/' + resume.filmId} prefetch={false}
          className={styles.ticket} aria-label={'继续观看 ' + resume.title + ' ' + (resume.episodeLabel ?? '') + '，上次看到 ' + theaterTime(resume.positionMs)}>
          <div className={styles.ticketFace}>
            <span className={styles.ticketOverline} aria-hidden="true">ROSIE CINEMA · 续看票</span>
            <div className={styles.feature}>
              <h3>{resume.title}</h3>
              {resume.episodeLabel && <p>{resume.episodeLabel}</p>}
            </div>
            <span className={styles.time}>上次看到 <b>{theaterTime(resume.positionMs)}</b></span>
          </div>
          <div className={styles.stub} aria-hidden="true">
            <span className={styles.play}>▶</span>
            <span className={styles.stubPrint}>ADMIT ONE</span>
          </div>
        </Link>
      </StickerCard>
    </section>
  )
}

export default function TheaterHome({ shelf, children }: { shelf: TheaterShelf | null; children: ReactNode }) {
  const collectionCount = shelf?.collections.length ?? 0
  const filmCount = shelf?.films.length ?? 0
  return (
    <main className={styles.home}>
      <PageBreadcrumb variant="inline" />
      <header className={styles.masthead}>
        <div>
          <span aria-hidden="true" className={styles.eyebrow}>ROSIE CINEMA</span>
          <h1>Rosie 的小影院</h1>
          {(collectionCount > 0 || filmCount > 0) && (
            <nav aria-label="片库入口" className={styles.shortcuts}>
              {collectionCount > 0 && <Button asChild size="2" variant="soft" color="amber"><a href="#cinema-collections">看合集 <span aria-hidden="true">↓</span></a></Button>}
              {filmCount > 0 && <Button asChild size="2" variant="soft" color="crimson"><a href="#cinema-films">挑单片 <span aria-hidden="true">↓</span></a></Button>}
            </nav>
          )}
        </div>
        <Image className={styles.projector} src="/theater/cinema-projector.svg" alt="" width={220} height={122} unoptimized />
      </header>
      {children}
      {shelf && (collectionCount > 0 || filmCount > 0 ? (
        <div className={shelf.resume ? styles.withResume : undefined}>
          {shelf.resume && <ResumeTicket resume={shelf.resume} />}
          <section aria-labelledby="shelf-title" className={styles.library}>
            <h2 id="shelf-title" className={styles.sectionTitle}>放映片库</h2>
            {collectionCount > 0 && <section aria-labelledby="cinema-collections">
              <h3 id="cinema-collections" tabIndex={-1} className={styles.shelfTitle}>
                合集 <Badge color="amber" radius="full">{collectionCount} 套</Badge>
              </h3>
              <div className={styles.boxes}>
                {shelf.collections.map(collection => <CollectionBox key={collection.slug} collection={collection} />)}
              </div>
            </section>}
            {filmCount > 0 && <section aria-labelledby="cinema-films">
              <h3 id="cinema-films" tabIndex={-1} className={styles.shelfTitle}>
                单片 <Badge color="crimson" radius="full">{filmCount} 部</Badge>
              </h3>
              <div className={styles.posters}>
                {shelf.films.map(film => <FilmPoster key={film.id} film={film} position={shelf.positions[film.id] ?? 0} />)}
              </div>
            </section>}
          </section>
        </div>
      ) : (
        <StickerCard tone="paper"><p>片库暂时没有影片，家长上架后会出现在这里。</p></StickerCard>
      ))}
    </main>
  )
}
