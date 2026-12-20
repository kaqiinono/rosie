import { PerspectiveCamera, SRGBColorSpace, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three'
import { createFigurineLens } from './figurineLens'

const width = 7680, height = 4320
const tileWidth = 1920, stripHeight = 216

// Stream scanlines into one PNG instead of allocating a 33-megapixel canvas
// alongside the live WebGL canvas on the tablet.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0)
  return value
})

function chunk(tag: string, data: Uint8Array) {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(new TextEncoder().encode(tag), 4)
  bytes.set(data, 8)
  let crc = 0xffffffff
  for (let i = 4; i < bytes.length - 4; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255]
  view.setUint32(bytes.length - 4, crc ^ 0xffffffff)
  return bytes
}

export async function figurinePng(gl: WebGLRenderer, scene: Scene, source: PerspectiveCamera,
  signal: AbortSignal, progress: (percent: number) => void) {
  const ctx = gl.getContext()
  const [maxW, maxH] = ctx.getParameter(ctx.MAX_VIEWPORT_DIMS)
  if (maxW < width || maxH < height || typeof CompressionStream === 'undefined') {
    throw new Error('当前设备不支持 8K 导出，请在电脑浏览器中打开。')
  }

  const camera = source.clone()
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  const lens = createFigurineLens(true)
  const target = new WebGLRenderTarget(tileWidth, stripHeight, { colorSpace: SRGBColorSpace, depthBuffer: false })
  const pixels = new Uint8Array(4 * tileWidth * stripHeight)
  const stride = width * 4 + 1
  const compression = new CompressionStream('deflate')
  const writer = compression.writable.getWriter()
  const stream = new Response(compression.readable).arrayBuffer()

  try {
    for (let top = 0; top < height; top += stripHeight) {
      signal.throwIfAborted()
      if (ctx.isContextLost()) throw new Error('3D 展台已中断，请刷新后重试。')
      const rows = new Uint8Array(stride * stripHeight)
      const previous = gl.getRenderTarget()
      try {
        for (let x = 0; x < width; x += tileWidth) {
          // One continuous projection keeps the backdrop and highlights aligned
          // across all tiles. WebGL reads from the bottom, PNG starts at the top.
          lens.render(gl, scene, camera, { target, x, y: height - top - stripHeight, width, height })
          gl.readRenderTargetPixels(target, 0, 0, tileWidth, stripHeight, pixels)
          for (let y = 0; y < stripHeight; y++) {
            const start = (stripHeight - y - 1) * tileWidth * 4
            rows.set(pixels.subarray(start, start + tileWidth * 4), y * stride + 1 + x * 4)
          }
        }
      } finally {
        gl.setRenderTarget(previous)
      }
      await writer.write(rows)
      progress(Math.round((top + stripHeight) / height * 100))
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    }
  } finally {
    lens.dispose()
    target.dispose()
    await writer.close()
  }

  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 6], 8) // 8-bit RGBA, unfiltered scanlines, no interlacing.
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', new Uint8Array(await stream)), chunk('IEND', new Uint8Array()),
  ], { type: 'image/png' })
}
