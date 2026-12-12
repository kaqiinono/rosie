import { accumulationExplanations } from '../../../../packages/chinese/src/utils/accumulation-explanations'
import { poemExplanations } from '../../../../packages/chinese/src/utils/poem-explanations'
import type { LiteratureItem } from './ai-chinese-literature'

// 原文是版本键。只在本轮通过审核筛选后查找，教材变更时不沿用旧释义。
export function preparedExplanation(item: LiteratureItem, message: string, focusLine?: number) {
  const poem = item.kind === 'poem'
  const notes = (poem ? poemExplanations : accumulationExplanations)[item.lines.join('')]
  if (!notes) return
  const overview = [notes.meaning, notes.keyword, notes.example].join('\n')
  const lines = notes.lines?.length === item.lines.length ? notes.lines : undefined
  const line = focusLine && lines ? `第${focusLine}句　${lines[focusLine - 1]}` : undefined
  const compact = (value: string) => value.replace(/[\s\p{P}]/gu, '')
  let query = compact(message)
  // 去掉已定位的题名或原句，保留具体追问。例如“为什么把瀑布比作银河”仍交给模型。
  for (const part of [item.title, item.title.replace(/（.+）$/, ''), item.attribution, ...item.lines]) {
    if (part) query = query.replace(compact(part), '')
  }
  query = query.replace(/^(?:请问|请|我想|可以)?(?:帮我|给我|教我)?(?:讲讲|解释|讲解|说说|读懂)?(?:一下)?/, '')
    .replace(/^(?:这首古诗|这首诗|这首|这篇古文|这条日积月累|这条|这句话|这句|古诗|日积月累)?的?/, '')
    .replace(/[呢呀吧吗啊]$/, '')

  function answer() {
    if (/^(?:怎么记住?|如何记忆|记忆方法|怎么背诵?|背诵技巧)$/.test(query)) return notes.memory
    if (/^(?:关键[字词]|重点[字词]|重点字词)(?:是什么|有哪些)?$/.test(query)) return notes.keyword
    if (poem && /^(?:描写了什么画面|画面|表达了什么感情|描写了什么景色)$/.test(query)) return notes.example
    if (!poem && /^(?:举个生活例子|举个例子|怎么用|生活例子)$/.test(query)) return notes.example
    if (lines && /^(?:逐句|每句)(?:讲讲|解释|讲解|是什么意思)?$/.test(query)) {
      return lines.map((text, index) => `第${index + 1}句　${text}`).join('\n')
    }
    if (focusLine) query = query.replace(/^(?:第[零一二两三四五六七八九十百\d]+句|[前后上下]一句|最后一句|首句|末句)/, '')
    if (/^(?:是?什么意思|的?意思|含义|大意|讲了?什么|讲讲|解释|讲解|诗意|怎么理解)?$/.test(query)) {
      return line ?? overview
    }
  }

  return { answer: answer(), fallback: line ?? overview, hint: [notes.meaning, notes.keyword].join(' ') }
}
