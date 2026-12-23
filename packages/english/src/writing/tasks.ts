import { calendarDayDiff } from '@rosie/core/calendar'
import type { ReadingWritingSection } from '../utils/reading-data'
import { g1 } from './g1'
import { g2 } from './g2'
import { g3 } from './g3'
import { g4 } from './g4'
import { g5 } from './g5'
import { g6 } from './g6'
import { genres } from './types'
import type {
  Genre, Grade, Placement, Stage, Support, Trait, WorkSummary, WritingContent, WritingLesson, WritingTask,
} from './types'

export const lessons = [...g1, ...g2, ...g3, ...g4, ...g5, ...g6]
export const grades: Grade[] = [1, 2, 3, 4, 5, 6]

// On a new topic, help with the form without supplying details from the previous story.
const genreGuides: Record<Genre, Pick<WritingTask, 'plan' | 'words' | 'revise'>> = {
  description: {
    plan: ['最想让读者看见什么？', '哪两个细节最特别？', '按什么顺序介绍？'],
    words: ['I notice', 'looks like', 'sounds like', 'close up'],
    revise: ['哪些细节能让人猜出你在写什么？', '换个更准确的词，画面会更清楚吗？'],
  },
  narrative: {
    plan: ['事情从哪里开始？', '发生了什么变化？', '最后发生了什么？'],
    words: ['at first', 'when', 'a moment later', 'finally'],
    revise: ['读者知道事情发生的顺序吗？', '最重要的那一刻，你做了什么？'],
  },
  explanation: {
    plan: ['想让读者弄懂什么？', '第一点是什么？', '还要说清哪些地方？'],
    words: ['first', 'next', 'for example', 'because'],
    revise: ['刚接触这件事的人能听懂吗？', '能加个小例子吗？'],
  },
  persuasion: {
    plan: ['想说服谁？', '希望对方怎么做？', '哪个理由最能打动对方？'],
    words: ['I think', 'because', 'for example', 'please'],
    revise: ['读者知道你希望对方做什么吗？', '你给出了具体理由吗？语气适合收信人或读者吗？'],
  },
  response: {
    plan: ['读了哪篇作品？', '最想谈谈哪一幕？', '读完它你怎么想？'],
    words: ['the author', 'in the story', 'I noticed', 'it reminded me of'],
    revise: ['读者知道你谈的是哪篇作品吗？', '哪个片段能支持你的想法？'],
  },
  creative: {
    plan: ['故事在哪里发生？', '主角碰到了什么难题？', '最后有了什么变化？'],
    words: ['one day', 'suddenly', 'just then', 'at last'],
    revise: ['读者能想象故事发生的地方吗？', '结尾怎样回应了开头？'],
  },
  research: {
    plan: ['想弄清哪个问题？', '资料从哪里来？', '证据告诉你什么？'],
    words: ['I found', 'according to', 'another source', 'this shows'],
    revise: ['每条发现都能找到出处吗？', '能合上资料，用自己的话回答问题吗？'],
  },
}

export function lessonTask(lesson: WritingLesson, transfer = false): WritingTask {
  const { transfer: newPrompt, ...task } = lesson
  if (!transfer) return { ...task, mode: 'lesson', lessonId: lesson.id }
  // The new topic needs its own planning questions. Never show the original prompt's answer.
  return {
    ...task,
    id: 'transfer-' + lesson.id,
    lessonId: lesson.id,
    mode: 'transfer',
    title: '换题写 · G' + lesson.grade + ' ' + genres[lesson.genre],
    prompt: newPrompt,
    goal: '换一个题目，先自己写。想要帮助时再打开提示。',
    model: '',
    notice: '',
    ...genreGuides[lesson.genre],
  }
}

const blank: WritingTask = {
  id: 'free', mode: 'free', genre: null, title: '自由写作',
  prompt: '', goal: '想写什么就写什么。给今天的故事取个名字吧。',
  model: '', notice: '', words: [],
  plan: ['今天脑海里出现了什么？', '最想写下哪个瞬间？', '你想让读者感受到什么？'],
  revise: ['哪一句是你最喜欢的？', '大声读一遍，有没有想换掉的词？'],
}

export const freeTask = blank
export const diaryTask: WritingTask = {
  ...blank, id: 'diary', mode: 'diary', genre: 'narrative', title: '我的日记',
  prompt: 'What is one moment from today you want to keep?',
  goal: '记下今天想留住的一刻。哪怕只有一句话也可以。',
  words: ['Today', 'I noticed', 'I felt', 'because'],
}
export const pictureTask: WritingTask = {
  ...blank, id: 'picture', mode: 'picture', genre: 'creative', title: '书里的小屋',
  prompt: 'A little house grows out of a book. Who opens the door? What happens next?',
  goal: '想象自己走进这幅画，接着把故事讲下去。',
  plan: ['谁翻开了书？', '小屋里传来什么声音？', '门一开，发生了什么？'],
  words: ['Once', 'the door', 'a tiny voice', 'Suddenly', 'At last'],
}
export const baselineTask: WritingTask = {
  ...blank, id: 'baseline', mode: 'baseline', genre: 'narrative', title: '忘不了的一天',
  prompt: 'Write about a day you will always remember.',
  goal: '写一次你忘不了的经历。先自己试一试，写多少都可以。',
  plan: ['那天你在哪里？', '发生了什么？', '为什么记得那一天？'],
  words: ['One day', 'I was', 'Then', 'Finally'],
}

export const placements: Record<Placement, { label: string; next: string; reason: string }> = {
  ideas: { label: '有想法，写下了几个词', next: 'g1-description', reason: '先用感官找到细节，再把词连成一句话。' },
  sentences: { label: '能写几个句子', next: 'g1-narrative', reason: '用四格图整理先后顺序，把句子连起来。' },
  paragraph: { label: '能围绕一件事写一段', next: 'g2-narrative', reason: '把最精彩的一刻展开，试试另起一段。' },
  essay: { label: '会分段，有开头和结尾', next: 'g3-narrative', reason: '练习调整顺序、选择动作词，让故事更生动。' },
}

// Recommend the next opportunity to practice without assigning a mastery score.
export function suggestPractice(genre: Genre, works: WorkSummary[], startId?: string) {
  const series = lessons.filter(lesson => lesson.genre === genre)
  const finished = works.filter(work => work.finished && work.genre === genre &&
    (work.mode === 'lesson' || work.mode === 'transfer'))
  for (let i = series.length - 1; i >= 0; i--) {
    const lesson = series[i]
    const transfer = lessonTask(lesson, true)
    if (finished.some(work => work.task_key === transfer.id && !work.support.length)) {
      return series[i + 1] ? lessonTask(series[i + 1]) : freeTask
    }
    if (finished.some(work => work.task_key === lesson.id || work.task_key === transfer.id)) {
      return transfer
    }
  }
  return lessonTask(series.find(lesson => lesson.id === startId) ?? series[0])
}

export function suggestToday(works: WorkSummary[]) {
  const last = works.find(work => work.finished &&
    (work.mode === 'baseline' || work.mode === 'lesson' || work.mode === 'transfer'))
  if (!last) return baselineTask
  const start = last.placement && placements[last.placement]
  const lesson = start && lessons.find(item => item.id === start.next)
  return suggestPractice(lesson?.genre ?? last.genre ?? 'narrative', works, lesson?.id)
}

// Original short prompts, separate from the graded course and its independent transfer tasks.
const warmups: [string, string, string, Genre][] = [
  ['猜猜是什么', 'Describe something in your bag without naming it.', '给我两条线索，让我猜。', 'description'],
  ['慢动作', 'Think of a time you almost fell. What did your hands and feet do?', '把一秒钟的动作慢慢写出来。', 'narrative'],
  ['小小发明家', 'Invent a button for your desk. What does it do?', '给一个神奇的按钮写说明。', 'explanation'],
  ['我想推荐', 'Which game should we play at recess? Give a reason.', '说服朋友选你最爱的游戏。', 'persuasion'],
  ['角色来信', 'Ask a character in your favorite book a question. Why did you choose it?', '从故事中找一个想问清楚的地方。', 'response'],
  ['消失的声音', 'You wake up and the world is silent. What do you notice first?', '写一个让人想继续读的开头。', 'creative'],
  ['窗边观察', 'Watch a tree for one minute. Write two things you can see moving.', '记下真实看到的变化。', 'research'],
  ['换个词', 'A dog went past. Tell me how it moved without using “went”.', '换一个能让人看到动作的词。', 'description'],
  ['无声的心情', 'Show how you felt before a surprise. Do not name the feeling.', '用一个小动作写出心情。', 'narrative'],
  ['教给新朋友', 'How do you get ready for school? Explain it in order.', '按顺序介绍早晨做的事。', 'explanation'],
  ['我的选择', 'Would you rather live in a tree house or on a boat? Why?', '给选择加上具体的理由。', 'persuasion'],
  ['故事之后', 'What would you change about the ending of a story you know?', '说明为什么想改这个结尾。', 'response'],
  ['铅笔开口了', 'Your pencil whispers a secret. What does it say?', '试着用对话让铅笔开口。', 'creative'],
  ['采访一分钟', 'Ask someone about a childhood game. Report what you learned.', '说清你采访了谁、听到了什么。', 'research'],
]

export function dailyTask(day: string): WritingTask {
  const index = calendarDayDiff('2026-01-01', day)
  const [title, prompt, goal, genre] = warmups[((index % warmups.length) + warmups.length) % warmups.length]
  return { ...blank, ...genreGuides[genre], id: 'daily-' + day, mode: 'daily', title, prompt, goal, genre }
}

const readingGenres: Record<string, Genre> = {
  'famous-place-writing': 'description',
  'place-description-writing': 'description',
  'new-gadget-email': 'explanation',
  'natural-disaster-writing': 'narrative',
  'natural-wonder-letter': 'persuasion',
  'mystery-paragraph': 'narrative',
  'folk-tale-writing': 'creative',
  'perfect-job-writing': 'description',
  'ambition-article': 'explanation',
  'famous-person-paragraph': 'description',
  'amazing-kid-caption': 'persuasion',
}

export function readingTask(key: string, section: ReadingWritingSection): WritingTask {
  const genre = readingGenres[section.id] ?? null
  const criteria = genre ? genreGuides[genre].revise : []
  return {
    id: 'houhai-' + key + '-' + section.id,
    mode: 'houhai', genre, readingKey: key,
    title: section.title, prompt: section.prompt, goal: '按课文里的写作要求，用自己的话完成。',
    model: section.modelAnswer.join('\n'), notice: '找一找范例怎样回应题目，再试试自己的写法。',
    plan: section.questions, words: section.suggestedWords,
    revise: [...criteria, '回到题目，检查有没有漏掉的要求。'],
  }
}

export function startContent(task: WritingTask): WritingContent {
  const guided = task.mode === 'lesson' || task.mode === 'houhai'
  const firstDay = task.course?.weeks[0].days[0]
  return {
    task, title: '', author: '', body: '', notes: task.plan.map(() => ''),
    stage: guided || firstDay?.[3] === 'note' ? 'plan' : 'draft',
    ...(task.course ? {
      lessonDates: [],
      journal: { response: '', choices: {}, examples: [], entries: [] },
    } : {}),
    support: guided ? ['plan'] : task.inspiration ? ['material'] : [], checked: [], traits: [], reflection: '',
    firstDraft: null, revisedDraft: null, placement: null,
  }
}

export function withSupport(list: Support[], value: Support) {
  return list.includes(value) ? list : [...list, value]
}

export function moveTo(content: WritingContent, stage: Stage): WritingContent {
  const { body, firstDraft, revisedDraft } = content
  return {
    ...content, stage,
    support: stage === 'plan' ? withSupport(content.support, 'plan') : content.support,
    firstDraft: ['revise', 'edit', 'publish'].includes(stage) ? firstDraft ?? body : firstDraft,
    revisedDraft: content.stage === 'revise' && (stage === 'edit' || stage === 'publish')
      ? body
      : revisedDraft,
  }
}

export const editingChecks = [
  '句首、名字和单独的 I 都用了大写吗？',
  '读到停顿的地方，有合适的标点吗？',
  '从最后一个词往前看，拼写都对吗？',
]

export function reviewTraits(task: WritingTask): Trait[] {
  if (task.grade === 1) {
    return ['ideas', task.genre === 'description' ? 'words' : 'organization', 'conventions']
  }
  if (task.grade === 2) {
    return ['ideas', 'organization', task.genre === 'persuasion' ? 'voice' : 'words', 'conventions']
  }
  return ['ideas', 'organization', 'voice', 'words', 'fluency', 'conventions']
}

export const traitQuestions: Record<Trait, string> = {
  ideas: '我有具体的细节',
  organization: '读者能跟上我的顺序',
  voice: '能读出我自己的想法和语气',
  words: '我选了准确、生动的词',
  fluency: '读起来很顺口',
  conventions: '我检查过大小写、拼写和标点',
}
