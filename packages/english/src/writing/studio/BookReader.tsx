'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AppDialog, LearningIcon, LinkButton, StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import type { WorkSummary, WritingWork } from '../types'
import './book-print.css'

interface Book {
  title: string
  author: string
  chapters: WorkSummary[]
  onRead: (id: string) => Promise<WritingWork>
}

type View = 'cover' | 'print' | number
type Piece = { id: string; title: string; author: string; body: string }

function Cover({ title, author }: Pick<Book, 'title' | 'author'>) {
  return (
    <header className="flex flex-col items-center gap-3 py-4 text-center print:pt-[15vh]">
      <Image
        src="/home-stickers/story-house.webp" alt="" width={144} height={144} unoptimized loading="eager"
        className="size-24 object-contain sm:size-36"
      />
      <h2 className="max-w-full text-3xl leading-tight font-black wrap-anywhere text-emerald-950 sm:text-4xl">
        {title}
      </h2>
      {author && <p className="max-w-full text-lg font-bold wrap-anywhere text-emerald-900">By {author}</p>}
    </header>
  )
}

function Article({ piece, number }: { piece: Piece; number: number }) {
  return (
    <article lang="en" className="space-y-5 wrap-anywhere">
      <header className="space-y-2 break-after-avoid">
        <p className="text-sm font-bold text-emerald-800">No. {number}</p>
        <h2 className="text-2xl leading-tight font-black text-emerald-950 sm:text-3xl">{piece.title}</h2>
        {piece.author && <p className="font-bold text-emerald-800">By {piece.author}</p>}
      </header>
      <p className="text-lg leading-9 whitespace-pre-wrap sm:text-xl sm:leading-10 print:text-base print:leading-8">
        {piece.body}
      </p>
    </article>
  )
}

function PrintBook({ book, pieces }: { book: Book; pieces: Piece[] }) {
  return (
    <>
      <StickerCard tone="mint" variant="soft" className="space-y-3">
        <p role="status" className="font-bold wrap-anywhere">《{book.title}》的 {pieces.length} 篇作品已备好。</p>
        <p className="text-sm leading-6">
          将打印封面、目录和每篇定稿，包含署名。想存到设备上，可在打印窗口选择「另存为 PDF」。
        </p>
        <Button size="3" color="green" onClick={() => window.print()}>
          <LearningIcon name="print" />打印或另存为 PDF
        </Button>
      </StickerCard>
      {createPortal(
        <div className="studio-book-print" lang="en">
          <Cover title={book.title} author={book.author} />
          <section>
            <h2 className="mb-6 text-3xl font-bold">Contents</h2>
            <ol className="list-decimal space-y-3 pl-8 text-lg">
              {pieces.map(piece => <li className="break-inside-avoid wrap-anywhere" key={piece.id}>{piece.title}</li>)}
            </ol>
          </section>
          {pieces.map((piece, index) => <Article key={piece.id} number={index + 1} piece={piece} />)}
        </div>,
        document.body,
      )}
    </>
  )
}

// A chapter opens one final text. Only an explicit print request walks the full selection.
// Keep each request tied to this view and discard notes, drafts and journal entries.
function ReadSelection({ book, view }: { book: Book; view: number | 'print' }) {
  const { chapters, onRead } = book
  const [pieces, setPieces] = useState<Piece[]>([])
  const [failed, setFailed] = useState(false)
  const selection = view === 'print' ? chapters : [chapters[view]]
  const work = selection[pieces.length]

  useEffect(() => {
    if (!work || failed) return
    let active = true
    async function read(summary: WorkSummary) {
      const { id, finished, content } = await onRead(summary.id)
      if (!active) return
      if (!finished || id !== summary.id || content.task.id !== summary.task_key || !content.body.trim()) {
        setFailed(true)
        return
      }
      const piece = { id, title: summary.title, author: content.author?.trim() ?? '', body: content.body }
      setPieces(previous => [...previous, piece])
    }
    void read(work).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [work, failed, onRead])

  if (work && failed) {
    return (
      <StickerCard tone="warning" className="space-y-3">
        <p role="alert" className="wrap-anywhere">《{work.title}》暂时打不开。</p>
        <Button size="3" color="green" onClick={() => setFailed(false)}>再试一次</Button>
      </StickerCard>
    )
  }
  if (work) {
    return (
      <p role="status" className="flex items-center gap-2 py-4">
        <Spinner />{view === 'print' ? '正在准备打印 · ' + (pieces.length + 1) + ' / ' + chapters.length : '正在翻开作品…'}
      </p>
    )
  }
  return view === 'print' ? <PrintBook book={book} pieces={pieces} /> : <Article piece={pieces[0]} number={view + 1} />
}

export default function BookReader(book: Book) {
  const { title, author, chapters } = book
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('cover')
  return (
    <AppDialog
      title={view === 'cover' ? '我的英文作品册' : view === 'print' ? '打印整册' : '第 ' + (view + 1) + ' / ' + chapters.length + ' 篇'}
      size="preview" mobileFullscreen contentLayout="fill" open={open}
      trigger={<Button color="green" size="3"><LearningIcon name="focus" />翻开作品册</Button>}
      onOpenChange={next => { setOpen(next); setView('cover') }}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {view === 'cover' ? (
            <>
              <Button size="3" variant="soft" color="gray" onClick={() => setView('print')}>
                <LearningIcon name="print" />打印 / PDF
              </Button>
              <Button size="3" color="green" onClick={() => setView(0)}>开始读</Button>
            </>
          ) : (
            <>
              <Button size="3" variant="soft" color="gray" onClick={() => setView('cover')}>回目录</Button>
              {typeof view === 'number' && (
                <div className="flex flex-wrap gap-2">
                  <Button size="3" color="green" variant="soft" disabled={view === 0} onClick={() => setView(view - 1)}>上一篇</Button>
                  <Button size="3" color="green" disabled={view === chapters.length - 1} onClick={() => setView(view + 1)}>下一篇</Button>
                </div>
              )}
            </>
          )}
        </div>
      }
    >
      {open && (
        <div key={view} className="min-h-0 overflow-y-auto">
          {view === 'cover' ? (
            <div className="space-y-4">
              <StickerCard variant="soft" tone="mint"><Cover title={title} author={author} /></StickerCard>
              <h3 className="text-xl font-bold">目录 · Contents</h3>
              <ol>
                {chapters.map((work, index) => (
                  <li key={work.id} className="flex items-baseline gap-3">
                    <Badge radius="full" size="2" color="green">{index + 1}</Badge>
                    <LinkButton onClick={() => setView(index)}>
                      <span className="text-left text-base font-bold wrap-anywhere">{work.title}</span>
                    </LinkButton>
                  </li>
                ))}
              </ol>
            </div>
          ) : <ReadSelection book={book} view={view} />}
        </div>
      )}
    </AppDialog>
  )
}
