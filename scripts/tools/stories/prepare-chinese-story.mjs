#!/usr/bin/env node

import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'

const { values } = parseArgs({ options: {
  input: { type: 'string' },
  summaries: { type: 'string' },
  output: { type: 'string' },
  'pinyin-module': { type: 'string' },
} })

if (!values.input || !values.summaries || !values.output || !values['pinyin-module']) {
  throw new Error('用法：node prepare-chinese-story.mjs --input 草稿.json --summaries 概要.json --output 分册.json --pinyin-module pinyin-pro.cjs')
}

const pinyinModule = await import(pathToFileURL(resolve(values['pinyin-module'])).href)
const pinyin = pinyinModule.pinyin ?? pinyinModule.default?.pinyin
if (typeof pinyin !== 'function') throw new Error('拼音工具须导出 pinyin 函数。')
const readJson = (filename) => JSON.parse(readFileSync(filename, 'utf8'))
const { title, author, description, chapters } = readJson(values.input)
const summaries = readJson(values.summaries)
const han = /\p{Script=Han}/u
const syllable = /^\p{Script=Latin}[\p{Script=Latin}\p{Mark}]*$/u

if (!title?.trim() || !author?.trim() || !description?.trim() || !chapters?.length || summaries.length !== chapters.length) {
  throw new Error('书名、作者、简介或概要数量有误。')
}

function annotate(paragraph, fromBook) {
  if (fromBook && fromBook.length !== paragraph.length) throw new Error('原书拼音与正文长度不一致。')
  const characters = [...paragraph]
  const annotations = Array.from({ length: paragraph.length }, () => null)
  const generated = pinyin(paragraph, { type: 'array', segmentit: 2 })
  let offset = 0
  for (const [index, character] of characters.entries()) {
    if (han.test(character)) {
      const authored = fromBook?.[offset]
      const fallback = generated.length === characters.length ? generated[index] : pinyin(character)
      if (authored && syllable.test(authored)) annotations[offset] = authored
      else if (syllable.test(fallback)) annotations[offset] = fallback
    }
    offset += character.length
  }
  return annotations
}

function formatChapter(chapter, index) {
  const { key, number, title, paragraphs, pinyin: authoredPinyin, glossary } = chapter
  const summary = summaries[index]?.trim()
  if (!key || !title?.trim() || number !== index + 1 || !summary || !paragraphs?.length || paragraphs.some((text) => !text.trim())) {
    throw new Error(`第 ${index + 1} 章的正文、概要或编号有误。`)
  }
  const annotations = paragraphs.map((paragraph, paragraphIndex) => annotate(paragraph, authoredPinyin?.[paragraphIndex]))
  const fields = Object.entries({ key, number, title, summary, paragraphs, glossary: glossary ?? [], pinyin: annotations })
  const body = fields.map(([field, value]) => {
    if (field !== 'pinyin' && field !== 'paragraphs') return `      ${JSON.stringify(field)}: ${JSON.stringify(value)}`
    return `      ${JSON.stringify(field)}: [\n${value.map((entry) => `        ${JSON.stringify(entry)}`).join(',\n')}\n      ]`
  }).join(',\n')
  return `    {\n${body}\n    }`
}

if (new Set(chapters.map(({ key }) => key)).size !== chapters.length) throw new Error('章标识重复。')
const headers = JSON.stringify({ title, author, description }, null, 2).slice(0, -2)
const content = `${headers},\n  "chapters": [\n${chapters.map(formatChapter).join(',\n')}\n  ]\n}\n`
writeFileSync(values.output, content)
console.log(`${title} ${chapters.length} 篇`)
