import { Badge } from '@rosie/ui/themes'
import type { CoachFeedback } from './types'

export default function CoachResponse({ feedback, changed }: {
  feedback: CoachFeedback
  changed?: boolean
}) {
  const { quote, praise, question, evidence } = feedback
  return (
    <div className="space-y-2 leading-7 wrap-anywhere">
      <Badge color="violet" radius="full">{changed ? '修改前的 AI 反馈' : 'AI 写作教练'}</Badge>
      <p><strong>「{quote}」</strong>{praise}</p>
      {question ? (
        <p>{evidence && evidence !== quote && <>再读「{evidence}」。</>}{question}</p>
      ) : (
        <p>今天的任务已经写到了。自己读一遍，满意就可以收笔了。</p>
      )}
    </div>
  )
}
