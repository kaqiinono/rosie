'use client'

import { useEffect } from 'react'
import { registerAccountCleanup } from '@rosie/core'

const mediaSessions = ['/api/baidu/audio/session', '/api/baidu/video/session', '/api/theater/session']

/** Finish clearing the shared cookies before the next account starts playback. */
async function clearMediaSessions() {
  window.dispatchEvent(new Event('rosie-reading-audio-signout'))
  const signal = AbortSignal.timeout(5_000)
  const results = await Promise.allSettled(mediaSessions.map((url) =>
    fetch(url, { method: 'DELETE', credentials: 'same-origin', keepalive: true, signal }),
  ))
  if (results.some((result) => result.status === 'rejected' || !result.value.ok)) {
    throw new Error('媒体登录状态清理失败，请重试。')
  }
}

export default function BaiduAudioSessionCleanup() {
  useEffect(() => registerAccountCleanup(clearMediaSessions), [])
  return null
}
