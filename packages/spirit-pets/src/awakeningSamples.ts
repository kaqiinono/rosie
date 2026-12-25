// Exact Euclidean distance to transparent pixels, including holes and the canvas edges.
function silhouetteDepth({ width, height, data }: ImageData) {
  const depth = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const row = y * width
    let left = -1, right = width
    for (let x = 0; x < width; x++) {
      if (data[(row + x) * 4 + 3] < 8) left = x
      depth[row + x] = x - left
    }
    for (let x = width - 1; x >= 0; x--) {
      if (!depth[row + x]) right = x
      depth[row + x] = Math.min(depth[row + x], right - x) ** 2
    }
  }

  // Each row contributes a parabola of squared distances to this column.
  // Keeping only their lower envelope makes both passes linear in pixel count.
  const cost = new Float32Array(height)
  const rows = new Int32Array(height)
  const start = new Float64Array(height)
  const crossing = (a: number, b: number) => (a + b + (cost[b] - cost[a]) / (b - a)) / 2
  for (let x = 0; x < width; x++) {
    let top = 0
    cost[0] = depth[x]
    for (let y = 1; y < height; y++) {
      cost[y] = depth[y * width + x]
      while (top > 0 && crossing(rows[top], y) <= start[top]) top--
      start[top + 1] = crossing(rows[top], y)
      rows[++top] = y
    }
    let k = 0
    for (let y = 0; y < height; y++) {
      while (k < top && start[k + 1] <= y) k++
      const p = rows[k]
      depth[y * width + x] = Math.min(y + 1, height - y, Math.sqrt(cost[p] + (y - p) ** 2))
    }
  }
  return depth
}

export function awakeningSamples(before: ImageData, after: ImageData, count: number) {
  const { width, height } = before
  if (after.width !== width || after.height !== height || !Number.isInteger(count) || count < 0) {
    throw new RangeError('Invalid awakening sample dimensions or count')
  }
  const delays = new Uint8Array(width * height * 4)
  let seed = 317
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  function pick(image: ImageData, channel: number) {
    const depth = silhouetteDepth(image)
    let max = 0, total = 0
    for (const d of depth) max = Math.max(max, d)
    if (!max) throw new Error('Empty awakening silhouette')

    // Reuse the depth buffer as a cumulative distribution. Give fine fur and
    // thin features extra coverage without letting nearly transparent pixels dominate.
    for (let i = 0; i < depth.length; i++) {
      const d = depth[i]
      delays[i * 4 + 3] = 255
      if (d) {
        const t = (d - 1) / Math.max(1, max - 1) + (random() - .5) * .08
        delays[i * 4 + channel] = Math.round(255 * Math.max(0, Math.min(1, t)))
        total += Math.sqrt(image.data[i * 4 + 3] / 255) * (1 + 2 / d)
      }
      depth[i] = total
    }

    // Match equal-mass horizontal bands, then pair left to right within each band.
    const pixels = new Uint32Array(count)
    const step = depth[depth.length - 1] / Math.max(1, count)
    let pixel = 0
    for (let i = 0; i < count; i++) {
      const target = (i + random()) * step
      while (pixel + 1 < depth.length && depth[pixel] <= target) pixel++
      pixels[i] = pixel
    }
    const bands = Math.round(Math.sqrt(count))
    for (let band = 0; band < bands; band++) {
      pixels.subarray(band * count / bands, (band + 1) * count / bands).sort((a, b) => a % width - b % width)
    }
    return pixels
  }

  const source = pick(before, 0), target = pick(after, 1)
  const vertices = new Float32Array(count * 8)
  for (let i = 0; i < count; i++) {
    const a = source[i], b = target[i], offset = i * 8
    vertices[offset] = (a % width + .5) / width
    vertices[offset + 1] = (Math.floor(a / width) + .5) / height
    vertices[offset + 2] = (b % width + .5) / width
    vertices[offset + 3] = (Math.floor(b / width) + .5) / height
    vertices[offset + 4] = delays[a * 4] / 255
    vertices[offset + 5] = delays[b * 4 + 1] / 255
    vertices[offset + 6] = random()
    vertices[offset + 7] = random()
  }
  return { vertices, delays }
}
