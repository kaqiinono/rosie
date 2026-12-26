import { accumulationPassages, recitationQuestions } from '../special/recitation'
import type { ChineseWrongRow } from '../hooks/useChineseWrong'
import type { ChineseCharProfile } from '../types/chineseCharData'
import { getBookPinyinWriteWords, getBookPoems } from '../utils/chinese-book-content'
import { isChineseBookSlug, type ChineseBookSlug } from '../utils/chinese-books'
import { charFromKey, charKey, parseMasteryKey } from '../utils/chinese-helpers'
import { soundFavorite, specialFavorite, writingFavorite, type Favorite } from './questions'

export function wrongFavorite(row:ChineseWrongRow, active:ChineseBookSlug,
  profiles:Map<string,ChineseCharProfile>, holds:Record<string,string[]>): Favorite | undefined {
  const parts = row.itemKey.split('::')
  const scoped = isChineseBookSlug(parts[0]) ? parts[0] : undefined
  if (row.itemType === 'char') {
    const book = scoped ?? 'g1b'
    const char = charFromKey(parseMasteryKey(row.itemKey)?.charKey ?? row.itemKey.replace(/::challenge$/, ''))
    if (row.wrongKind === 'stroke') return writingFavorite(book,char)
    const profile = profiles.get(charKey(char,book)) ?? profiles.get(book+'::'+char)
    if (profile?.pinyin) return soundFavorite(book,{...profile,alternatives:profile.pinyinAlt},[])
    return
  }
  const book = scoped ?? active
  const id = scoped ? parts.slice(1).join('::') : row.itemKey
  if (row.itemType === 'phrase') {
    const w = getBookPinyinWriteWords(book,holds[book]).find(word => parts.includes(word.word))
    if (!w) return
    return { book, question_key:'word:'+w.word, category:'看拼音写词', title:w.word+' · '+w.lessonTitle,
      payload:{type:'word',item:{...w,id,unitLessonNo:null,bookLessonNo:null}} }
  }
  const poem = row.itemType === 'poem'
  const unit = poem ? getBookPoems(book,holds[book]).find(p => p.id===id)?.unit
    : accumulationPassages(book).find(p => p.accumulationId===id)?.unit
  if (!unit) return
  const kind = poem ? 'poem' : 'accumulation'
  const [question] = recitationQuestions(book,new Set([unit]),kind,new Map(),holds[book],
    poem ? {poemId:id} : {accumulationId:id})
  if (question) return specialFavorite(book,{question,id:['recite',book,unit,kind,id].join('/')})
}
