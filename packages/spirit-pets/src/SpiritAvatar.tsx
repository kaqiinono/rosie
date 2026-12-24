import Image from 'next/image'
import type { PetId, Stage } from './growth'
import { asset } from './media'

// 只引用体积小的透明缩略图。首页无需引入图鉴、播放器或 React 客户端逻辑。
export function SpiritAvatar({
  id,
  stage,
  alt = '',
  size = 72,
}: {
  id: PetId
  stage: Stage
  alt?: string
  size?: number
}) {
  return (
    <Image
      src={asset(id, stage).thumb}
      alt={alt}
      unoptimized
      width={size}
      height={size}
      style={{ width: size, height: size, maxWidth: '100%', objectFit: 'contain' }}
    />
  )
}
