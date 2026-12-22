import { UNITS } from '../utils/g2a/units'
import type { ReviewItem } from './types'

type LanguageTopic = 'polyphone' | 'confusable' | 'vocabulary' | 'sentence' | 'dictionary'

// 课次与知识点合成固定题键。选项首项是答案，单个字符串是口头题的参考示例。
export function languageGroup(topic: LanguageTopic, group: string, defaultPriority?: ReviewItem['priority']) {
  return (
    key: string, title: string, study: string, tip: string, prompt: string,
    response: [string, string, string, ...string[]] | string, priority = defaultPriority,
  ): ReviewItem => {
    const [bookUnit, lesson] = key.split('-')
    const unit = Number(bookUnit.slice(1))
    const source = UNITS[unit - 1].lessons.find(entry => lesson === 'garden'
      ? entry.kind === 'garden'
      : entry.lesson === Number(lesson.slice(1)))?.title
    return {
      id: `lang-${topic}-${key}`, topic, unit, lessonKey: `${bookUnit}-${lesson}`,
      group, title, study, tip, prompt, priority, source,
      ...(typeof response === 'string'
        ? { answer: response, oral: true }
        : { answer: response[0], choices: response }),
    }
  }
}
