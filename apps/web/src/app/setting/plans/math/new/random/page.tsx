'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import MathWeeklyPlanEditor from '@rosie/math/components/MathWeeklyPlanEditor'
import { MATH_PLAN_PROBLEM_SETS } from '@/lib/math-plan-problem-sets'

export default function NewRandomMathPlanPage() {
  return (
    <SettingsPageShell
      artwork="math"
      width="narrow"
      padded={false}
      backHref="/setting/plans/math"
      backLabel="返回数学计划"
      title="新建随机计划"
    >
      <MathWeeklyPlanEditor problemSets={MATH_PLAN_PROBLEM_SETS} random />
    </SettingsPageShell>
  )
}
