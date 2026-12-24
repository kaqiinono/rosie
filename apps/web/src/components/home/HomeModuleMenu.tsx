import Image from 'next/image'
import { NavigationLink, StickerCard, type StickerCardTone } from '@rosie/ui'
import { homeIllustrations as art } from './homeIllustrations'

const palette = {
  mint: { tone: 'mint', shape: 'bg-green-100', ink: 'text-emerald-950' },
  sky: { tone: 'sky', shape: 'bg-sky-100', ink: 'text-sky-950' },
  violet: { tone: 'violet', shape: 'bg-violet-100', ink: 'text-violet-950' },
  peach: { tone: 'peach', shape: 'bg-orange-100', ink: 'text-orange-950' },
  rose: { tone: 'danger', shape: 'bg-red-100', ink: 'text-rose-950' },
  amber: { tone: 'warning', shape: 'bg-amber-100', ink: 'text-amber-950' },
} as const satisfies Record<
  string,
  { tone: StickerCardTone; shape: string; ink: string }
>

const groups = [
  {
    id: 'daily',
    title: '日积月累',
    accent: 'bg-[#e69d39]',
    columns: 'sm:grid-cols-4',
    featured: true,
    modules: [
      {
        href: '/calc',
        title: '闪电速算王',
        description: '练口算提速度',
        illustration: art.calc,
        tone: 'violet',
      },
      {
        href: '/time-tree',
        title: '生命树',
        description: '做作业养生命树',
        illustration: art.tree,
        tone: 'mint',
      },
      {
        href: '/tasks/homework',
        title: '作业消消乐',
        description: '看计划，做完打卡',
        illustration: art.homework,
        tone: 'sky',
      },
      {
        href: '/stories',
        title: '故事屋',
        description: '听读中英故事',
        illustration: art.stories,
        tone: 'amber',
      },
    ],
  },
  {
    id: 'subjects',
    title: '学科提升',
    accent: 'bg-[#549c8d]',
    columns:
      'sm:grid-cols-3 lg:grid-cols-6',
    featured: false,
    modules: [
      {
        href: '/math',
        title: '数学乐园',
        description: '学新课练数学',
        illustration: art.math,
        tone: 'sky',
      },
      {
        href: '/english',
        title: '英语天地',
        description: '背词阅读学语法',
        illustration: art.english,
        tone: 'mint',
      },
      {
        href: '/chinese',
        title: '语文园地',
        description: '认字写字背古诗',
        illustration: art.chinese,
        tone: 'peach',
      },
      {
        href: '/exams/ket',
        title: '考一考',
        description: '练剑桥英语真题',
        illustration: art.exams,
        tone: 'violet',
      },
      {
        href: '/workbook',
        title: '练习册',
        description: '做练习订正错题',
        illustration: '/time-tree/workbook-sticker.png',
        tone: 'amber',
      },
      {
        href: '/english/theater',
        title: '电影剧场',
        description: '看电影练听力',
        illustration: art.movie,
        tone: 'rose',
      },
    ],
  },
  {
    id: 'extras',
    title: '趣味与工具',
    accent: 'bg-[#9b7ec5]',
    columns: 'sm:grid-cols-3 lg:grid-cols-6',
    featured: false,
    modules: [
      {
        href: '/ai',
        title: 'AI 助手',
        description: '提问和查资料',
        illustration: art.assistant,
        tone: 'sky',
      },
      {
        href: '/mistakes',
        title: '错题本',
        description: '复习和订正错题',
        illustration: art.mistakes,
        tone: 'rose',
      },
      {
        href: '/tomato',
        title: '番茄计时',
        description: '分段专注和休息',
        illustration: art.tomato,
        tone: 'peach',
      },
      {
        href: '/superpowers',
        title: '我的超能力',
        description: '测测英语词汇量',
        illustration: art.superpowers,
        tone: 'violet',
      },
      {
        href: '/vouchers',
        title: '我的奖券',
        description: '用学习元素兑换奖券',
        illustration: art.vouchers,
        tone: 'amber',
      },
      {
        href: '/draw',
        title: '抽一抽',
        description: '转转盘抽奖',
        illustration: art.wheel,
        tone: 'rose',
      },
    ],
  },
] as const

export default function HomeModuleMenu() {
  return (
    <nav aria-label="功能菜单" className="grid gap-5 sm:gap-6">
      {groups.map(({ id, title, accent, columns, featured, modules }) => (
        <section key={id} aria-labelledby={`home-${id}-title`}>
          <h2
            id={`home-${id}-title`}
            className="text-text-primary mb-2.5 flex items-center gap-2 text-base font-black sm:text-lg"
          >
            <span
              aria-hidden
              className={`h-4 w-1 shrink-0 rounded-full ${accent}`}
            />
            {title}
          </h2>
          <div className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${columns}`}>
            {modules.map(({ href, title, description, illustration, tone }) => {
              const color = palette[tone]
              return (
                <StickerCard
                  key={href}
                  asChild
                  interactive
                  size="none"
                  radius={featured ? 'lg' : 'md'}
                  elevation="sm"
                  tone={color.tone}
                  className={`group relative isolate flex min-w-0 overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 ${
                    featured
                      ? 'min-h-[114px] flex-col justify-end px-3 pb-2.5 sm:min-h-[128px] sm:px-3.5 sm:pb-3.5'
                      : 'min-h-19 items-center gap-1.5 px-2.5 py-2 sm:min-h-21 sm:gap-2.5 sm:px-3'
                  }`}
                >
                  <NavigationLink href={href}>
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute -z-10 rounded-full ${color.shape} ${
                        featured
                          ? '-top-8 -right-7 size-30 sm:-top-10 sm:size-37'
                          : '-left-4 size-17 sm:-left-3 sm:size-20'
                      }`}
                    />
                    <Image
                      src={illustration}
                      alt=""
                      width={featured ? 80 : 48}
                      height={featured ? 80 : 48}
                      unoptimized
                      className={`motion-safe:ease-spring pointer-events-none object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:rotate-6 ${
                        featured
                          ? 'absolute top-1.5 right-1.5 size-[61px] sm:top-1 sm:right-2.5 sm:size-19'
                          : 'size-9.5 shrink-0 sm:size-11'
                      }`}
                    />
                    <span className="min-w-0">
                      <span
                        className={`block leading-tight font-black ${color.ink} ${featured ? 'text-[16px] sm:text-lg' : 'text-[14px] sm:text-[15px]'}`}
                      >
                        {title}
                      </span>
                      <span className="text-text-secondary mt-1 block text-[11px] leading-snug font-semibold sm:text-xs">
                        {description}
                      </span>
                    </span>
                  </NavigationLink>
                </StickerCard>
              )
            })}
          </div>
        </section>
      ))}
    </nav>
  )
}
