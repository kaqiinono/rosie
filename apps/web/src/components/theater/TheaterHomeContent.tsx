import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowIcon, List, Play, Star, StickerCard, Timer } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { theaterTime } from '@/lib/theater/subtitle-timeline'
import { theaterLanguageLabel, type TheaterCollectionSummary, type TheaterFilm, type TheaterShelf } from '@/lib/theater/types'

export type TheaterResume = { id: string; title: string; positionMs: number; detail?: string }

type Props = {
  shelf: Pick<TheaterShelf, 'films' | 'collections'> | null
  resume?: TheaterResume | null
  positions?: Record<string, number>
  progressFeedback?: ReactNode
  children?: ReactNode
}

const theaterPath = '/english/theater/'
const focusOutline = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#693860]'

export function TheaterHomeContent({ shelf, resume, positions, progressFeedback, children }: Props) {
  const hasTitles = shelf && (shelf.collections.length > 0 || shelf.films.length > 0)

  return (
    <div className="flex flex-1 flex-col gap-5 text-[#342137] sm:gap-7">
      <div className="flex items-center gap-3 sm:gap-4">
        <Image src="/home-stickers/movie.webp" alt="" width={64} height={64} unoptimized className="size-12 sm:size-16" />
        <h2 className="text-[clamp(1.625rem,6.6vw,3rem)] leading-tight font-black tracking-tight">Rosie 的小影院</h2>
      </div>

      {children}
      {shelf && !hasTitles && (
        <StickerCard as="section" tone="peach">
          <h3 className="text-lg font-extrabold">片库暂时没有影片</h3>
          <p className="mt-1 text-sm text-[#62475e]">家长上架后会出现在这里。</p>
        </StickerCard>
      )}

      {shelf && hasTitles && (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-9 xl:gap-12">
          <div className="grid min-w-0 gap-4">
            <nav aria-label="片库入口" className="flex gap-3 lg:hidden">
              {shelf.collections.length > 0 && (
                <LibraryShortcut href="#theater-collections" label="合集" count={shelf.collections.length + ' 套'} collection />
              )}
              {shelf.films.length > 0 && (
                <LibraryShortcut href="#theater-films" label="单片" count={shelf.films.length + ' 部'} />
              )}
            </nav>
            {resume ? <ScreeningCard resume={resume} /> : progressFeedback ?? <ScreeningCard />}
          </div>

          <section id="theater-library" aria-labelledby="theater-library-title" tabIndex={-1}
            className="grid min-w-0 scroll-mt-20 gap-5 lg:gap-6">
            <h3 id="theater-library-title" className="text-2xl leading-tight font-black sm:text-3xl">片库</h3>
            {shelf.collections.length > 0 && (
              <section id="theater-collections" aria-labelledby="theater-collections-title" tabIndex={-1}
                className="grid scroll-mt-20 gap-3">
                <h4 id="theater-collections-title" className="text-base font-extrabold sm:text-lg">合集</h4>
                <ul className="grid grid-cols-2 gap-3 sm:gap-4">
                  {shelf.collections.map(item => <li key={item.slug} className="min-w-0"><CollectionCard item={item} /></li>)}
                </ul>
              </section>
            )}
            {shelf.films.length > 0 && (
              <section id="theater-films" aria-labelledby="theater-films-title" tabIndex={-1} className="grid scroll-mt-20 gap-3">
                <h4 id="theater-films-title" className="text-base font-extrabold sm:text-lg">单片</h4>
                <ul className="grid gap-2.5 sm:grid-cols-2">
                  {shelf.films.map(film => <li key={film.id} className="min-w-0">
                    <FilmTicket film={film} position={positions?.[film.id]} />
                  </li>)}
                </ul>
              </section>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function LibraryShortcut({ href, label, count, collection = false }: {
  href: string; label: string; count: string; collection?: boolean
}) {
  return (
    <StickerCard asChild interactive tone={collection ? 'violet' : 'peach'} size="sm" radius="md" elevation="sm" className="min-w-0 flex-1">
      <a href={href} className={'flex min-h-12 flex-wrap items-center gap-x-2 gap-y-0.5 ' + focusOutline}>
        {collection ? <List size={17} aria-hidden /> : <Play size={16} fill="currentColor" aria-hidden />}
        <span className="font-extrabold">{label}</span>
        <span className="ml-auto text-xs font-semibold text-[#62475e]">{count}</span>
      </a>
    </StickerCard>
  )
}

function ScreeningCard({ resume }: { resume?: TheaterResume }) {
  return (
    <StickerCard as="section" tone="paper" size="none" elevation="lg"
      aria-label={resume ? '继续观看' : '放映厅'}
      className={'overflow-hidden ' + (resume ? '' : 'hidden lg:block')}>
      <div className="relative isolate grid min-h-44 items-center overflow-hidden bg-[#36223c] px-4 py-4 text-[#fff5e8] sm:px-6 lg:min-h-72 lg:px-7 lg:py-6">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-[43%] overflow-hidden">
          <div className="absolute inset-x-[6%] inset-y-[9%] rounded-t-full border-[7px] border-[#79466d] bg-[#523050]" />
          <div className="absolute top-0 right-0 h-full w-[12%] bg-[#573050]" />
          <Star size={17} fill="currentColor" className="absolute top-[14%] left-[14%] text-[#ffd68a]" />
          <Star size={13} fill="currentColor" className="absolute right-[14%] bottom-[26%] text-[#ffb5ac]" />
          <Image src="/theater-home/rosie.webp" alt="" width={416} height={356} unoptimized
            className="absolute right-[3%] bottom-[7%] h-[86%] w-[94%] object-contain object-bottom" />
        </div>
        <div className="grid w-[62%] min-w-0 justify-items-start gap-2.5 lg:gap-3">
          {resume ? (
            <>
              <p className="flex items-center gap-1.5 text-xs font-bold text-[#ffd68a] sm:text-sm">
                <Timer size={16} aria-hidden />继续观看
              </p>
              <div className="min-w-0 max-w-full">
                <h3 className="text-[clamp(1.125rem,4.7vw,2.125rem)] leading-tight font-black [overflow-wrap:anywhere]">{resume.title}</h3>
                {resume.detail && <p className="mt-1 text-xs leading-snug font-semibold text-[#f4d8e9] sm:text-sm">{resume.detail}</p>}
              </div>
              <p className="text-xs text-[#f4d8e9] tabular-nums sm:text-sm">上次看到 {theaterTime(resume.positionMs)}</p>
              <Button asChild size="3" color="amber" variant="solid" radius="full">
                <Link href={theaterPath + resume.id} prefetch={false}>
                <Play size={15} fill="currentColor" aria-hidden />接着看
                </Link>
              </Button>
            </>
          ) : (
            <Button asChild size="3" color="amber" variant="solid" radius="full">
              <a href="#theater-library">逛片库<span aria-hidden><ArrowIcon size={15} /></span></a>
            </Button>
          )}
        </div>
      </div>
    </StickerCard>
  )
}

function CollectionCard({ item }: { item: TheaterCollectionSummary }) {
  return (
    <StickerCard asChild interactive tone="violet" size="sm" radius="md" elevation="sm" className="h-full">
      <Link href={theaterPath + 'collections/' + item.slug} prefetch={false}
        className={'flex flex-col gap-2.5 ' + focusOutline}>
        <div aria-hidden className="relative isolate flex aspect-[2.35] min-h-14 items-center justify-center">
          <div className="absolute inset-x-[15%] inset-y-[17%] -rotate-8 rounded-xl border-2 border-[#8a5c91] bg-[#ddc3ef]" />
          <div className="absolute inset-x-[15%] inset-y-[17%] rotate-8 rounded-xl border-2 border-[#8a5c91] bg-[#e9ceee]" />
          <div className="absolute inset-x-[13%] inset-y-[17%] rounded-xl border-2 border-[#85568d] bg-[#a77bbf]" />
          <Image src="/home-stickers/movie.webp" alt="" width={56} height={56} unoptimized
            className="relative size-12 object-contain sm:size-14" />
        </div>
        <h5 className="text-sm leading-snug font-extrabold [overflow-wrap:anywhere] sm:text-base">{item.title}</h5>
        <div className="mt-auto flex items-center justify-between gap-1">
          <Badge color="purple" radius="full" variant="soft">{item.episodeCount} 集</Badge>
          <span aria-hidden><ArrowIcon size={14} /></span>
        </div>
      </Link>
    </StickerCard>
  )
}

function FilmTicket({ film, position }: { film: TheaterFilm; position?: number }) {
  return (
    <StickerCard asChild interactive tone="peach" size="sm" radius="md" elevation="sm" className="h-full">
      <Link href={theaterPath + film.id} prefetch={false}
        className={'grid min-h-[68px] grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2.5 ' + focusOutline}>
        <span aria-hidden className="grid h-full min-h-10 place-items-center border-r-2 border-dashed border-orange-300 pr-2 text-[#9d4838]">
          <Play size={17} fill="currentColor" />
        </span>
        <div className="grid min-w-0 justify-items-start gap-1">
          <h5 className="text-sm leading-snug font-extrabold [overflow-wrap:anywhere] sm:text-base">{film.title}</h5>
          {film.languages.length > 0 && (
            <span className="text-xs leading-snug text-[#714c55]">
              {film.languages.map(language => theaterLanguageLabel[language] + '字幕').join(' · ')}
            </span>
          )}
          {position !== undefined && (
            <span className="text-xs font-semibold text-[#714c55] tabular-nums">已看到 {theaterTime(position)}</span>
          )}
        </div>
        <span aria-hidden><ArrowIcon size={14} /></span>
      </Link>
    </StickerCard>
  )
}
