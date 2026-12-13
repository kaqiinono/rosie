import { writingStats } from '../coach/analysis'
import { focusTask, isCurriculumWork, latestTopics } from '../independence/practice'
import { challengeList, newestFirst } from '../independence/challenges'
import type { Grade, Trait, WorkSummary } from '../types'

export interface Drafts { id: string; first: string | null; final: string }

// Same-topic retakes are useful for comparison but cannot establish recurrence.
// For challenges only the first collected response counts.
export function familySamples(grade: Grade, works: WorkSummary[]) {
  const topics = latestTopics(works.filter(work => work.task_grade === grade && isCurriculumWork(work)))
  const firsts = challengeList(grade, works).flatMap(item => item.first ? [item.first] : [])
  return [...topics, ...firsts].sort(newestFirst).slice(0, 8)
}

const rules = {
  pronoun: {
    label: '单独出现了小写 i', skill: 'conventions',
    title: '把自己写进故事',
    prompt: 'Tell a friend what you did when the lights went out. Write about yourself.',
    goal: '讲讲灯灭时你做了什么。写完圈出指自己的那个字母。',
    check: '表示自己的 I 都大写了吗？',
  },
  double: {
    label: '有相邻重复的小词', skill: 'conventions',
    title: '一个词读一拍',
    prompt: 'Describe a lost toy and say where you found it. Read slowly, one word at a time.',
    goal: '讲讲玩具失而复得的事。指着每个词慢慢读，听听有没有多出来的一拍。',
    check: '连用两遍的词，都是我想强调的吗？',
  },
  openings: {
    label: '连续三句用了同一个开头词', skill: 'fluency',
    title: '换个开头说一说',
    prompt: 'Describe a busy playground. Start one sentence with a sound or a place.',
    goal: '写操场上的热闹场景，试着换一个句子开头，读给自己听。',
    check: '原先的节奏和新节奏，哪一个更像现场？',
  },
  vague: {
    label: '同一个评价词用了至少两次', skill: 'words',
    title: '让读者猜我的感受',
    prompt: 'Write about a surprise. Use a sound or a movement to show how it felt.',
    goal: '挑一个动作或声音，让读者猜到你见到惊喜时的感受。',
    check: '读者能从哪个细节猜到我的感受？',
  },
} satisfies Record<string, { label: string; skill: Trait; title: string; prompt: string; goal: string; check: string }>

type Marker = keyof typeof rules

function markers(text: string): Partial<Record<Marker, string>> {
  const openings = text.trim().split(/[.!?]+(?:["”']|\s)+/)
    .map(sentence => sentence.match(/^[\s"'“]*([a-z]+)/i)?.[1]?.toLowerCase())
  const start = openings.find((word, i) => word && i > 1 && word === openings[i - 1] && word === openings[i - 2])
  const evaluations: string[] = text.toLowerCase().match(/\b(?:good|nice|great|bad|cool|fun)\b/g) ?? []
  return {
    pronoun: text.match(/\bi\b/)?.[0],
    double: text.match(/\b(the|a|an|my|your|to|and|is|are|in|on)[ \t]+\1\b/i)?.[0],
    openings: start,
    vague: evaluations.find((word, i) => evaluations.indexOf(word) < i),
  }
}

const normalize = (s: string) => s.trim().replace(/\s+/g, ' ')

export function observe(samples: WorkSummary[], drafts: Drafts[], grade: Grade, works: WorkSummary[]) {
  const rows = samples.flatMap(work => {
    const draft = drafts.find(item => item.id === work.id)
    if (!draft?.final?.trim()) return []
    const first = draft.first?.trim()
    const changes = first ? {
      changed: normalize(first) !== normalize(draft.final),
      before: writingStats(first, '').wordCount, after: writingStats(draft.final, '').wordCount,
    } : null
    return [{ work, changes, marks: markers(draft.final), text: normalize(draft.final) }]
  })
  const findings = (Object.keys(rules) as Marker[]).flatMap(code => {
    const rule = rules[code]
    const examples = rows.filter(row => row.marks[code])
    if (new Set(examples.map(row => row.work.task_key)).size < 2 ||
      new Set(examples.map(row => row.text)).size < 2) return []
    const base = focusTask(grade, rule.skill, null, 'review-' + code)
    const task = {
      ...base, title: rule.title, goal: rule.goal, revise: [rule.check],
      pages: undefined,
      prompt: rule.prompt + (grade >= 5 ? ' Shape the paragraph for a reader who was not there.' : ''),
    }
    // Older review keys also included the ID of the newest piece of evidence.
    const attempts = works.filter(work => work.task_grade === grade && work.mode === task.mode &&
      work.genre === task.genre && (work.task_key === task.id || work.task_key.startsWith(task.id + '-')))
      .sort(newestFirst)
    const previous = attempts.find(work => work.finished)
    const draft = attempts.find(work => !work.finished)
    return [{ code, label: rule.label, task, previous, draft,
      evidence: examples.map(row => ({ work: row.work, phrase: row.marks[code] })) }]
  })
  const comparable = rows.flatMap(row => row.changes ? [{ work: row.work, ...row.changes }] : [])
  return {
    count: rows.length, comparable, changed: comparable.filter(row => row.changed).length,
    findings: findings.sort((a, b) => b.evidence.length - a.evidence.length),
  }
}
