import { supabase } from '@rosie/core'
import { isGuide, pageChoices, pageLabel, regionPolicy, type Page } from '@rosie/workbook'
import { sheets, type Question, type Sheet } from '../workbook-preview/sheets'

export async function pageURL(owner: string,page: Page,signal: AbortSignal,ref?: number) {
  const {data:{session}} = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw Error('请重新登录')
  const response = await fetch('/api/workbook/page?page='+page.key+(ref === undefined ? '' : '&ref='+ref),{
    headers:{Authorization:'Bearer '+session.access_token},signal,cache:'no-store',
  })
  if (!response.ok) throw Error(response.status === 403 ? '本页正在修订' : '题图暂时打不开')
  const blob = await response.blob()
  signal.throwIfAborted()
  return URL.createObjectURL(blob)
}

// These prompts give only pinyin, without a sentence that could disambiguate the word.
const homophones: Partial<Record<string,string[]>> = {
  带我:['待我'], 队旗:['对齐'], 深处:['身处'], 谷粒:['鼓励'],
  升起:['生起'], 一位:['一味'], 胜地:['圣地'], 世纪:['事迹','试剂'],
  枝叶:['汁液'], 井沿:['井盐'], 智力:['治理','致力','智利'], 艰苦:['坚苦'],
  战士:['战事'], 会师:['绘师'], 寿命:['受命'], 年轻:['年青'],
  绝迹:['绝技'], 水汽:['水气'], 小河:['小盒'],
}
const readings: Partial<Record<string,string>> = {
  知识:'zhī shi', 镜子:'jìng zi', 名字:'míng zi', 孩子:'hái zi', 爷爷:'yé ye',
  村子:'cūn zi', 被子:'bèi zi', 极了:'jí le',
}

function dictation(page: Page, answer: string, box: Question['crop']): Question {
  const daily = /^g2a-cn-\d+$/.test(page.key)
  const reading = daily ? readings[answer] : undefined
  const accepted = [answer,...(daily ? homophones[answer] ?? [] : [])]
  const reviewOnly = daily && answer === '几掌' ? '这个拼音缺少上下文。' :
    reading ? '卷面注音有出入，第二个字读轻声。' : undefined
  return {
    title:'根据拼音写词语' + (reading ? ' · ' + reading : ''),
    crop:[box[0]-6,box[1]-23,box[2]+12,box[3]+25],
    fields:[{kind:'hanzi',box,count:Array.from(answer).length}], reviewOnly,
    reference: accepted.join(' / '), match: reviewOnly ? undefined : ([word]) => accepted.includes(word),
  }
}

export function buildSheet(page: Page,src: string): Sheet {
  if (page.sample !== null) return { ...sheets[page.sample],image:{src} }
  if (isGuide(page)) return {
    name:pageLabel(page)+' · 考点清单',tab:page.group,image:{src},width:714,
    questions:[{title:'读一读例题和解题思路',guide:true,crop:[0,0,714,1010],fields:[],reference:''}],
  }
  const choices = pageChoices(page.key)?.map(({title,crop,box,options,answer,reviewOnly}):Question => ({
    title,crop,fields:[{kind:'choice',box,options,count:1}],
    reviewOnly:reviewOnly ?? (answer==='?' ? '这道题有不同理解，请对照原卷讨论。' : undefined),
    reference:answer==='?' ? '' : answer,
    match:parts=>parts[0]===answer,
  }))
  const words = page.words.map(([answer,box]) => dictation(page,answer,box))
  const zones: Question[] = page.regions.map(([title,crop],i) => ({
    title:page.key === 'g2a-cn-26' && i === 5 ? '七、找出不同类的词语。' : title,
    crop,fields:[{kind:'sentence',box:crop,count:1}],region:true,open:true,reference:'',
    regionIndex:i,...regionPolicy(page.key,i),
  }))
  const questions = choices ?? [...words,...zones]
  if (!questions.length) throw Error('本页尚未配置作答区')
  return {pageKey:page.key,tab:page.group,name:pageLabel(page),width:714,image:{src},questions}
}
