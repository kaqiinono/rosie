import { fileURLToPath } from 'node:url'

// 已核对的中文版扫描本。每个正文单元占两页，印刷页码 = PDF 页码 - offset。
export const BOOKS = {
  essential: { pdf: 'docs/english/剑桥初级英语语法.pdf', maxUnits: 115, firstPdfPage: 21, offset: 7 },
  intermediate: { pdf: 'docs/english/剑桥中级英语语法.pdf', maxUnits: 145, firstPdfPage: 16, offset: 14 },
  advanced: { pdf: 'docs/english/剑桥高级英语语法.pdf', maxUnits: 100, firstPdfPage: 17, offset: 9 },
}

export function pageMapPathFor(book) {
  if (!Object.hasOwn(BOOKS, book)) throw new Error(`未知语法书: ${book}`)
  const suffix = book === 'essential' ? '' : `-${book}`
  return fileURLToPath(new URL(`../grammar-page-map${suffix}.json`, import.meta.url))
}
