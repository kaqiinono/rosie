import { useEffect, useState } from 'react'
import { supabase } from '@rosie/core'

const table = 'english_writing_books'
interface Layout { title: string; author: string; work_ids: string[] }
type Book = Layout & { revision: number }
const empty: Book = { title: '', author: '', work_ids: [], revision: 0 }

// One explicit save per arrangement. Revision filters keep a stale tab from
// overwriting a newer order. A failed save leaves the local layout available.
export function useBook(owner: string) {
  const [saved, setSaved] = useState<Book>()
  const [layout, setLayout] = useState<Layout>(empty)
  const [reload, setReload] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'loadError' | 'saving' | 'error' | 'conflict'>('loading')
  useEffect(() => {
    let active = true
    async function load() {
      const { data, error } = await supabase.from(table).select('title,author,work_ids,revision')
        .eq('user_id', owner).maybeSingle<Book>()
      if (error) throw error
      if (active) {
        setSaved(data ?? empty)
        setLayout(data ?? empty)
        setStatus('ready')
      }
    }
    void load().catch(() => { if (active) setStatus('loadError') })
    return () => { active = false }
  }, [owner, reload])

  const dirty = !!saved && (saved.author !== layout.author || saved.title !== layout.title ||
    saved.work_ids.join() !== layout.work_ids.join())

  function update(patch: Partial<Layout>) {
    setLayout(current => ({ ...current, ...patch }))
  }

  async function save() {
    if (!saved || !dirty || status === 'saving' || status === 'conflict') return
    setStatus('saving')
    const { title, author, work_ids } = layout
    const values = { title, author, work_ids }
    try {
      const request = saved.revision
        ? supabase.from(table).update({ ...values, revision: saved.revision + 1 })
          .eq('user_id', owner).eq('revision', saved.revision)
        : supabase.from(table).insert({ ...values, user_id: owner })
      const { data, error } = await request.select('revision').maybeSingle<{ revision: number }>()
      if (error && error.code !== '23505') throw error
      if (!data) return setStatus('conflict')
      setSaved({ ...values, revision: data.revision })
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }
  return {
    layout, dirty, status, save, update, saved,
    refresh: () => { setStatus('loading'); setReload(value => value + 1) },
  }
}
