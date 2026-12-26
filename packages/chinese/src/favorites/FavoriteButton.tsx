'use client'

import { useState } from 'react'
import { createUserSessionStore, supabase, useAuth } from '@rosie/core'
import { Star } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { Favorite } from './questions'

export const favoriteKey = (row: Favorite) => row.book + '/' + row.question_key
const table = 'chinese_question_favorites'
export const favorites = createUserSessionStore<Favorite[]>('chinese_favorites', {
  empty: [],
  async fetch(owner) {
    const rows: Favorite[] = []
    for (;;) {
      const { data, error } = await supabase.from(table).select('book,question_key,category,title,payload')
        .eq('user_id',owner).order('created_at',{ascending:false}).order('book').order('question_key')
        .range(rows.length,rows.length+199).returns<Favorite[]>()
      if (error) throw error
      rows.push(...data)
      if (data.length < 200) return rows
    }
  },
})

export function FavoriteButton({ question, compact = false }: { question: Favorite; compact?: boolean }) {
  return <Toggle key={favoriteKey(question)} question={question} compact={compact} />
}

function Toggle({ question, compact }: { question: Favorite; compact: boolean }) {
  const { user } = useAuth()
  const { data, isLoading, error } = favorites.useSessionData(user)
  const [pending,setPending] = useState(false)
  const [failed,setFailed] = useState(false)
  const key = favoriteKey(question)
  const saved = data.some(row => favoriteKey(row) === key)
  const label = saved ? '取消收藏' : '收藏本题'
  async function toggle() {
    if (!user || pending) return
    setPending(true)
    setFailed(false)
    try {
      if (error) {
        favorites.invalidate(user.id)
        await favorites.ensureLoaded(user.id)
        return
      }
      const result = saved
        ? await supabase.from(table).delete().eq('user_id',user.id).eq('book',question.book).eq('question_key',question.question_key)
        : await supabase.from(table).insert({ ...question, title: question.title.slice(0,320), user_id:user.id })
      if (result.error && (saved || result.error.code !== '23505')) throw result.error
      favorites.patchSessionData(user.id, rows => {
        const rest = rows.filter(row => favoriteKey(row) !== key)
        return saved ? rest : [question,...rest]
      })
    } catch { setFailed(true) }
    finally { setPending(false) }
  }
  return <Button type="button" size="2" variant={saved ? 'solid' : 'soft'} color={saved ? 'amber' : 'gray'}
    aria-label={error ? '重新加载收藏' : label} aria-pressed={saved} title={label}
    disabled={!user || pending || isLoading} onClick={() => void toggle()}>
    <Star size={17} fill={saved ? 'currentColor' : 'none'} aria-hidden />
    {error || failed ? '重试' : !compact && (saved ? '已收藏' : '收藏')}
  </Button>
}
