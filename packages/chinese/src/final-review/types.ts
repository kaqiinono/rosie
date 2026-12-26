import type { WritingStory } from './picture-writing'

export const topics = {
  recognize: ['生字认读', '看字拼音，选出声调'],
  words: ['看拼音写词', '词语表、生字组词、缺字补练'],
  writing: ['字形与书写', '部首、笔画、笔顺、组词'],
  polyphone: ['多音字', '都、号、铺、盛、似、冲……'],
  confusable: ['易混字', '形近字、同音字、偏旁辨义'],
  vocabulary: ['词语积累', '量词、搭配、近反义词、词形'],
  sentence: ['句子与关联词', '选词、仿写、合句、标点'],
  dictionary: ['查字典', '音序、部首、除部首几画'],
  recite: ['古诗与积累', '古诗、日积月累、课文背诵'],
  text: ['课文理解', '每课讲什么，怎么复述'],
  reading: ['阅读理解', '分段、找信息、推断、说理由'],
  expression: ['口语与写话', '讲清经过、观察画面、写完整'],
} as const

export type ReviewTopic = keyof typeof topics

export type ReviewItem = {
  id: string
  rewardTarget?: string
  topic: ReviewTopic
  unit: number
  lessonKey?: string
  group: string
  title: string
  study: string
  tip: string
  prompt: string
  story?: WritingStory
  passage?: string
  choices?: string[]
  answer: string
  priority?: 'core' | 'extra'
  oral?: boolean
  /** 直接保留课内音或词内音。题面和例句不参与判分。 */
  spelling?: { readings: string[]; context: string; lesson: string }
  source?: string
  write?: boolean
  ink?: boolean
  frequent?: boolean
  outside?: string
  /** 每日练选练按 title 的字序逐格显示。answer 只含已学写的字，纯认读时为空。 */
  dailySyllables?: string[]
}
