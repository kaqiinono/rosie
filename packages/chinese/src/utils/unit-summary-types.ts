/** 页码为扫描件的连续印刷页码。认写栏按 目标字|原标音|原例词 保存。 */
export interface SummaryPage {
  page: number
  section: string
  lessonKey?: string
  items: string[]
}

export interface SummaryItem {
  key: string
  section: string
  label: string
  alsoIn?: string[]
  dictationOrder?: number
  pinyin?: string
  detail?: string
  examples?: string[]
  lesson?: string
  sources: string[]
  difference?: string
  /** 教学数据本身有缺漏或冲突，修改来源前不能签认或展示给学生。 */
  blocked?: string
  /** 未裁定的参考资料只供审核。 */
  candidate?: boolean
}

export interface ReviewRecord {
  version: string
  decision: 'approved' | 'revise' | 'archived'
  note: string
  reviewedAt: string
  changed: boolean
}

export interface SummaryRow extends SummaryItem {
  hash: string
  review?: ReviewRecord
  unit?: number
  /** 仅原始听写词可由管理员移出听写。 */
  canArchive?: boolean
  /** 仅供家长查看已移出听写的原始资料及历史意见。 */
  archived?: true
  /** 仅返回给审核管理员，不计入内容指纹或人工审核记录。 */
  check?: { kind: 'matched' | 'reading' | 'source'; detail: string }
}

export type BookReviewRow = SummaryRow & { unit: number }

export interface SummaryResponse {
  items: SummaryRow[]
  canReview: boolean
  held: number
  checklistWords?: number
}
