import { AppDialog, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { accumulationModes, type AccumulationSection } from '@rosie/workbook'
import { questionsFor, reference } from '@rosie/workbook/accumulation'

export default function Preview({ section }: { section: AccumulationSection }) {
  const questions = questionsFor(section)
  return <AppDialog presentation="bottom-drawer" size="preview" title={accumulationModes[section.kind]}
    trigger={<Button variant="soft">查看 {questions.length} 题和解析</Button>}>
    <div className="space-y-4">{questions.map((q, i) =>
      <StickerCard key={i} className="space-y-2 leading-7">
        <p className="whitespace-pre-line font-bold">{i + 1}　{q.prompt}</p>
        {q.kind !== 'fill' && q.options.map((s, n) => <p key={n}>
          {q.kind === 'pick' && (q.labels === 'A' ? 'ABCDEF' : '①②③④⑤⑥')[n]} {s}
        </p>)}
        <strong className="text-teal-800">答案　{reference(q)}</strong>
        <p>{q.explanation}</p>
      </StickerCard>)}</div>
  </AppDialog>
}
