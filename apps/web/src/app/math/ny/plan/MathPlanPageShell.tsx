'use client'

import { LearningIcon, PageShell } from '@rosie/ui'
import MathWeeklyPlanSession from '@rosie/math/components/MathWeeklyPlanSession'
import { MATH_PLAN_PROBLEM_SETS } from '@/lib/math-plan-problem-sets'

type MathPlanPageShellProps = {
  /** `/practice` passes true to jump into today's first unfinished problem. */
  autoStart?: boolean
}

export default function MathPlanPageShell({ autoStart = false }: MathPlanPageShellProps) {
  return (
    <PageShell
      title={<span className="text-indigo-950">数学每日一练</span>}
      icon={<LearningIcon name="calculator" size={26} />}
      backHref="/math"
      backLabel="返回数学首页"
      fillContent
    >
      <MathWeeklyPlanSession problemSets={MATH_PLAN_PROBLEM_SETS} autoStart={autoStart} />
    </PageShell>
  )
}
