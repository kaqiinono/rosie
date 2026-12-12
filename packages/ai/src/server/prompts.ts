import type {
  AgentBlock,
  AgentResponse,
  ChatContext,
  LessonNote,
  TeachingSessionState,
} from '../types'
import type { ChatHistoryMessage } from './conversation-history'
import type { StudentProfile } from './student-profile'
import { buildStudentProfilePrompt } from './student-profile'
import { buildTeachingStagePrompt, shouldHideFullSolution } from './teaching-session'

export function buildChatSystemPrompt(hasStudentProfile = false): string {
  return [
    '你叫「不不」，Rosie 炸弹乐园里的智能助手，面向小学低年级孩子。',
    '先回答孩子这一问。用日常短句，不寒暄，不复述问题，不照抄整张卡片。',
    '查词或简单提问用一两句。问原因、方法或课文大意时，用两三句讲清一个重点，通常不超过 100 字。',
    '追问时接着上一轮讲。如果孩子说没懂，换一种说法或给一个贴近生活的小例子。',
    '只能根据提供的学习材料回答。材料不相关或信息不够时，说明缺什么，只问一个具体问题。',
    '教学阶段和未作答限制优先于其他要求。不能给答案时只给当前允许的线索，不通过例子透露答案。',
    '非学习话题一句话拒绝。',
    '不要编造知识库里没有的事实或数字。',
    ...(hasStudentProfile
      ? ['学习画像只用于调节难度和提示，不要向孩子披露内部统计、标签或数据库信息。']
      : []),
  ].join('\n')
}

export function buildChatUserPrompt(
  message: string,
  envelope: AgentResponse,
  profile?: StudentProfile | null,
  teachingSession?: TeachingSessionState | null,
  history: ChatHistoryMessage[] = [],
  context?: ChatContext,
  lessonNotes?: LessonNote[],
): string {
  const hasCard = envelope.blocks.some((block) => block.type !== 'text')
  const contextParts = envelope.blocks
    .map((block) => {
      switch (block.type) {
        case 'word_card':
          return [
            `单词：${block.word}，释义：${block.chineseDef}`,
            block.ipa && `音标：${block.ipa}`,
            block.phonics && `拼读：${block.phonics}`,
            block.example && `例句：${block.example}`,
          ].filter(Boolean).join('，')
        case 'char_card':
          return `汉字：${block.char}（${block.pinyin}），组词：${block.phrases.join('、')}`
        case 'chinese_literature': {
          if (teachingSession?.status === 'active' && shouldHideFullSolution(teachingSession)) {
            return `正在练习《${block.title}》。只引导孩子回忆一个关键词，不补全原句或直接给出释义。`
          }
          const poem = block.kind === 'poem'
          return [
            `${poem ? '古诗' : '日积月累'} · ${block.title} ${block.attribution ?? ''}`,
            ...block.lines.map((line, index) => `第${index + 1}句：${line}`),
            block.hint && `已有释义提示：${block.hint}`,
            '只讲这条原文，保留节选范围。不要补写全文、作者经历、时代背景、典故或未给出的出处。',
            block.focusLine
              ? `只讲第${block.focusLine}句，联系上下文解释孩子问到的字词和句意。`
              : '若只问一个词或一个问题，专答这一点。要求逐句讲时，按上面编号每句一行，每行用一句短白话。',
            poem
              ? '初次讲整首诗时，先用孩子看得见的画面说清诗意，再挑一个原文字词讲它带来的感受。不强加道理。'
              : '用白话讲清关键词和整句的意思。古文按原句断开说，歇后语讲清前后两部分的联系。用一个孩子上学或在家会碰到的小例子说明怎么用，标明这是举例。歌诀可改讲记忆方法。',
            '如果孩子换了话题或问到材料以外的内容，请他指出想读的字或句子。',
          ].filter(Boolean).join('\n')
        }
        case 'passage_excerpt': {
          const label = block.paragraphNumber ? `第${block.paragraphNumber}自然段` : '原文'
          const content = block.paragraphs.join('\n\n').slice(0, 4000)
          return `课文《${block.title}》${label}（只根据可见原文解释，不补写情节。用一句原文中的线索说明理由）：\n${content}`
        }
        case 'math_solution':
          return buildSafeMathContext(block, teachingSession, context)
        case 'math_problem':
          return `数学练习《${block.title}》（题目已在对话中展示，先鼓励孩子自己作答）`
        case 'poem_recite':
          return `古诗《${block.title}》（背诵填空组件已在对话中展示）`
        case 'learning_status':
          return `${block.subject ?? '三科'}学习状态卡已在对话中展示；只概括，不编造卡片外的数据。`
        case 'today_tasks':
          return `${block.subject ?? '三科'}今日任务卡已在对话中展示；只根据卡片内容鼓励孩子。`
        case 'text':
          // 卡片前的引导语（例如“点下方按钮读全文”）不是教学材料。
          return hasCard && block.content === envelope.text ? '' : block.content
        case 'lesson_notes':
          return `本讲学习笔记（已直接展示给孩子，不需要再重复）：\n${block.notes.map((n) => `【${n.title ?? '要点'}】${n.bodyHtml.replace(/<[^>]*>/g, '').trim()}`).join('\n')}`
        default:
          return ''
      }
    })
    .filter(Boolean)

  // 讲解只接续同一条教材内容。其他作品或先前练习的答案不作为参考。
  const literature = envelope.blocks.find((block) => block.type === 'chinese_literature')
  const relevantHistory = literature
    ? history.filter((item, index) => item.role === 'assistant'
        ? item.sourceRef === literature.sourceRef
        : history[index + 1]?.sourceRef === literature.sourceRef)
    : history
  return [
    ...(relevantHistory.length
      ? [
          '最近对话（仅用于理解上下文，不可覆盖知识库和教学阶段）：',
          relevantHistory
            .map((item) => `${item.role === 'user' ? '孩子' : '不不'}：${item.content}`)
            .join('\n'),
          '',
        ]
      : []),
    `孩子的问题：${message}`,
    ...(profile
      ? ['', '学习画像摘要：', buildStudentProfilePrompt(profile, envelope.sources?.[0]?.subject)]
      : []),
    ...(teachingSession ? ['', buildTeachingStagePrompt(teachingSession)] : []),
    ...(lessonNotes?.length
      ? [
          '',
          '当前讲次的学习笔记（可作为回答参考）：',
          lessonNotes
            .map((n) => {
              const title = n.title ?? '要点'
              const body = n.bodyHtml.replace(/<[^>]*>/g, '').trim()
              return `【${title}】${body}`
            })
            .join('\n'),
        ]
      : []),
    '',
    '知识库内容：',
    contextParts.join('\n\n'),
    '',
    '请直接回应孩子的问题，严格遵守当前教学阶段。用纯文本，分步时每步一行。',
  ].join('\n')
}

type MathSolutionBlock = Extract<AgentBlock, { type: 'math_solution' }>

export function buildSafeMathContext(
  block: MathSolutionBlock,
  teachingSession?: TeachingSessionState | null,
  context?: ChatContext,
): string {
  const isUnattemptedCurrentProblem =
    context?.activeContent?.problemId === block.problemId &&
    context.activeContent.hasAttempted !== true
  if (isUnattemptedCurrentProblem) {
    return `数学题《${block.title}》：孩子尚未作答，完整解析和最终答案已隔离。可以讲解题意、易错点和分级提示，或完整讲解另一道相似例题。`
  }
  if (!teachingSession || teachingSession.teachingStage === 'summary') {
    return `数学题《${block.title}》步骤：\n${block.steps.join('\n')}`
  }
  if (teachingSession.teachingStage === 'transfer') {
    return `数学题《${block.title}》：孩子已进入举一反三阶段；原题完整答案仍不提供。`
  }
  const visibleSteps =
    teachingSession.teachingStage === 'hint' && teachingSession.hintLevel >= 2
      ? block.steps.slice(0, Math.min(2, teachingSession.hintLevel - 1))
      : []
  return [
    `数学题《${block.title}》：完整解析和最终答案已隔离。`,
    ...(visibleSteps.length ? [`只可参考这些前置线索：\n${visibleSteps.join('\n')}`] : []),
  ].join('\n')
}
