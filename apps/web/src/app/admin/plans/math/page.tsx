'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import MathWeeklyPlanManage from '@rosie/math/components/MathWeeklyPlanManage'
import { MATH_PLAN_PROBLEM_SETS } from '@/lib/math-plan-problem-sets'

export default function AdminMathPlansPage() {
  return (
    <SettingsPageShell
      artwork="math"
      width="wide"
      padded={false}
      backHref="/setting/plans"
      backLabel="返回计划中心"
      title="数学计划管理"
    >
      <MathWeeklyPlanManage problemSets={MATH_PLAN_PROBLEM_SETS} />
    </SettingsPageShell>
  )
}
