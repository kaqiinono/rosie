import type { CourseCheck } from './types'

// Write Source Assessment, Grade 4 (HMH, ISBN 978-0-547-48494-5).
// The copyright page does not specify a year.
// Original short-essay prompts follow the Part 3 sequence on printed p. 9.
export const checks4: CourseCheck[] = [
  {
    source: 'Assessment p. 19',
    genre: 'narrative',
    title: '那次出门，我停下了脚步',
    prompt: 'Tell the story of a visit when something caught your attention. Where were you going? What made you stop, and what did you do next? Show why you still remember that moment.',
    goal: '写一篇记叙短文，按先后顺序讲清一次出门时的发现和你的反应。',
    plan: [
      '那天你去了哪里？原本打算做什么？',
      '什么声音、动作或景象让你停了下来？',
      '你接着做了什么？又发现了什么？',
      '离开时，你还在想什么？',
    ],
    revise: [
      '读者能跟着我从到达那里一直走到离开吗？',
      '哪处细节能让读者明白我为什么停下脚步？',
      '讲那天的事时，我用对了动词的过去式吗？',
    ],
  },
  {
    source: 'Assessment p. 27',
    genre: 'explanation',
    title: '我有一个小窍门',
    prompt: 'Write a short guide for a beginner who wants to learn a skill you know well. Explain how you do it. Give a tip for the hardest step and explain why it works.',
    goal: '写一篇说明短文，分步介绍一项拿手的本领，用具体例子讲透一个难点。',
    plan: [
      '初学者读完这篇文章能学会做什么？',
      '动手前要准备什么？从哪一步开始？',
      '哪一步最容易出错？你是怎样做的？',
      '用了这个窍门，会看到什么变化？怎样知道自己做成了？',
    ],
    revise: [
      '开头点明了要教的本领吗？',
      '读者按顺序试做时，会发现漏了哪个动作吗？',
      '我写清了窍门能解决什么问题吗？',
    ],
  },
  {
    source: 'Assessment p. 35',
    genre: 'explanation',
    title: '带新同学玩一轮',
    prompt: 'A new classmate wants to join your favorite game. Write a short guide that explains the goal and how to get ready. Use an example from one round to show how a rule works. Explain when the game ends.',
    goal: '分段说明一种游戏的玩法，用一轮游戏里的具体情形解释一条规则。',
    plan: [
      '游戏叫什么？玩家要努力达成什么目标？',
      '需要几个人、哪些物品或多大的地方？',
      '游戏开始后，玩家要做什么？举个例子说明接下来会怎样。',
      '怎样判断游戏结束？怎么知道结果？',
    ],
    revise: [
      '新同学读完开头就知道玩什么、怎样开始吗？',
      '例子里谁做了什么，按规则会发生什么，都说清楚了吗？',
      '结尾说的游戏结果和开头的目标对得上吗？',
    ],
  },
  {
    source: 'Assessment p. 43',
    genre: 'narrative',
    title: '两个人才有的故事',
    prompt: 'Write a true story about a time you and a friend made an ordinary day special. Tell how it began and what each of you did. Slow down at the moment you remember best. How did the day end?',
    goal: '写一篇记叙短文，用两个人的动作或对话，写出平常的一天怎样变得难忘。',
    plan: [
      '开始时，你和朋友在哪里做什么？',
      '谁先有了一个点子，或做了一件意想不到的事？',
      '另一个人怎么回应？你们接着一起做了什么？',
      '哪一刻你记得最清楚？当时你看见或听见了什么？',
      '这件事怎样收尾？现在想起来是什么感觉？',
    ],
    revise: [
      '每次换人说话或行动，读者都知道是谁吗？',
      '最难忘的一刻，有没有一个能让人看见或听见的细节？',
      '结尾能让读者感受到这位朋友给那天带来的不同吗？',
    ],
  },
]
