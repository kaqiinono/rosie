import type { CourseCheck } from './types'

// Write Source Assessment, Grade 5 (ISBN 978-0-547-48492-1), Part 3 的印刷页。
// 保留两次叙事、机制说明和比较说明的次序。第二次试写自带虚构的换书规则。
export const checks5: CourseCheck[] = [
  {
    source: 'Assessment p. 19',
    genre: 'narrative',
    title: '那一次，大家等我拿主意',
    prompt: 'Tell about a time someone counted on you to make a choice, even a small one. Write a personal essay for your class. Show what led up to the choice, what you did, and how it turned out.',
    goal: '写一次别人信任你、让你做决定的经历，让读者看见你怎样担起责任。',
    plan: [
      '当时你在哪里？谁在等你做决定？',
      '你有哪些选择？哪一点让你犹豫？',
      '你想到了什么，又做了什么？',
      '你的决定给自己或别人带来了什么变化？',
    ],
    revise: [
      '决定之前的事交代清楚了吗？读者知道我为什么这样选吗？',
      '哪个动作或哪句话能让读者看到这个决定的结果？',
      '从事情的起因读到结尾，哪里需要另起一段？',
    ],
  },
  {
    source: 'Assessment p. 27',
    genre: 'explanation',
    title: '换书会的纸票怎么用',
    prompt: 'A visitor wants to try our book swap. Each book you bring earns two tickets. A comic costs one ticket, and a storybook costs three. You can save unused tickets for the next swap. Write an essay explaining how the system works. Show what a visitor who brings two books could do.',
    goal: '给第一次参加换书会的人说明纸票的作用，用一次完整的换书过程解释规则。',
    plan: [
      '纸票把带来的书和想换走的书怎样联系起来？',
      '带来两本书能领多少张票？你是怎么算的？',
      '访客可以选什么书？每种要用掉几张票？',
      '如果还有票没用完，下次能怎么办？',
    ],
    revise: [
      '读者能从开头找到这套规则的用途吗？',
      '沿着例子数一遍，领到的票数等于用掉的加上剩下的吗？',
      '访客知道两种书各要几张票，也知道剩票能留下吗？',
    ],
  },
  {
    source: 'Assessment p. 35',
    genre: 'explanation',
    title: '两种动物怎样移动',
    prompt: 'Choose two animals you have watched. Write a compare-and-contrast essay for a class nature guide. Explain what they have in common when they move and how they move differently. Use details a reader could spot by watching them.',
    goal: '围绕移动方式比较两种动物，用观察到的细节同时说明相似点和不同点。',
    plan: [
      '选哪两种动物？哪一个关于移动的问题能把它们联系起来？',
      '它们都用到什么身体部位，或者都做出什么动作？',
      '从起步、转弯或停下中选一个动作，它们各是怎么做的？',
      '下次观察时，你想提醒读者特别留意什么？',
    ],
    revise: [
      '每次比较都在讲两种动物的同一方面吗？',
      '相同和不同之处都能找到具体的观察证据吗？',
      '读到 they 时，读者能分清我在说哪一种还是两种都在说吗？',
    ],
  },
  {
    source: 'Assessment p. 43',
    genre: 'narrative',
    title: '计划变了的那一天',
    prompt: 'Write a personal essay for a class memory book about a recent day that went differently from what you planned. Bring the reader into the moment the plan changed. Tell what happened next and why that day stayed with you.',
    goal: '写一段难忘的亲身经历，把原来的打算、意外的转折和后来的感受串成一篇故事。',
    plan: [
      '原本以为这一天会怎样度过？',
      '你看见或听见了什么，才发现计划要变？',
      '你和身边的人接着做了什么？',
      '现在回忆起来，哪一个瞬间最清楚？为什么？',
    ],
    revise: [
      '转折前的交代够用吗？有什么可以缩短，给关键一刻留出篇幅？',
      '有没有用一个动作、声音或一句原话写出当时的反应？',
      '结尾能让人明白，这一天为什么值得我记住吗？',
    ],
  },
]
