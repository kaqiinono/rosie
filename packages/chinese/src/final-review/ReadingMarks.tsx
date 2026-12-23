import { useState } from 'react'
import { Button } from '@rosie/ui/themes'

/** 保留自然段和直接引语尾部的引号，供孩子回到原文找依据。 */
export function ReadingMarks({ passage }: { passage: string }) {
  const [marked, setMarked] = useState<string[]>([])
  return <>
    <p className="mb-2 text-sm font-bold text-teal-800">点句子画出依据，再点一次取消。</p>
    {passage.split('\n').map((paragraph, p) => <p key={p} className="mb-1">
      {paragraph.match(/[^。！？]+[。！？]*[”’」]?/gu)?.map((sentence, i) => {
        const key = p + '-' + i
        const on = marked.includes(key)
        return <Button type="button" key={key} variant="ghost" m="0" color="gray" highContrast
          className="inline! h-auto! p-0! text-lg! leading-9! whitespace-pre-wrap!"
          aria-pressed={on}
          onClick={() => setMarked(current => on ? current.filter(id => id !== key) : [...current, key])}>
          <span className={on ? 'bg-amber-100 underline decoration-orange-600 underline-offset-4' : undefined}>{sentence}</span>
        </Button>
      })}
    </p>)}
  </>
}
