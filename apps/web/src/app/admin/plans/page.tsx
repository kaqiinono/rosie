import SettingsCardGrid, { type SettingsLink } from '@/components/settings/SettingsCardGrid'
import SettingsPageShell from '@/components/settings/SettingsPageShell'

const PLAN_MODULES = [
  {
    href: '/setting/plans/math',
    artwork: 'math',
    title: '数学计划',
    description: '按讲次、题型和日期安排每日一练',
    tone: 'sky',
  },
  {
    href: '/setting/plans/english',
    artwork: 'english',
    title: '英语计划',
    description: '按词库和课程分配任务，或用自适应计划按掌握度推进',
    tone: 'mint',
  },
  {
    href: '/setting/plans/chinese',
    artwork: 'chinese',
    title: '语文计划',
    description: '按教材安排关卡和题型，查看每关练习记录',
    tone: 'peach',
  },
  {
    href: '/setting/plans/writing',
    artwork: 'notes',
    title: '英语写作周计划',
    description: '选择年级、学习日和每天的写作课数',
    tone: 'violet',
  },
] as const satisfies readonly SettingsLink[]

export default function AdminPlansHubPage() {
  return (
    <SettingsPageShell
      width="narrow"
      backHref="/setting"
      backLabel="返回个人配置"
      artwork="plans"
      title="计划中心"
    >
      <nav aria-label="按学科管理计划">
        <p className="text-text-secondary mb-3 text-sm">按学科创建和管理学习计划。</p>
        <SettingsCardGrid links={PLAN_MODULES} variant="rows" />
      </nav>
    </SettingsPageShell>
  )
}
