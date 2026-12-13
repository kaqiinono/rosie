import { freeTask } from '../tasks'
import type { Genre, WritingTask } from '../types'

type Idea = { title: string; prompt: string }

// Start with a short question for younger writers. Both ideas stay available to everyone.
export const ideas: Record<Genre | 'open', [Idea, Idea]> = {
  open: [
    { title: '口袋里的宝贝', prompt: 'What would you keep in a tiny pocket?' },
    { title: '五分钟的礼物', prompt: 'Someone gives you five extra minutes every day. How will you use them?' },
  ],
  description: [
    { title: '雨后的操场', prompt: 'What can you see and hear on the playground after it rains?' },
    { title: '厨房里的香味', prompt: 'Describe a meal through smells and sounds. Can a reader guess what it is?' },
  ],
  narrative: [
    { title: '第一次试一试', prompt: 'Tell about a time you tried something new.' },
    { title: '计划变了', prompt: 'Tell about a day that did not go as planned. When did everything change?' },
  ],
  explanation: [
    { title: '一起玩', prompt: 'How do you play your favorite game?' },
    { title: '给新同学的指南', prompt: 'How can a new student find a good place to read at your school?' },
  ],
  persuasion: [
    { title: '班级吉祥物', prompt: 'Which animal should be our class mascot? Why?' },
    { title: '一块空地', prompt: 'Your school has an empty patch of land. Convince the principal to try your idea for it.' },
  ],
  response: [
    { title: '故事里的朋友', prompt: 'Which book character would you like to play with? Why?' },
    { title: '改变看法的一页', prompt: 'Which scene changed your mind about a character? What made you think again?' },
  ],
  creative: [
    { title: '月亮的假条', prompt: 'The moon wants a night off. Who takes its place?' },
    { title: '寄往明天的信', prompt: 'A letter you wrote tomorrow arrives today. What does it ask you to do?' },
  ],
  research: [
    { title: '窗外来客', prompt: 'Watch a spot outside your window. Which birds or bugs visit it?' },
    { title: '影子日记', prompt: 'Observe the same shadow at different times of day. What changes do your notes show?' },
  ],
}

export function studioKey(genre: Genre | null) {
  return 'studio-' + (genre ?? 'open')
}

export function studioTask(genre: Genre | null, topic: string, idea?: Idea): WritingTask {
  return {
    ...freeTask,
    mode: 'free',
    id: studioKey(genre),
    genre,
    title: topic.trim() || idea?.title || '自由创作',
    prompt: idea?.prompt ?? '',
    goal: '用自己的话写。收录前，还可以给作品换个标题。',
  }
}
