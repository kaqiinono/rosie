import { createRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Group } from 'three'
import { spellDuration } from './dragonFlowerSpell'

// The three notes belong to the fireflies, not to their pickup positions.
const notes = [523.25, 659.25, 783.99]
const beat = 0.96
const ringTime = 0.58

type Phase = 'closed' | 'watch' | 'play' | 'spell' | 'egg'
type CodeState = {
  phase: Phase
  progress: number
  note: number | null
  missed: boolean
  discovered: boolean
}
const initial: CodeState = { phase: 'closed', progress: 0, note: null, missed: false, discovered: false }

function strike(context: AudioContext, pitch: number, partials: number[][], shell = false) {
  const now = context.currentTime
  for (const [ratio, level, tail] of partials) {
    const tone = context.createOscillator()
    const gain = context.createGain()
    tone.frequency.setValueAtTime(pitch * ratio, now)
    if (shell) tone.frequency.exponentialRampToValueAtTime(pitch * ratio * 0.72, now + tail)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(level, now + (shell ? 0.003 : 0.012))
    gain.gain.exponentialRampToValueAtTime(0.0001, now + tail)
    tone.connect(gain).connect(context.destination)
    tone.onended = () => { tone.disconnect(); gain.disconnect() }
    tone.start(now)
    tone.stop(now + tail)
  }
}

function ring(context: AudioContext | null, index: number) {
  if (context?.state !== 'running') return
  strike(context, notes[index], [[1, 0.085, 0.68], [2.01, 0.024, 0.33], [3.99, 0.009, 0.17]])
}

export function useFlowerCode(order?: readonly number[]) {
  const [state, setState] = useState(initial)
  const [sound, setSound] = useState(true)
  const audio = useRef<AudioContext | null>(null)
  const spell = useRef(0)
  const elapsed = useRef(0)
  const groups = useMemo(() => notes.map(() => createRef<Group>()), [])
  const { phase, progress, note } = state

  const silence = useCallback(() => {
    const context = audio.current
    audio.current = null
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }, [])
  useEffect(() => silence, [silence])
  useEffect(() => {
    if (phase === 'watch' && note !== null) ring(audio.current, note)
  }, [phase, note])

  // Only open Web Audio from a user gesture. All cues also work silently.
  const enableAudio = useCallback(() => {
    if (typeof AudioContext === 'undefined') {
      setSound(false)
      return
    }
    try {
      const context = audio.current ??= new AudioContext()
      setSound(true)
      if (context.state === 'suspended') void context.resume().catch(() => {
        if (audio.current === context) setSound(false)
      })
    } catch {
      setSound(false)
    }
  }, [])
  // The first tap is the child's. The softer pair comes from inside the egg.
  const knock = useCallback((beat: 0 | 1 | 2) => {
    if (!sound) return
    if (beat === 0) enableAudio()
    const context = audio.current
    if (!context || (beat !== 0 && context.state !== 'running')) return
    const level = beat === 0 ? 0.11 : 0.08
    strike(context, [315, 438, 522][beat], [[1, level, 0.19], [1.58, level * 0.42, 0.103], [3.3, 0.026, 0.048]], true)
  }, [enableAudio, sound])
  function toggleSound() {
    if (sound) {
      silence()
      setSound(false)
    } else enableAudio()
  }
  function watch() {
    if (order?.length !== notes.length) return
    if (sound) enableAudio()
    elapsed.current = 0
    setState(current => ({
      ...current, phase: 'watch', note: null, missed: false,
      progress: current.phase === 'egg' ? 0 : current.progress,
    }))
  }
  function open() {
    if (state.discovered) setState({ ...state, phase: 'egg' })
    else watch()
  }
  function leave() {
    silence()
    setState(current => ({ ...current, phase: 'closed', note: null, missed: false }))
  }
  function reset() {
    silence()
    setState(initial)
  }

  const targets = useMemo(() => groups.map((group, index) => ({
    group,
    activate() {
      if (phase !== 'play' || !order) return
      elapsed.current = 0
      spell.current = 0
      ring(audio.current, index)
      setState(current => {
        if (current.phase !== 'play') return current
        if (order[current.progress] !== index) return { ...current, note: index, missed: true }
        const next = current.progress + 1
        const solved = next === order.length
        return {
          phase: solved ? 'spell' : 'play', note: index, progress: next,
          missed: false, discovered: current.discovered || solved,
        }
      })
    },
  })), [groups, order, phase])

  // Use the island's frame clock instead of a chain of timers. A backgrounded
  // tab resumes on the same note, and the final reveal follows the wing rig.
  function advance(dt: number) {
    if (!order || document.hidden || phase === 'egg' || phase === 'closed') return
    elapsed.current += Math.min(dt, 0.067)
    if (phase === 'watch') {
      const t = elapsed.current - 0.8
      const step = Math.floor(t / beat)
      if (step >= order.length) {
        setState(current => current.phase === 'watch' ? { ...current, phase: 'play', note: null } : current)
        return
      }
      const next = step >= 0 && t % beat < ringTime ? order[step] : null
      if (next !== note) {
        setState(current => current.phase === 'watch' ? { ...current, note: next } : current)
      }
    } else if (phase === 'spell' && spell.current >= spellDuration) {
      setState(current => current.phase === 'spell' ? { ...current, phase: 'egg', note: null } : current)
    } else if (note !== null && elapsed.current >= ringTime) {
      setState(current => current.phase === phase && current.note === note ? { ...current, note: null } : current)
    }
  }

  return {
    ...state, targets, sound, toggleSound, knock, open, watch, leave, reset, advance,
    advanceSpell(dt: number) { spell.current += dt },
    spell: phase === 'spell' ? spell : undefined,
    answered: phase === 'watch' ? [] : order?.slice(0, progress) ?? [],
  }
}

export type FlowerCode = ReturnType<typeof useFlowerCode>
