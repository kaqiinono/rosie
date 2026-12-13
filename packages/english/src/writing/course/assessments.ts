import { matchesTask, type WorkSummary, type WritingTask } from '../types'
import type { CourseCheck, CourseGrade } from './types'
import { checks3 } from './checks3'
import { checks4 } from './checks4'
import { checks5 } from './checks5'
import { checks6 } from './checks6'

// G1 and G2 use the Part 3 sequence and printed Assessment pages below.
// Higher grades carry their own references alongside the original prompts.
// The suggested points in the course are scheduling choices, not grading cutoffs.
const milestones = [
  { name: '起点试写', week: 0, page: '19' },
  { name: '阶段一', week: 12, page: '27' },
  { name: '阶段二', week: 24, page: '35' },
  { name: '学年回看', week: 36, page: '43' },
]

type Sample = [title: string, prompt: string, goal: string, focus: string]
const samples: Record<1 | 2, Sample[]> = {
  1: [
    ['让朋友笑了', 'Tell about a time you made someone smile. Write a short paragraph.',
      '写一次你让别人开心的经历。', '读者知道当时和你在一起的是谁吗？'],
    ['教我一个小本领', 'Teach a friend how to make a paper toy or do a simple trick. Write the steps in a paragraph.',
      '选一个小本领，用一段话教会朋友。', '每一步都有一个能跟着做的动作吗？'],
    ['小小值日生', 'Explain how to do a classroom job you know well. Write a paragraph for a new student.',
      '给新同学介绍一项值日任务。', '同学知道第一步和最后一步各是什么吗？'],
    ['没想到的那一刻', 'Write a paragraph about a time you discovered something you did not expect.',
      '写一次让你惊奇的发现。', '读者知道哪件事让你感到惊奇吗？'],
  ],
  2: [
    ['一起玩的那一天', 'Tell about a time you had fun with another person. Write one paragraph about what happened.',
      '用一段话讲一次和别人一起度过的快乐时光。', '从开头到结尾，读者能跟上你的经历吗？'],
    ['我的小点心', 'Explain how to put together a snack you like. Write a paragraph for a class cookbook.',
      '为班级食谱写一个说明段落。', '材料和做法都写清楚了吗？'],
    ['课间一起玩', 'Explain how to play a game with a new classmate. Write one clear paragraph.',
      '用一个段落教新同学玩一种游戏。', '写清了规则和怎样结束游戏吗？'],
    ['我第一次成功', 'Tell about a time you finally managed to do something difficult. Write a narrative paragraph.',
      '用一段话讲清一次从尝试到成功的经历。', '哪个细节让读者看出你的变化？'],
  ],
}

const checks: Record<3 | 4 | 5 | 6, CourseCheck[]> = {
  3: checks3, 4: checks4, 5: checks5, 6: checks6,
}

export function assessments(grade: CourseGrade) {
  return milestones.map(({ name, week, page }, index) => {
    if (grade !== 1 && grade !== 2) {
      const { source, ...sample } = checks[grade][index]
      const task: WritingTask = {
        ...sample, id: `ws-check-g${grade}-${index}`, grade, mode: 'daily',
        assessment: name, pages: source, model: '', notice: '', words: [],
      }
      return { week, name, task }
    }
    const [title, prompt, goal, focus] = samples[grade][index]
    const story = index === 0 || index === 3
    const task: WritingTask = {
      id: `ws-check-g${grade}-${index}`, grade, title, prompt, goal, mode: 'daily',
      assessment: name, pages: 'Assessment p. ' + page, genre: story ? 'narrative' : 'explanation',
      model: '', notice: '', words: [],
      plan: story
        ? ['当时你和谁在一起？', '一开始发生了什么？', '后来有什么变化？', '最后呢？']
        : ['要讲清什么？', '从哪一步开始？', '接下来怎么做？', '怎样知道做完了？'],
      revise: [
        focus,
        story ? '我写的细节都和同一件事有关吗？' : '读者可以照着这些步骤做一遍吗？',
      ],
    }
    return { week, name, task }
  })
}

// Preserve the course order even if a child returns to an earlier prompt.
// The shelf is newest first. A new draft never displaces a published attempt.
export function assessmentPairs(grade: CourseGrade, works: WorkSummary[]) {
  const stages = assessments(grade).map(({ name, week, task }) => {
    const attempts = works.filter(work => matchesTask(work, task))
    return {
      name, week, task,
      editions: attempts.filter(work => work.finished),
      draft: attempts.find(work => !work.finished),
    }
  })
  return (['narrative', 'explanation'] as const).map(genre => ({
    genre,
    stages: stages.filter(stage => stage.task.genre === genre),
  }))
}
