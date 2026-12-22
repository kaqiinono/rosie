import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { guide, topicKeys } from './guide'
import { garden } from '../utils/g2a/summary-textbook'
import { lessonGoals } from '../utils/g2a/summary-lesson-goals'
import { UNITS } from '../utils/g2a/units'
import { topics, type ReviewItem, type ReviewTopic } from './types'
import type { Results } from './useReviewProgress'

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
      <p>按 2026 年秋季使用的<a className="font-bold underline" href="https://basic.smartedu.cn/tchMaterial/detail?contentType=assets_document&contentId=2ce8f153-7bff-4c97-b6db-9aac414fea19&catalogType=tchMaterial&subCatalog=dzjc">统编语文二上教材</a>整理。识字表、写字表和词语表见第 108—118 页。各校复习范围以老师通知为准。</p>
      <p>北京 2026 年 1 月公开报道中，5 个二年级语文活动案例都提到字词，4 个提到诗文背诵或吟诵，3 个提到讲述或分享，1 个提到查字典。统计的是报道提及次数，不能换算成北京全市的出题概率。</p>
      <p>“先掌握”综合课后要求、园地练习和易混内容。“样题复现”单独按看拼音写词的样本统计。“选练”可按孩子的进度安排。</p>
      <p>关联词要会听懂、选用、补句和说完整的话。二上先练用法，不要求背关系名称。</p>
      <div className="flex flex-wrap gap-4 font-bold text-teal-800 underline">
        <a href="https://kfqgw.beijing.gov.cn/zwgkkfq/zfxxgk/fdzdgknr/zdmsxx/jy/202601/t20260119_4445664.html">北京经开区活动</a>
        <a href="https://www.sohu.com/a/976922295_121106842">海淀学校活动</a>
        <a href="https://qspfw.moe.gov.cn/html/sublaws/20251224/23759.html">教育部考试管理通知</a>
      </div>
    </div>
  </AppDialog>
}

export function ReviewDirectory({ items, results, onSelect }: {
  items: ReviewItem[]; results: Results; onSelect: (topic: ReviewTopic) => void
}) {
  return <StickerCard size="none" elevation="sm" className="px-4 sm:px-6">
    <div className="hidden gap-5 border-b border-orange-200 py-4 text-sm font-bold text-text-secondary md:grid md:grid-cols-[10rem_1fr_1fr]">
      <span>专项 · 已练 / 总数</span><span>要掌握什么</span><span>家长怎么问 · 孩子怎么答</span>
    </div>
    <ol className="divide-y divide-orange-100">
      {topicKeys.map((topic, i) => {
        const list = items.filter(item => item.topic === topic)
        if (!list.length) return null
        const weak = list.filter(item => results[item.id] === 'weak').length
        return <li key={topic} className="grid break-inside-avoid gap-2 py-4 leading-7 md:grid-cols-[10rem_1fr_1fr] md:gap-5">
          <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-start">
            <Button size="3" variant="ghost" color="teal" m="0" onClick={() => onSelect(topic)}>
              {String(i + 1).padStart(2, '0')} {topics[topic][0]} ›
            </Button>
            <div className="flex flex-wrap gap-2">
              <Badge color="gray">已练 {list.filter(item => results[item.id]).length} / {list.length}</Badge>
              {weak > 0 && <Badge color="red">再练 {weak}</Badge>}
            </div>
          </div>
          <p>{guide[topic].learn}</p>
          <p className="text-teal-900">{guide[topic].ask}</p>
        </li>
      })}
    </ol>
  </StickerCard>
}
