'use client'
import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { outfitInset, OutfitLayers, RelicBackdrop, type Outfit } from './Outfit'
import { isDecorated } from './decorations'
import { decorationLayers } from './DecorationScene'
import './outfit.css'
import { asset } from './media'
import type { PetId, Stage } from './growth'

type Sprite = { id: PetId; stage: Stage; size?: number; paused?: boolean; outfit?: Outfit; alt?: string }
function useMotionSource(ref: RefObject<Element | null>, { id, stage, paused = false }: Sprite) {
  const [play, setPlay] = useState(false)
  const [errorUrl, setErrorUrl] = useState('')
  const { loop, still, thumb } = asset(id, stage)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const network = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } })
      .connection
    let visible = typeof IntersectionObserver === 'undefined'
    const sync = () =>
      setPlay(visible && !document.hidden && !reduced.matches && !network?.saveData)
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            visible = Boolean(entries[0]?.isIntersecting)
            sync()
          })
    observer?.observe(el)
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    network?.addEventListener?.('change', sync)
    sync()
    return () => {
      observer?.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
      network?.removeEventListener?.('change', sync)
    }
  }, [ref])
  const src = errorUrl === still ? thumb : !paused && play && errorUrl !== loop ? loop : still
  return {
    src,
    fail: () => {
      if (src !== thumb) setErrorUrl(src)
    },
  }
}

function useDressedSource(ref: RefObject<Element | null>, props: Sprite) {
  const outfit = props.outfit
  const decorated = isDecorated(outfit)
  const inset = outfitInset(outfit)
  const fitted = !decorated && !Object.values(outfit ?? {}).some(sku => sku?.startsWith(props.id + '_')) && !!(outfit?.head || outfit?.neck || outfit?.back || outfit?.effect === 'halo')
  const source = useMotionSource(ref, { ...props, paused: props.paused || fitted })
  if (decorated && outfit) {
    return { ...source, fitted, inset, ...decorationLayers(props.id, props.stage, outfit, !!props.paused) }
  }
  const backdrop = outfit && (outfit.neck === props.id + '_circle' || outfit.back === props.id + '_aura')
    ? <RelicBackdrop id={props.id} stage={props.stage} outfit={outfit} /> : null
  return { ...source, fitted, inset, backdrop, layers: inset && outfit ?
    <OutfitLayers id={props.id} stage={props.stage} outfit={outfit} /> : null }
}

// HTML 头像或首页挂件。尺寸表示外盒，图片等比、底部对齐，不拦截外层交互。
export function SpiritSprite(props: Sprite & { portrait?: ReactNode }) {
  const { size = 112, alt = '' } = props
  const ref = useRef<HTMLSpanElement>(null)
  const { src, fail, backdrop, layers, fitted, inset } = useDressedSource(ref, props)
  return (
    <span
      ref={ref}
      className="pointer-events-none relative inline-block max-w-full shrink-0 align-bottom select-none"
      style={{ width: size, aspectRatio: '1' }}
    >
      <span className={props.paused ? 'spirit-still' : fitted ? 'spirit-dressed' : undefined}
        style={{ position: 'absolute', inset: inset * 100 + '%' }}>
      {backdrop && <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox="0 0 300 300">{backdrop}</svg>}
      {props.portrait ?? <Image
        src={src}
        alt={alt}
        fill
        unoptimized
        draggable={false}
        className="object-contain object-bottom"
        onError={fail}
      />}
      {layers && <svg aria-hidden className="absolute inset-0 size-full overflow-visible" viewBox="0 0 300 300">{layers}</svg>}
      </span>
    </span>
  )
}

// TreeScene.decorations 位于 SVG 内，使用原生 image 以服从树的缩放和坐标。
export function TreeSpirit(props: Sprite & { x?: number; y?: number }) {
  const { size = 96, x = 184, y = 469, alt = '' } = props
  const ref = useRef<SVGGElement>(null)
  const { src, fail, backdrop, layers, fitted, inset } = useDressedSource(ref, props)
  return (
    <g
      ref={ref}
      pointerEvents="none"
      transform={'translate(' + x + ' ' + y + ')'}
      aria-hidden={alt ? undefined : true}
      aria-label={alt || undefined}
      role={alt ? 'img' : undefined}
    >
      <rect width={size} height={size} data-tree-obstacle="decoration" fill="transparent" />
      <g transform={inset ? `translate(${size*inset} ${size*inset}) scale(${1-2*inset})` : undefined}>
      {backdrop && <g transform={`scale(${size/300})`}>{backdrop}</g>}
      <image
        href={src}
        width={size}
        height={size}
        preserveAspectRatio="xMidYMax meet"
        onError={fail}
      />
      {layers && <g className={fitted || props.paused || props.outfit?.head || isDecorated(props.outfit) ? undefined : 'spirit-glints'} transform={`scale(${size/300})`}>{layers}</g>}
      </g>
    </g>
  )
}
