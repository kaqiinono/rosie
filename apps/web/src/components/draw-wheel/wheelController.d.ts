import type { DrawWheelProps } from './DrawWheel'
import type { WheelCatalogView } from './WheelCatalog'

export function mountWheel(
  root: HTMLDivElement,
  options: Required<DrawWheelProps> & { onCatalog: (view: WheelCatalogView) => void },
): () => void
