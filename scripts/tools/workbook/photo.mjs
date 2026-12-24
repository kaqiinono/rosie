// Render one private workbook sheet. Some readings span two photographs.
import { createRequire } from 'node:module'

const web = createRequire(new URL('../../../apps/web/package.json', import.meta.url))
const sharp = createRequire(web.resolve('next/package.json'))('sharp')
const rotation = Number(process.argv[2])
const parts = JSON.parse(process.argv[3])
const width = 1650
let height = 0
const layers = []

for (const [file, start = 0, end = 1] of parts) {
  const source = sharp(file)
  const info = await source.metadata()
  if (info.format !== 'jpeg' || ![-90, 0, 90].includes(rotation) || !(0 <= start && start < end && end <= 1)) {
    throw Error('Invalid JPEG or page bounds: ' + file)
  }
  // Explicit rotation ignores incorrect EXIF orientation on phone scans.
  const ratio = rotation ? info.width / info.height : info.height / info.width
  const full = Math.round(width * ratio)
  const top = Math.round(full * start)
  const rows = Math.round(full * end) - top
  const tile = source.rotate(rotation).resize(width, full, { fit: 'fill' })
    .extract({ left: 0, top, width, height: rows })
  layers.push({ input: await tile.png().toBuffer(), left: 0, top: height })
  height += rows
}

const page = sharp({ create: { width, height, channels: 3, background: 'white' } })
process.stdout.write(await page.composite(layers).jpeg({ quality: 88 }).toBuffer())
