import { freeTask } from '../tasks'
import type { Grade, WritingTask } from '../types'
import type { Material } from './notes'

export function materialTask(item: Material, grade: Grade): WritingTask {
  const early = grade <= 2
  const text = item.excerpt
  const moves = {
    word: {
      title: '让这个词走进新场景',
      prompt: early ? 'Use the word to show something you saw.' : 'Use the expression in a scene with a different setting. Make its meaning clear through action.',
      question: '换到什么地方也能用这个词？',
    },
    sentence: {
      title: '借一句话的节奏',
      prompt: early ? 'Write your own sentence with a new person and action.' : 'Read the sentence aloud. Keep its rhythm but change who, where and what happens.',
      question: '原句在哪里停顿？你想让谁做什么？',
    },
    observation: {
      title: '写下我看见的一刻',
      prompt: early ? 'Tell what moved or made a sound.' : 'Turn this moment into a scene. Use a sound or small movement so the reader can picture it.',
      question: '闭上眼睛，还能听见什么？',
    },
    reading: {
      title: '读一句，换个场景写',
      prompt: early ? 'Find an action or detail. Show a different one in your own story.' :
        'Notice how the writer uses detail, sound or sentence rhythm. Try that move in a different scene with your own words.',
      question: '作者用哪个动作、声音或停顿吸引了你？你能用在另一件事上吗？',
    },
  }
  const move = moves[item.kind]
  return {
    ...freeTask, id: 'ws-material-' + item.id, grade, mode: 'daily',
    title: move.title, prompt: move.prompt,
    goal: '先读素材，再合上它。试试同一种写法，写自己的事。',
    inspiration: { text, source: item.source, note: item.note },
    plan: [move.question, '你想留给读者哪一个画面？'],
    revise: ['我写的是什么新事情？', '我借用了哪种写法？哪些细节是我自己的？'],
  }
}
