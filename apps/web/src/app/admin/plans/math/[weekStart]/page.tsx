'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import { useParams } from 'next/navigation'
import MathWeeklyPlanEditor from '@rosie/math/components/MathWeeklyPlanEditor'
import { MATH_PLAN_PROBLEM_SETS } from '@/lib/math-plan-problem-sets'

export default function AdminEditMathPlanPage() {
  const params = useParams()
  const weekStart = typeof params.weekStart === 'string' ? decodeURIComponent(params.weekStart) : ''

  return (
    <SettingsPageShell
      artwork="math"
      width="narrow"
      padded={false}
      backHref="/setting/plans/math"
      backLabel="返回数学计划"
      title="编辑数学计划"
    >
      <MathWeeklyPlanEditor problemSets={MATH_PLAN_PROBLEM_SETS} editWeekStart={weekStart} />
    </SettingsPageShell>
  )
}
