import type { CourseCheck } from './types'

// Write Source Assessment Grade 3 (ISBN 978-0-547-48493-8), Part 3.
// Original one-paragraph prompts in test order. Rubrics: Student Edition pp. 108–109, 160–161.
export const checks3: CourseCheck[] = [
  {
    source: 'Assessment p. 19', genre: 'narrative', title: '还想再来一次',
    prompt: 'Think of a time you had so much fun that you wanted another turn. Tell the story in one paragraph, from the start of your turn to the end.',
    goal: '用一段话讲一次玩得特别开心的经历，让人看出你为什么还想再来一次。',
    plan: [
      '轮到你时，你在哪里，准备做什么？',
      '你做的第一个动作是什么？',
      '哪一刻最有意思？当时你看见或听见了什么？',
      '这一轮结束时，你说了什么或做了什么？',
    ],
    revise: [
      '读者能讲出我先做了什么、接着发生了什么、最后怎样了吗？',
      '哪一个动作或声音让人感受到我的快乐？',
    ],
  },
  {
    source: 'Assessment p. 27', genre: 'explanation', title: '从教室到操场',
    prompt: 'A new classmate wants to find the playground. Write one paragraph explaining how to get there from your classroom. Name things to look for along the way.',
    goal: '用主题句点明起点和终点，再按行走顺序说明路线，让新同学能认路。',
    plan: [
      '第一句怎样说清楚从哪里走到哪里？',
      '走出教室先往哪边走？',
      '途中有什么显眼的东西能帮同学认路？经过那里后怎么走？',
      '看见什么就知道到操场了？',
    ],
    revise: [
      '闭上眼睛照着这段话走，哪一步还会拿不准方向？',
      '文中的 here 或 there 能换成更好认的地点吗？',
    ],
  },
  {
    source: 'Assessment p. 35', genre: 'explanation', title: '一天里最喜欢的时光',
    prompt: 'What part of the day do you like best? Write one paragraph naming that time and giving at least three different reasons why you enjoy it.',
    goal: '在一段话里点出最喜欢的时段，用至少三个不同的理由说明你为什么喜欢它。',
    plan: [
      '你每天最期待哪段时间？',
      '这时你能做什么喜欢的事？',
      '身边的人、声音或景色有什么特别？',
      '还有什么让你盼着这段时间到来？',
    ],
    revise: [
      '读完主题句，读者知道我选的是哪段时间吗？',
      '能数出三个不同的理由吗？哪个理由还可以补一个小例子？',
    ],
  },
  {
    source: 'Assessment p. 43', genre: 'narrative', title: '小事变成了游戏',
    prompt: 'Tell about a time you and someone in your family found a fun way to do an everyday task. In one paragraph, show how the fun began, what each of you did and how the task ended.',
    goal: '用一段话讲清一次和家人一起做事的经历，写出平常的小事怎样变得有趣。',
    plan: [
      '你和谁在一起？原本要做什么？',
      '谁先想出了有趣的办法？当时说了什么或做了什么？',
      '另一个人怎么回应？你们接着做了什么？',
      '事情做完时，有哪个画面让你记到了现在？',
    ],
    revise: [
      '从开始做事到最后收尾，读者能分清每个动作是谁做的吗？',
      '读出最有趣的一句，听起来像我自己在讲故事吗？',
      '表示过去动作的词写对了吗？每句话的开头和结尾都检查过了吗？',
    ],
  },
]
