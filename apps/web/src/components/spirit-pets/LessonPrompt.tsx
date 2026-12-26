import { RichText } from '@rosie/ui/RichText'
import { QuizBlankText } from '@rosie/chinese/quiz-blank'
import type { Subject } from '@/lib/spirit-pets'

export function LessonPrompt({ subject, prompt, label, selection }: { subject: Subject; prompt: string; label?: string; selection?: string }) {
  return <div className="grid gap-2 wrap-anywhere">
    <div className="text-lg font-bold whitespace-pre-line">{subject === 'math' ?
      <RichText format="problem" html={prompt} /> : subject === 'chinese' ? <QuizBlankText display={prompt} selection={selection} /> : prompt}</div>
    {label && <div className="text-text-secondary text-sm">{subject === 'math' ?
      <RichText format="problem" html={label} /> : label}</div>}
  </div>
}
