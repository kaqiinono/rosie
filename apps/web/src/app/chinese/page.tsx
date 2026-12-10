import Link from 'next/link'
import { CHINESE_BOOKS, ChineseDailyCard } from '@rosie/chinese'
import { PageBreadcrumb, StickerCard } from '@rosie/ui'

export default function ChinesePage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6">
      <header>
        <PageBreadcrumb variant="inline" showAccount />
        <div className="mt-4">
          <h1 className="text-text-primary text-2xl font-extrabold">语文学习</h1>
          <p className="text-text-secondary mt-1 text-sm">先选择年级，再进入对应学习页面。</p>
        </div>
      </header>

      <div className="mt-6">
        <ChineseDailyCard />
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        {CHINESE_BOOKS.map((book) => (
          <StickerCard key={book.slug} asChild interactive radius="md" elevation="sm">
            <Link href={`/chinese/${book.slug}`} className="group block no-underline">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-orange-700">
                    {book.isOpen ? '已开放' : '筹备中'}
                  </p>
                  <h2 className="text-text-primary mt-1 text-lg font-extrabold">{book.label}</h2>
                  <p className="text-text-secondary mt-1 text-sm">
                    识字 {book.recognizeTotal} · 写字 {book.writeTotal}
                  </p>
                </div>
                <span className="shadow-sticker-sm rounded-full bg-orange-50 px-2 py-1 text-xs font-bold text-orange-700">
                  进入
                </span>
              </div>
            </Link>
          </StickerCard>
        ))}
      </section>
    </main>
  )
}
