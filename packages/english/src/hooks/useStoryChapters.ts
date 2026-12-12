'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cacheStoryChapter, loadStoryChapter, StoryVersionChanged } from '../utils/story-chapter-cache'
import type { StoryChapter } from '../utils/story-types'

type Options = {
  owner: string
  series: string
  volume: string
  version: string
  directory: StoryChapter[]
  first?: string
  full: boolean
}

function forWholeBook(chapter: StoryChapter) {
  if (!chapter.illustrations?.some(item => item.chapterOnly)) return chapter
  return { ...chapter, illustrations: chapter.illustrations.filter(item => !item.chapterOnly) }
}

// StoryReader remounts this hook on account, book, edition or route changes.
export function useStoryChapters({ owner, series, volume, version, directory, first, full }: Options) {
  // Single-chapter routes ship the body. Whole books ship only the directory.
  const supplied = !full && directory[0]?.paragraphs.length ? directory[0] : undefined
  const [loaded, setLoaded] = useState(() => new Map<string, StoryChapter>(supplied ? [[supplied.key, supplied]] : []))
  const [errors, setErrors] = useState(() => new Map<string, 'changed' | 'failed'>())
  const requested = useRef(new Set(supplied ? [supplied.key] : []))
  const passageRef = useRef<HTMLDivElement>(null)
  const anchor = useRef<{ element: Element; top: number } | null>(null)
  const ready = Boolean(first && loaded.has(first))
  const request = useCallback((chapter: string) =>
    loadStoryChapter({ owner, series, volume, version, chapter }), [owner, series, volume, version])

  useEffect(() => {
    if (supplied) cacheStoryChapter({ owner, series, volume, version }, supplied)
  }, [owner, series, volume, version, supplied])

  const load = useCallback((key: string) => {
    if (requested.current.has(key) || !directory.some(chapter => chapter.key === key)) return
    requested.current.add(key)
    void request(key).then(chapter => {
      // When scrolling back, replacing a placeholder above the viewport must
      // not move the text currently being read, including on mobile Safari.
      const passage = passageRef.current
      const placeholder = passage && document.getElementById(key)
      if (passage && placeholder && placeholder.getBoundingClientRect().top < passage.getBoundingClientRect().top) {
        const element = placeholder.nextElementSibling
        if (element) anchor.current = { element, top: element.getBoundingClientRect().top }
      }
      setLoaded(previous => new Map(previous).set(key, full ? forWholeBook(chapter) : chapter))
    }).catch(error => {
      setErrors(previous => new Map(previous).set(key, error instanceof StoryVersionChanged ? 'changed' : 'failed'))
    })
  }, [directory, full, request])

  function retry(key: string) {
    requested.current.delete(key)
    setErrors(previous => {
      const next = new Map(previous)
      next.delete(key)
      return next
    })
    load(key)
  }

  useLayoutEffect(() => {
    const saved = anchor.current
    anchor.current = null
    if (saved?.element.isConnected) passageRef.current?.scrollBy({
      top: saved.element.getBoundingClientRect().top - saved.top, behavior: 'instant',
    })
  }, [loaded])

  useEffect(() => {
    if (first && !supplied) load(first)
  }, [first, load, supplied])

  useEffect(() => {
    const passage = passageRef.current
    if (!ready || !full || !passage) return
    const observer = new IntersectionObserver(entries => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        load(target.id)
      }
    }, { root: passage, rootMargin: '800px 0px' })
    // Let the bookmark restore the viewport before scheduling adjacent loads.
    const frame = requestAnimationFrame(() => {
      passage.querySelectorAll('[data-story-placeholder]').forEach(element => observer.observe(element))
    })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [ready, full, load])

  const chapters = useMemo(() => directory.flatMap(({ key }) => loaded.get(key) ?? []), [directory, loaded])
  useEffect(() => {
    const passage = passageRef.current
    if (!ready || !full || !passage) return
    // Warm one chapter ahead even when the current chapter spans many screens.
    // Offscreen prefetches must not chain through the rest of the book.
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        const next = target.nextElementSibling
        if (next?.hasAttribute('data-story-placeholder')) load(next.id)
        observer.unobserve(target)
      }
    }, { root: passage })
    passage.querySelectorAll('[data-story-chapter-section]').forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [chapters, full, load, ready])
  return { chapters, ready, errors, load, retry, passageRef }
}
