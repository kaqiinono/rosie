'use client'

import Image from 'next/image'
import Link from 'next/link'
import { isAdminUser, useAuth } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import SettingsCardGrid, { type SettingsLink } from './SettingsCardGrid'
import SettingsPageShell from './SettingsPageShell'
import type { SettingsArtworkName } from './SettingsArtwork'

interface SettingTool {
  href: string
  emoji: string
  title: string
  description: string
  from: string
  to: string
  ring: string
}

const LEARNING_TOOLS = [
  {
    href: '/setting/plans',
    artwork: 'plans',
    title: '计划中心',
    description: '管理数学、英语和语文学习计划',
    tone: 'peach',
  },
  {
    href: '/setting/task-entries',
    artwork: 'homework',
    title: '作业内容管理',
    description: '设置作业内容与练习顺序',
    tone: 'mint',
  },
  {
    href: '/setting/calc',
    artwork: 'calc',
    title: '口算设置',
    description: '配置题型、题量、计时与音效',
    tone: 'violet',
  },
  {
    href: '/setting/audio',
    artwork: 'audio',
    title: '媒体收藏夹',
    description: '整理我的最爱与自建收藏夹',
    tone: 'sky',
  },
] as const satisfies readonly SettingsLink[]

const REWARD_TOOLS = [
  {
    href: '/setting/time-tree',
    artwork: 'tree',
    title: '生命树设置',
    description: '调整种植、兑换与摆件价格',
    tone: 'mint',
  },
  {
    href: '/setting/awards',
    artwork: 'awards',
    title: '学习元素与奖券',
    description: '管理四种学习元素与奖券，查看操作记录',
    tone: 'warning',
  },
  {
    href: '/setting/spirit-pets',
    artwork: 'awards',
    title: '灵宠消费设置',
    description: '管理换币、装扮购买、购物额度、食物补发与退款',
    tone: 'peach',
  },
  {
    href: '/setting/draw-pools',
    artwork: 'draw',
    title: '奖惩管理',
    description: '设置奖励池和惩罚池',
    tone: 'violet',
  },
] as const satisfies readonly SettingsLink[]

export const ADMIN_TOOLS: SettingTool[] = [
  {
    href: '/admin/tools',
    emoji: '🛠️',
    title: '内容工具箱',
    description: '标记故事和教材朗读的时间轴。',
    from: 'rgba(251,191,36,0.16)',
    to: 'rgba(249,115,22,0.08)',
    ring: 'rgba(245,158,11,0.28)',
  },
  {
    href: '/admin/users',
    emoji: '👥',
    title: '用户管理',
    description: '管理账户邮箱、管理员权限、密码重置和用户注销。',
    from: 'rgba(99,102,241,0.14)',
    to: 'rgba(168,85,247,0.10)',
    ring: 'rgba(99,102,241,0.28)',
  },
  {
    href: '/admin/voucher-templates',
    emoji: '🎟️',
    title: '奖券模板',
    description: '创建、修改、下架和恢复全局兑换券模板。',
    from: 'rgba(251,191,36,0.16)',
    to: 'rgba(244,63,94,0.10)',
    ring: 'rgba(245,158,11,0.30)',
  },
  {
    href: '/admin/words',
    emoji: '📚',
    title: '词库管理',
    description: '创建词库并按 Unit / Lesson 增删改查单词。',
    from: 'rgba(59,130,246,0.14)',
    to: 'rgba(16,185,129,0.10)',
    ring: 'rgba(59,130,246,0.28)',
  },
  {
    href: '/admin/word-images',
    emoji: '🖼️',
    title: '单词配图',
    description: '为词库自动匹配图片、查看匹配度并人工换图或上传。',
    from: 'rgba(52,211,153,0.14)',
    to: 'rgba(96,165,250,0.10)',
    ring: 'rgba(52,211,153,0.28)',
  },
  {
    href: '/admin/english/writing-coach',
    emoji: '✍️',
    title: '写作教练评估',
    description: '用英语模拟习作评估 AI 反馈，记录人工审核结果。',
    from: 'rgba(16,185,129,0.12)',
    to: 'rgba(16,185,129,0.12)',
    ring: 'rgba(16,185,129,0.28)',
  },
  {
    href: '/admin/chinese',
    emoji: '字',
    title: '语文字词',
    description: '维护生字拼音、部首、组词与课文词语。',
    from: 'rgba(244,63,94,0.12)',
    to: 'rgba(251,191,36,0.10)',
    ring: 'rgba(244,63,94,0.28)',
  },
  {
    href: '/admin/math',
    emoji: '📐',
    title: '数学题管理',
    description: '管理题解图、题面图与富文本笔记。',
    from: 'rgba(13,148,136,0.14)',
    to: 'rgba(59,130,246,0.08)',
    ring: 'rgba(13,148,136,0.28)',
  },
  {
    href: '/admin/workbook',
    emoji: '📚',
    title: '练习册审核',
    description: '对照原卷和答案，标记疑点或暂停题页。',
    from: 'rgba(245,158,11,0.14)',
    to: 'rgba(245,158,11,0.10)',
    ring: 'rgba(245,158,11,0.28)',
  },
  {
    href: '/admin/exams',
    emoji: '📝',
    title: '考试管理',
    description: '管理真题与模拟卷草稿、审核发布，并处理缺图裁切任务。',
    from: 'rgba(245,158,11,0.14)',
    to: 'rgba(245,158,11,0.10)',
    ring: 'rgba(245,158,11,0.28)',
  },
  {
    href: '/admin/math-lesson-id-audit',
    emoji: '🔀',
    title: '讲次 ID 迁移审计',
    description: '扫描 legacy → lessonKey 迁移影响的数据、冲突与引用。',
    from: 'rgba(99,102,241,0.14)',
    to: 'rgba(14,165,233,0.10)',
    ring: 'rgba(99,102,241,0.28)',
  },
  {
    href: '/admin/word-audit',
    emoji: '🔍',
    title: '单词审计',
    description: '检查数据库词条的缺漏与空字段并导出报告。',
    from: 'rgba(20,184,166,0.14)',
    to: 'rgba(59,130,246,0.08)',
    ring: 'rgba(20,184,166,0.28)',
  },
  {
    href: '/admin/sync',
    emoji: '🔄',
    title: '同步管理',
    description: '管理共享网盘授权和目录，浏览文件并按讲次同步数学回放。',
    from: 'rgba(59,130,246,0.14)',
    to: 'rgba(14,165,233,0.08)',
    ring: 'rgba(59,130,246,0.28)',
  },
]

function ToolGrid({ tools }: { tools: SettingTool[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {tools.map((tool) => (
        <Link
          key={tool.href}
          href={tool.href}
          className="group shadow-sticker-sm hover:shadow-sticker relative overflow-hidden rounded-3xl bg-white p-5 transition hover:-translate-y-0.5"
          style={{ border: `1.5px solid ${tool.ring}` }}
        >
          <div
            className="absolute inset-0 opacity-70 transition group-hover:opacity-100"
            style={{ background: `${tool.from}` }}
            aria-hidden
          />
          <div className="relative flex items-start gap-4">
            <StickerCard
              size="none"
              elevation="sm"
              radius="md"
              className="flex h-14 w-14 shrink-0 items-center justify-center text-[30px]"
            >
              {tool.emoji}
            </StickerCard>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[16px] font-extrabold text-slate-800">{tool.title}</h3>
                <span className="text-slate-400 transition group-hover:translate-x-0.5">→</span>
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600">
                {tool.description}
              </p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  )
}

export function AdminSettingsCards() {
  return <ToolGrid tools={ADMIN_TOOLS} />
}

const adminArtwork: Record<string, SettingsArtworkName> = {
  '/admin/tools': 'notes',
  '/admin/users': 'account',
  '/admin/voucher-templates': 'awards',
  '/admin/words': 'vocabulary',
  '/admin/word-images': 'english',
  '/admin/english/writing-coach': 'notes',
  '/admin/chinese': 'chinese',
  '/admin/math': 'math',
  '/admin/exams': 'homework',
  '/admin/workbook': 'homework',
  '/admin/math-lesson-id-audit': 'plans',
  '/admin/word-audit': 'vocabulary',
  '/admin/sync': 'sync',
}
const adminLinks: SettingsLink[] = ADMIN_TOOLS.map(({ href, title, description }) => ({
  href,
  title,
  description,
  artwork: adminArtwork[href] ?? 'settings',
  tone: 'white',
}))

export default function SettingsHub() {
  const { user } = useAuth()
  return (
    <SettingsPageShell artwork="settings" width="narrow" title="个人配置" showAccount>
      <div className="grid gap-5 sm:gap-7">
        <StickerCard
          as="section"
          tone="violet"
          size="none"
          className="relative isolate flex min-h-31 items-center overflow-hidden px-4 py-3 sm:min-h-41 sm:px-7"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute -right-8 -bottom-19 -z-10 size-59 rounded-full bg-violet-100 sm:size-85"
          />
          <div className="relative w-[58%]">
            <h2 className="text-text-primary text-[clamp(19px,5.5vw,29px)] leading-tight font-black">
              学习与使用设置
            </h2>
            <p className="text-text-secondary mt-1.5 text-xs leading-relaxed font-semibold sm:text-sm">
              管理当前账户的计划、奖励和收藏。
            </p>
          </div>
          <Image
            src="/settings-art/rosie-tools.webp"
            alt=""
            width={504}
            height={420}
            unoptimized
            priority
            className="pointer-events-none absolute right-1.5 bottom-0 h-[94%] w-[43%] object-contain object-right-bottom sm:right-5"
          />
        </StickerCard>

        <nav aria-label="个人配置">
          <section aria-labelledby="settings-learning-title">
            <h2
              id="settings-learning-title"
              className="text-text-primary mb-2.5 border-l-4 border-violet-400 pl-2 text-base font-black"
            >
              学习与内容
            </h2>
            <SettingsCardGrid links={LEARNING_TOOLS} />
          </section>
          <section aria-labelledby="settings-rewards-title" className="mt-5 sm:mt-6">
            <h2
              id="settings-rewards-title"
              className="text-text-primary mb-2.5 border-l-4 border-amber-400 pl-2 text-base font-black"
            >
              成长与奖励
            </h2>
            <SettingsCardGrid links={REWARD_TOOLS} />
          </section>
        </nav>

        {isAdminUser(user) && (
          <nav aria-labelledby="settings-admin-title">
            <h2
              id="settings-admin-title"
              className="text-text-primary mb-2.5 border-l-4 border-sky-400 pl-2 text-base font-black"
            >
              全局配置
            </h2>
            <SettingsCardGrid links={adminLinks} />
          </nav>
        )}
      </div>
    </SettingsPageShell>
  )
}
