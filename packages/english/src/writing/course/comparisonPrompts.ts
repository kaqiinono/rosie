import type { CourseGrade } from './types'

export const comparisonPrompts: Record<CourseGrade, Record<'narrative' | 'explanation', {
  question: string
  practice: string
}>> = {
  1: {
    narrative: {
      question: '哪句话写出了谁笑了，哪句话写出了你发现了什么？',
      practice: '想一件今天的小事，写一句话说清谁做了什么。',
    },
    explanation: {
      question: '读读两篇的第一步，你的手要先做什么？',
      practice: '选一件小事，用两句话告诉朋友先做什么，再做什么。',
    },
  },
  2: {
    narrative: {
      question: '两篇里，哪些动作让你看出玩得开心或终于成功了？',
      practice: '写下你学本领时的两个动作，一个写刚开始，一个写学会后。',
    },
    explanation: {
      question: '点心做好了，游戏结束了，两篇里各是哪句话告诉你的？',
      practice: '挑一个游戏，写一句话让新朋友知道什么时候算玩完一轮。',
    },
  },
  3: {
    narrative: {
      question: '两次好玩的经历里，各有哪个动作或声音让你想再来一次？',
      practice: '选一个好玩的瞬间，写出一个人做了什么，另一个人怎么回应。',
    },
    explanation: {
      question: '两篇的开头分别告诉你要去哪里、最喜欢哪段时间了吗？',
      practice: '选一天里的另一段时间，先点明时间，再用一个小例子说说喜欢它的理由。',
    },
  },
  4: {
    narrative: {
      question: '回到两篇里最难忘的那一刻，你分别写出了什么声音或动作？',
      practice: '把一个难忘的瞬间放慢，用两句话写下你听见的声音和紧接着做的动作。',
    },
    explanation: {
      question: '学本领时的难点和游戏里的一条规则，你分别用了什么例子来讲清楚？',
      practice: '挑一条容易弄混的游戏规则，举例写出玩家做了什么、按规则会怎样。',
    },
  },
  5: {
    narrative: {
      question: '做出决定和计划改变时，你分别用哪个动作或哪句话写出了自己的反应？',
      practice: '选一次临时改变主意的经历，用三句话串起原来的打算、改变的原因和你的行动。',
    },
    explanation: {
      question: '哪组数字能帮读者核对换书的规则，哪对动作能让读者看出两种动物的不同？',
      practice: '选两种你见过的动物，写出它们完成同一个动作时的一处相同和一处不同。',
    },
  },
  6: {
    narrative: {
      question: '读完两篇的结尾，哪个细节让你仿佛又听见笑声，哪个细节让你想重温那几分钟？',
      practice: '选一段想留住的回忆，写两句结尾，让开头的一个声音或动作再次出现。',
    },
    explanation: {
      question: '对照两篇开头的目标，最后的检查各能帮读者发现什么问题？',
      practice: '选一个容易出错的步骤，写清做完后怎么检查，以及发现问题后怎样补救。',
    },
  },
}
