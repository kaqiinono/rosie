import Image from 'next/image'
import { createElement } from 'react'

const figureSizes: Record<string, readonly [width: number, height: number]> = {
  L1: [234, 98], L2: [147, 164], L3: [145, 161], L4: [145, 161],
  'L4-1': [178, 135], L5: [151, 120], L6: [128, 88], L7: [170, 105],
  L8: [103, 142], L9: [248, 84], L10: [208, 87], L11: [131, 147],
  L12: [134, 175], 'L12-1': [135, 179], L13: [178, 170], L14: [172, 165],
  L15: [154, 149], L16: [181, 206], L17: [214, 199], L18: [127, 173],
  L19: [119, 163], L20: [177, 148], H1: [204, 89], H2: [150, 166],
  H3: [131, 148], H4: [135, 131], H5: [160, 152], H6: [124, 141],
  H7: [275, 101], H8: [230, 101], H9: [285, 96], H10: [256, 103],
  H11: [124, 157], H12: [127, 165], H13: [147, 151], H14: [154, 152],
  H15: [151, 146], H16: [183, 201], H17: [184, 184], H18: [166, 162],
  H19: [184, 203], H20: [172, 212],
}

export function lesson16OriginalFigure(id: string, title: string) {
  const size = figureSizes[id]
  if (!size) return undefined
  const [width, height] = size
  return createElement(Image, {
    src: `/img/math/lesson2-16/${id}.png`,
    alt: `${title}的原题竖式`,
    width,
    height,
    unoptimized: true,
    loading: 'eager',
    className: 'mx-auto h-auto max-w-full',
  })
}
