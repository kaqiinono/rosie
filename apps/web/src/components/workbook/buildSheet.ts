import { textbookStrokeNames } from '@rosie/chinese/special-bank'
import { dailyWordScope, wordSamples } from '@rosie/chinese/daily-word-scope'
import { isGuide, pageChoices, pageLabel, regionPolicy, type Page } from '@rosie/workbook'
import { sheets, type Question, type Sheet } from '../workbook-preview/sheets'
import { readingQuestions } from './reading'
import { isSentenceRegion } from '@/lib/workbook-answer'

// 按已发布的分区下标或选择题下标覆盖印刷错误，保留原卷、作答坐标和题序。
const printFixes: Record<string, Record<number, Question['printFixes']>> = {
  'g2a-math-6': { 0: [{ box:[434,165,19,21], text:'积', size:18 }] },
  'g2a-math-9': { 1: [
    { box:[157,267,19,22], text:'吃', size:18 },
    { box:[219,267,18,22], text:'粒', size:18 },
  ] },
  'g2a-math-13': { 2: [
    { box:[241,551,273,25], text:'开始时，学生和老师面对面。', size:18 },
  ] },
  'g2a-math-20': { 2: [
    { box:[39,476,341,24], text:'（1）补充“还写了7个钢笔字”，只算一天。', size:17 },
  ] },
  'g2a-math-24': { 5: [{ box:[236,410,59,22], text:'71～79', size:17 }] },
  'g2a-math-38': { 4: [
    { box:[40,838,622,27], text:'（2）牛奶每盒5元，面包每个4元。买3盒牛奶和1个面包共需多少钱？', size:19 },
  ] },
}

// These prompts give only pinyin, without a sentence that could disambiguate the word.
const homophones: Partial<Record<string,string[]>> = {
  带我:['待我'], 队旗:['对齐'], 深处:['身处'], 谷粒:['鼓励'],
  升起:['生起'], 一位:['一味'], 胜地:['圣地'], 世纪:['事迹','试剂'],
  枝叶:['汁液'], 井沿:['井盐'], 智力:['治理','致力','智利'], 艰苦:['坚苦'],
  战士:['战事'], 会师:['绘师'], 寿命:['受命'], 年轻:['年青'],
  绝迹:['绝技'], 水汽:['水气'], 小河:['小盒'], 当作:['当做'],
}
const readings: Partial<Record<string,string>> = {
  知识:'zhī shi', 镜子:'jìng zi', 名字:'míng zi', 孩子:'hái zi', 爷爷:'yé ye',
  村子:'cūn zi', 被子:'bèi zi', 极了:'jí le',
}

// 保留原格序号，多解题也只比对必写位置。单元卷按期末范围，不按页码推算课次。
function dailyDictation(q: Question, word: string, day: number): Question {
  const { outside, early } = dailyWordScope(word, day)
  const given = Array.from(word, c => outside.includes(c) ? c : '')
  const mark = outside ? '含选写字' : early ? '课次提前 · 期末必写' : ''
  const repeat = wordSamples.some(sample => sample.words.includes(word))
  // 先按原卷词确定格位。同音词必须和给出的每个字相符，才能取其余格判分。
  const accepted = [word, ...(homophones[word] ?? [])].filter(variant => {
    const chars = Array.from(variant)
    return chars.length === given.length && given.every((char, i) => !char || char === chars[i])
  })
  const required = accepted.map(variant => Array.from(variant).filter((_, i) => !given[i]).join(''))
  return {
    ...q, daily: { word, given, mark },
    reference: accepted.join(' / '),
    title: q.title + (repeat ? ' · 样题复现' : ''),
    match: q.reviewOnly ? undefined : ([value]) => required.includes(value),
  }
}

function dictation(page: Page, answer: string, box: Question['crop']): Question {
  const daily = /^g2a-cn-\d+$/.test(page.key)
  const unit = page.key.startsWith('g2a-cn-unit-words-')
  const above = unit ? 29 : 23
  const reading = daily ? readings[answer] : undefined
  const reviewOnly = daily && answer === '几掌' ? '这个拼音缺少上下文。' :
    reading ? '卷面注音有出入，第二个字读轻声。' : undefined
  const q: Question = {
    title:'根据拼音写词语' + (reading ? ' · ' + reading : ''),
    crop:[box[0]-6,box[1]-above,box[2]+12,box[3]+above+2],
    fields:[{kind:'hanzi',box,count:Array.from(answer).length}], reviewOnly,
    reference: answer, match: reviewOnly ? undefined : ([word]) => word === answer,
  }
  if (unit) return dailyDictation(q,answer,0)
  return daily ? dailyDictation(q,answer,page.page) : q
}

export function buildSheet(page: Page,src: string): Sheet {
  const reading = readingQuestions(page)
  if (reading) return {
    pageKey: page.key, readingPage: page.page, tab: page.group, name: page.group,
    image: { src }, width: 714, questions: reading,
  }
  if (page.sample !== null) {
    const sheet = sheets[page.sample]
    const questions = page.key === 'g2a-cn-1' ? sheet.questions.map(q =>
      q.title === '看拼音写词语' ? dailyDictation(q,q.reference,page.page) : q
    ) : sheet.questions
    return { ...sheet,pageKey:page.key,questions,image:{src},...(page.key === 'g2a-cn-1' && {name:pageLabel(page),tab:page.group}) }
  }
  if (isGuide(page)) return {
    pageKey:page.key,name:pageLabel(page)+' · 考点清单',tab:page.group,image:{src},width:714,
    questions:[{title:'读一读例题和解题思路',guide:true,crop:[0,0,714,1010],fields:[],reference:''}],
  }
  const fixes = printFixes[page.key]
  const choices = pageChoices(page.key)?.map(({title,crop,box,options,answer,reviewOnly,stroke},i):Question => {
    if (stroke && textbookStrokeNames(stroke.char)[stroke.number - 1] !== answer) {
      throw Error(`「${stroke.char}」的第 ${stroke.number} 笔与笔顺表不一致，请联系管理员复核。`)
    }
    return {
      title,crop,stroke,printFixes:fixes?.[i],fields:[options ? {kind:'choice',box,options,count:1} : {kind:'hanzi',box,count:1}],
      reviewOnly:reviewOnly ?? (answer==='?' ? '这道题有不同理解，请对照原卷讨论。' : undefined),
      reference:answer==='?' ? '' : answer,
      match:parts=>parts[0]===answer,
    }
  })
  const words = page.words.map(([answer,box]) => dictation(page,answer,box))
  const zones: Question[] = page.regions.map(([title,crop],i) => ({
    title:page.key === 'g2a-cn-26' && i === 5 ? '七、找出不同类的词语。' : title,
    crop,printFixes:fixes?.[i],fields:[{kind:'sentence',box:crop,count:1}],region:true,open:true,reference:'',
    regionIndex:i, sentenceBoard:isSentenceRegion(page.key,i), ...regionPolicy(page.key,i),
  }))
  const questions = choices ?? [...words,...zones]
  if (!questions.length) throw Error('本页尚未配置作答区')
  return {pageKey:page.key,tab:page.group,name:pageLabel(page),width:714,image:{src},questions}
}
