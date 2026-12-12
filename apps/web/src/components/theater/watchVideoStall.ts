// WebKit may keep retrying a rejected range without firing a media error.
// Repeated waiting events alone must not keep the request alive forever.
export function watchVideoStall(video: HTMLVideoElement, onTimeout: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let position = video.currentTime
  function clear() {
    clearTimeout(timer)
    timer = undefined
  }
  function waiting() {
    if (timer !== undefined || (video.paused && !video.seeking)) return
    position = video.currentTime
    timer = setTimeout(() => {
      timer = undefined
      if (video.ended || video.error || (!video.seeking && (video.paused || video.readyState >= 3))) return
      if (video.currentTime !== position) {
        waiting()
        return
      }
      cleanup()
      onTimeout()
    }, 20_000)
  }
  function recovered() {
    if (!video.seeking) clear()
  }
  const blocked = ['waiting', 'stalled', 'seeking']
  const resumed = ['playing', 'canplay', 'pause', 'ended', 'error', 'emptied']
  function cleanup() {
    clear()
    for (const event of blocked) video.removeEventListener(event, waiting)
    for (const event of resumed) video.removeEventListener(event, recovered)
  }
  for (const event of blocked) video.addEventListener(event, waiting)
  for (const event of resumed) video.addEventListener(event, recovered)
  return cleanup
}
