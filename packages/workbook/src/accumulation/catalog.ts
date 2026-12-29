import type { Book, Page } from '../index'

export const accumulationId = 'g2a-cn-accumulation'
export const topics = ['梅花', '数九歌', '小儿垂钓', '山水对联', '勤学名句', '立志名句', '夜宿山寺', '处世名言']
export const modes = {
  original: '原题训练', variant: '变式训练', use: '拓展训练', compare: '跨单元辨析', exam: '综合模拟',
}
export type Section = { kind: keyof typeof modes; number: number }

// 原卷按照片导入，练习、暂停和收藏按题组定位。两张图分别对应第 1–5、6–8 单元。
export function accumulationCatalog(book: Book): Book {
  const pages: Page[] = []
  function add(kind: Section['kind'], number: number, title: string, scan?: Page) {
    pages.push({
      key: [book.id, kind, number].join('-'), page: scan?.page ?? number,
      image: scan?.image ?? '', refs: scan?.refs ?? [], sample: null, words: [], regions: [],
      group: modes[kind] + ' · ' + title, accumulation: { kind, number },
    })
  }
  for (const kind of ['variant', 'use', 'original'] as const) {
    topics.forEach((title, i) => add(kind, i + 1, title, kind === 'original' ? book.pages[i < 5 ? 0 : 1] : undefined))
  }
  for (let n = 1; n <= 3; n++) add('compare', n, '第 ' + n + ' 组')
  for (let n = 1; n <= 5; n++) add('exam', n, '第 ' + n + ' 套')
  return { ...book, pages }
}

// 摘要只保留首次结果和复习所需的上海日期，笔迹和本轮顺序只存作答。
export type AccumulationRecord = {
  first: boolean
  lastDay: number
  wrongDay?: number
}
export type AccumulationScores = Record<number, AccumulationRecord>
