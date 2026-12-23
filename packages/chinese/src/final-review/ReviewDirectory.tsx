import Image from 'next/image'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { garden } from '../utils/g2a/summary-textbook'
import { lessonGoals } from '../utils/g2a/summary-lesson-goals'
import { UNITS } from '../utils/g2a/units'
import { sectionIllustrations, sectionKeys, sectionOf, sections, type SectionKey } from './sections'
import type { ReviewItem } from './types'

export function ReviewDirectory({ items, searching, choose }: {
  items: ReviewItem[]; searching: boolean; choose: (key: SectionKey) => void
}) {
  return <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
    {sectionKeys.map(key => {
      const list = items.filter(item => sectionOf(item.topic) === key)
      if (!list.length) return null
      const [label, description] = sections[key]
      return <StickerCard interactive key={key} size="none" elevation="sm" className="min-w-0 overflow-hidden">
        <Button variant="ghost" color="gray" highContrast m="0" aria-label={label}
          className="group h-full! w-full min-w-0 justify-start! gap-3! p-4! text-left whitespace-normal!"
          onClick={() => choose(key)}>
          <Image src={sectionIllustrations[key]} alt="" width={52} height={52} unoptimized
            className="size-12 shrink-0 object-contain motion-safe:transition-transform motion-safe:group-hover:-rotate-6" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-black">{label}</span>
            <span className="mt-1 block text-sm leading-5 text-text-secondary">
              {searching ? list.length + ' 项 · ' + [...new Set(list.map(item => item.title))].slice(0, 3).join('、') : description}
            </span>
          </span>
          <span aria-hidden className="text-xl font-black text-orange-700">›</span>
        </Button>
      </StickerCard>
    })}
  </div>
}

export function UnitChecklist({ units }: { units: number[] }) {
  return <AppDialog title="按教材页码查漏 · 课后题和语文园地" presentation="bottom-drawer"
    trigger={<Button color="teal" variant="soft">查课后题和园地</Button>}>
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      {units.map(unit => <section key={unit}>
        <h3 className="mb-2 text-lg font-black">{UNITS[unit - 1].title}</h3>
        {UNITS[unit - 1].lessons.map(lesson => {
          const goals = lessonGoals[`u${unit}-l${lesson.lesson}`]
          return goals && <div key={lesson.lesson} className="mb-4">
            <h4 className="font-bold text-teal-800">{lesson.title} · 第 {goals[0]} 页</h4>
            <ul className="list-disc pl-5 leading-7">{goals[1].map(text => <li key={text}>{text}</li>)}</ul>
          </div>
        })}
        <ol className="divide-y divide-orange-100">{garden[unit].map(([page, kind, text]) =>
          <li key={text} className="grid gap-1 py-2 leading-7 sm:grid-cols-[11rem_1fr]">
            <strong className="text-orange-900">第 {page} 页 · {kind}</strong><span>{text}</span>
          </li>)}</ol>
      </section>)}
    </div>
  </AppDialog>
}

export function ReviewSources() {
  return <AppDialog title="哪些内容先复习" presentation="bottom-drawer" compactBottomDrawer
    trigger={<Button color="gray" variant="soft">考点依据</Button>}>
    <div className="mx-auto max-w-2xl space-y-3 leading-7">
      <p>按 2026 年秋季使用的<a className="font-bold underline" href="https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=2ce8f153-7bff-4c97-b6db-9aac414fea19&catalogType=tchMaterial&subCatalog=dzjc">统编语文二上教材</a>整理。第 108—112 页为识字表，第 113—115 页为写字表，第 116—118 页为词语表。各校复习范围以老师通知为准。</p>
      <p>期末累计一上 100 字、一下 200 字、二上 250 字，含园地。每个字单独查写字表，识字表只说明会认。即使整词没列入词语表，也可能每个字都学过写法。输入字词即可查书写要求。</p>
      <p>北京 2026 年 1 月公开报道中，5 个二年级语文活动案例都提到字词，4 个提到诗文背诵或吟诵，3 个提到讲述或分享，1 个提到查字典。统计的是报道提及次数，不能换算成北京全市的出题概率。</p>
      <p>练习优先安排错题、课后要求和园地中的易混内容。“样题复现”单独按看拼音写词的样本统计。“选练”可按孩子的进度安排。</p>
      <p>关联词要会听懂、选用、补句和说完整的话。二上先练用法，不要求背关系名称。</p>
      <div className="flex flex-wrap gap-4 font-bold text-teal-800 underline">
        <a href="https://kfqgw.beijing.gov.cn/zwgkkfq/zfxxgk/fdzdgknr/zdmsxx/jy/202601/t20260119_4445664.html">北京经开区活动</a>
        <a href="https://www.sohu.com/a/976922295_121106842">海淀学校活动</a>
        <a href="https://qspfw.moe.gov.cn/html/sublaws/20251224/23759.html">教育部考试管理通知</a>
      </div>
    </div>
  </AppDialog>
}
