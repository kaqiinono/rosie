'use client'

import SettingsPageShell from '@/components/settings/SettingsPageShell'
import MathWeeklyPlanEditor from '@rosie/math/components/MathWeeklyPlanEditor'
import { MATH_PLAN_PROBLEM_SETS } from '@/lib/math-plan-problem-sets'

export default function NewRandomMathPlanPage() {
  return (
    <MathWeeklyPlanEditor
      problemSets={MATH_PLAN_PROBLEM_SETS}
      random
      renderPage={({ content, actions, feedback }) => (
        <SettingsPageShell
          artwork="math"
          width="full"
          padded={false}
          backHref="/setting/plans/math"
          backLabel="返回数学计划"
          title={<><span className="max-[359px]:sr-only">新建</span>随机计划</>}
          actions={actions}
          headerFeedback={feedback}
        >
          {content}
        </SettingsPageShell>
      )}
    />
  )
}
