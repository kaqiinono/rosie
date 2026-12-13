'use client'

import { useEffect, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { AuthGuard, TopRightBar } from '@rosie/ui'
import { StarBurst, StarHudProvider } from '@rosie/rewards'
import { DEFAULT_APP_TITLE } from '@/lib/app-title'
import { useOfflineRouting } from './offline/useOfflineRouting'
import TimeTreeLauncher from './time-tree/TimeTreeLauncher'
import { usePlanSync } from '@/lib/time-tree/planSync'

export default function AppContent({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { user } = useAuth()
  const savedUsername: unknown = user?.user_metadata?.username
  const username = typeof savedUsername === 'string' ? savedUsername.trim() : ''
  useOfflineRouting(pathname === '/' ? 'home' : null)
  usePlanSync(user?.id, pathname)

  useEffect(() => {
    const suffix = ` 的${DEFAULT_APP_TITLE}`
    const title = username ? `${username}${suffix}` : DEFAULT_APP_TITLE
    function syncTitle() {
      const current = document.title
      if (current !== title && (current === DEFAULT_APP_TITLE || current.endsWith(suffix))) {
        document.title = title
      }
    }

    // Next can replace the default title when navigation resolves its metadata.
    const observer = new MutationObserver(syncTitle)
    observer.observe(document.head, { childList: true, subtree: true, characterData: true })
    syncTitle()
    return () => observer.disconnect()
  }, [username])

  if (pathname === '/offline') return children

  return <AuthGuard key={pathname === '/auth' ? undefined : user?.id}>
    <StarHudProvider>
      <TopRightBar />
      <TimeTreeLauncher>
        {children}
      </TimeTreeLauncher>
      <StarBurst />
    </StarHudProvider>
  </AuthGuard>
}
