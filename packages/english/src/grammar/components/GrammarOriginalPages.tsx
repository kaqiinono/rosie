import { grammarPageImageUrl, type GrammarPageImage } from '../types'
import { GrammarScanImage } from './GrammarScanImage'

export function GrammarOriginalPages({ images }: { images: GrammarPageImage[] }) {
  return (
    <div className="flex flex-col gap-4">
      {images.length > 0 ? (
        images.map((img) => (
          <div key={img.path} className="flex flex-col gap-1">
            <span className="text-text-muted text-xs font-bold">
              p.{img.page} {img.type === 'lesson' ? '讲解页' : '练习页'}
            </span>
            <GrammarScanImage
              loading="lazy"
              src={grammarPageImageUrl(img.path)}
              alt={`原书 p.${img.page}`}
              className="ring-border-light w-full rounded-xl ring-1"
            />
          </div>
        ))
      ) : (
        <div className="text-text-muted flex flex-col items-center gap-2 py-12">
          <span className="text-4xl">📷</span>
          <span className="text-sm">原文图片尚未上传</span>
        </div>
      )}
    </div>
  )
}
