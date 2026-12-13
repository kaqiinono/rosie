import { ExerciseView } from '../../grammar/components/ExerciseView'
import type { GrammarExerciseGroup } from '../../grammar/types'

const noop = () => undefined

/** 课内练习只提供即时反馈，不写入剑桥单元的掌握进度。 */
export function ReadingExercises({ groups }: { groups: GrammarExerciseGroup[] }) {
  return (
    <ExerciseView
      groups={groups}
      isAdmin={false}
      pageImages={[]}
      onGroupResult={noop}
      onPreviewFigure={noop}
    />
  )
}
