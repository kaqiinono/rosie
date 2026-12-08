'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import DrawWheelPage from '@/components/draw-wheel/DrawWheelPage'
import { createPreviewWorkshop } from './previewWorkshop'

export default function DrawWheelPreviewPage() {
  const router = useRouter()
  const [request] = useState(createPreviewWorkshop)
  return <DrawWheelPage preview request={request} onBack={() => router.push('/demos')} />
}
