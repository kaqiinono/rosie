'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@rosie/core'
import type { ChineseCharProfile, ChineseLessonCharRow, ChineseLessonRow } from '../types/chineseCharData'
import { alignWordPinyin } from '../utils/chinese-word-pinyin'
import type { CharTier } from '../utils/g1b/types'

export interface CharEntryPatch {
  pinyin?: string
  pinyinAlt?: string[]
  radical?: string
  radicalName?: string
  structure?: string
  phrases?: string[]
  tiers?: CharTier[]
}

export interface LessonPatch {
  lessonTitle?: string
  recallPhrases?: string[]
}

function charRowFromPatch(patch: CharEntryPatch) {
  return {
    ...(patch.pinyin !== undefined ? { pinyin: patch.pinyin } : {}),
    ...(patch.pinyinAlt !== undefined ? { pinyin_alt: patch.pinyinAlt } : {}),
    ...(patch.radical !== undefined ? { radical: patch.radical } : {}),
    ...(patch.radicalName !== undefined ? { radical_name: patch.radicalName } : {}),
    ...(patch.structure !== undefined ? { structure: patch.structure } : {}),
    ...(patch.phrases !== undefined ? { phrases: patch.phrases } : {}),
    ...(patch.tiers !== undefined ? { tiers: patch.tiers } : {}),
    updated_at: new Date().toISOString(),
  }
}

function checkPhrases(phrases: string[], char?: string) {
  if (new Set(phrases).size !== phrases.length) throw new Error('有重复的词组，请合并后保存。')
  for (const phrase of phrases) {
    if ((phrase.match(/[\u3400-\u9fff]/g)?.length ?? 0) < 2 || ['的人', '读轻声'].includes(phrase)) {
      throw new Error(`「${phrase}」缺少完整词句或属于教材旁注，请核对原页。`)
    }
    if (char && (!phrase.includes(char) || !/^[\u3400-\u9fff]+$/.test(phrase))) {
      throw new Error(`「${phrase}」应为包含「${char}」的汉字词组。`)
    }
  }
}

export function useChineseCharAdmin(
  user: User | null,
  refresh: () => Promise<void>,
  placements: ChineseLessonCharRow[],
) {
  const updateCharEntry = useCallback(
    async (charKeyValue: string, patch: CharEntryPatch) => {
      if (!user) return
      const char = charKeyValue.split('::').pop()!
      if (patch.phrases) checkPhrases(patch.phrases, char)
      const readings = [patch.pinyin, ...(patch.pinyinAlt ?? [])].filter((py): py is string => py !== undefined)
      if (readings.some(py => !alignWordPinyin(char, py)) || new Set(readings).size !== readings.length) {
        throw new Error('请填写单字拼音，主音与备用音不能重复。')
      }
      if (patch.pinyin !== undefined && patch.pinyinAlt !== undefined) {
        const required = new Set(placements.filter(p => p.charKey === charKeyValue).map(p => p.pinyinInLesson))
        if (required.size && (!required.has(patch.pinyin) || [...required].some(py => !readings.includes(py)))) {
          throw new Error(`主音应取本册课内音，主音和备用音需覆盖全部课内读音（${[...required].join('、')}）。`)
        }
      }
      const { error } = await supabase
        .from('chinese_char_entries')
        .update(charRowFromPatch(patch))
        .eq('char_key', charKeyValue)
      if (error) throw error
      await refresh()
    },
    [user, refresh, placements],
  )

  const updateLesson = useCallback(
    async (lessonKey: string, patch: LessonPatch) => {
      if (!user) return
      const row: Record<string, unknown> = { updated_at: new Date().toISOString() }
      if (patch.lessonTitle !== undefined) row.lesson_title = patch.lessonTitle
      if (patch.recallPhrases !== undefined) {
        checkPhrases(patch.recallPhrases)
        row.recall_phrases = patch.recallPhrases
      }
      const { error } = await supabase.from('chinese_lessons').update(row).eq('lesson_key', lessonKey)
      if (error) throw error
      await refresh()
    },
    [user, refresh],
  )

  const updateLessonCharPinyin = useCallback(
    async (lessonKey: string, charKeyValue: string, track: CharTier, pinyinInLesson: string) => {
      if (!user) return
      if (!alignWordPinyin(charKeyValue.split('::').pop()!, pinyinInLesson)) {
        throw new Error('请填写本课中该字的单个拼音。')
      }
      const { error } = await supabase
        .from('chinese_lesson_chars')
        .update({ pinyin_in_lesson: pinyinInLesson })
        .eq('lesson_key', lessonKey)
        .eq('char_key', charKeyValue)
        .eq('track', track)
      if (error) throw error
      await refresh()
    },
    [user, refresh],
  )

  return { updateCharEntry, updateLesson, updateLessonCharPinyin }
}

export type { ChineseCharProfile, ChineseLessonRow }
