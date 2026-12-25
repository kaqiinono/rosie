import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowIcon, LearningIcon, PageShell, StickerCard } from '@rosie/ui'
import { SpiritAvatar } from '@rosie/spirit-pets/SpiritAvatar'

export const metadata: Metadata = { title: 'Demo 总入口 · Rosie' }

const demos = [
  {
    href: '/dev-preview/spirit-entry-card',
    title: '灵宠入口卡',
    description: '查看首页灵宠卡的新布局，演示练习后自动领养和进化。',
    icon: <SpiritAvatar id="baize" stage={1} size={40} />,
  },
  {
    href: '/dev-preview/spirit-pets',
    title: '灵宠成长图鉴',
    description: '试穿七只灵宠的专属灵宝，预览技能、练习成长、喂食和跨天恢复。',
    icon: <SpiritAvatar id="baize" stage={4} size={40} />,
  },
  {
    href: '/dev-preview/workbook',
    title: '果果的期末练习册',
    description: '语文和数学共三页练习，打开就能逐题作答。检查时自动识别计分，也可以随时查看原卷。',
    icon: <LearningIcon name="learn" size={28} />,
  },
  {
    href: '/dev-preview/time-tree-bubbles',
    title: '生命树泡泡',
    description: '比较学科泡泡的优先级和时长刻度，试用玩耍泡泡。',
    icon: <span className="text-2xl">🫧</span>,
  },
  {
    href: '/dev-preview/time-tree-decorations',
    title: '生命树装饰',
    description: '试摆 13 件小装饰，演练阳光和水滴兑换。',
    icon: <span className="text-2xl">🏡</span>,
  },
  {
    href: '/dev-preview/homework-content',
    title: '作业内容',
    description: '选择已保存的作业内容，预览生命树里的内容面板。',
    icon: <LearningIcon name="plan" size={28} />,
  },
  {
    href: '/dev-preview/homework-density-board',
    title: '作业密度看板',
    description: '按作业周期查看每天的数量和预计用时。',
    icon: <LearningIcon name="plan" size={28} />,
  },
  {
    href: '/dev-preview/exams',
    title: '考一考题型',
    description: '查看 14 种题面和 3 个专项预览，调试作答交互。',
    icon: <LearningIcon name="learn" size={28} />,
  },
  {
    href: '/dev-preview/calc',
    title: '口算题型',
    description: '试做横式、分数、商余和竖式，调试键盘与作答反馈。',
    icon: <LearningIcon name="calculator" size={28} />,
  },
  {
    href: '/dev-preview/chinese-cards',
    title: '语文生字卡',
    description: '比较有词组和无词组的卡面，检查翻面效果。',
    icon: <LearningIcon name="wordCards" size={28} />,
  },
  {
    href: '/math/demo',
    title: '数学数字谜',
    description: '调试竖式布局、方框填数和汉字数字谜。',
    icon: <LearningIcon name="calculator" size={28} />,
  },
  {
    href: '/dev-preview/tomato',
    title: '番茄计时',
    description: '体验计时界面和专注、休息状态。',
    icon: <span className="text-2xl">🍅</span>,
  },
  {
    href: '/dev-preview/draw',
    title: '星愿奇趣大转盘',
    description: '用示例奖池体验蓄力、抽奖和战绩打卡。',
    icon: <span className="text-2xl">🎡</span>,
  },
]

export default function DemosPage() {
  return (
    <PageShell title="Demo 总入口">
      <nav aria-label="Demo 模块">
        <ul className="grid gap-3 sm:grid-cols-2">
          {demos.map(({ href, title, description, icon }) => (
            <li key={href}>
              <StickerCard asChild interactive elevation="sm" radius="md" className="h-full">
                <Link href={href} prefetch={false} className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-8)]">
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center">{icon}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-text-primary font-bold">{title}</h2>
                    <p className="text-text-secondary mt-0.5 text-sm">{description}</p>
                  </div>
                  <span aria-hidden="true" className="shrink-0 text-[var(--accent-11)]"><ArrowIcon size={16} /></span>
                </Link>
              </StickerCard>
            </li>
          ))}
        </ul>
      </nav>
    </PageShell>
  )
}
