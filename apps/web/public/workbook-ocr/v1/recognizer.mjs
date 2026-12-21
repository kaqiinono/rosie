import { env, InferenceSession, Tensor } from './ort.wasm.bundle.min.mjs'

// A single WASM thread works without cross-origin isolation, including inside the PWA.
env.wasm.numThreads = 1
env.wasm.proxy = false
let session
let alphabet

async function asset(name) {
  const url = new URL(name,import.meta.url).href
  const cache = await self.caches?.open('workbook-ocr-v1').catch(() => undefined)
  const cached = await cache?.match(url).catch(() => undefined)
  if (cached) return cached
  const response = await fetch(url,{ signal: AbortSignal.timeout(45000) })
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw Error('asset')
  if (cache) await cache.put(url,response.clone()).catch(() => {})
  return response
}

async function start() {
  const [model,wasm,chars] = await Promise.all([
    asset('inference.onnx').then(r => r.arrayBuffer()),
    asset('ort-wasm-simd-threaded.wasm').then(r => r.arrayBuffer()),
    asset('characters.json').then(r => r.json()),
  ])
  alphabet = ['', ...chars, ' ']
  env.wasm.wasmBinary = new Uint8Array(wasm)
  session = await InferenceSession.create(new Uint8Array(model),{ executionProviders: ['wasm'] })
  self.postMessage({ ready: true })
}

// CTC blank is index 0. Collapse repeated time steps, keeping the strongest frame's alternatives.
function decode(output) {
  const [batch,steps,classes] = output.dims
  if (batch !== 1 || classes !== alphabet.length) throw Error('alphabet')
  const rows = []
  let previous = 0
  for (let t = 0; t < steps; t++) {
    const scores = output.data.subarray(t*classes,(t+1)*classes)
    let top = 0
    for (let i = 1; i < classes; i++) if (scores[i] > scores[top]) top = i
    if (top && alphabet[top].trim()) {
      if (previous !== top) rows.push([])
      const row = rows[rows.length-1]
      if (!row.length || row[0].score < scores[top]) {
        row.length = 0
        row.push({ text: alphabet[top], score: scores[top] })
        for (let i = 1; i < classes; i++) {
          if (i === top || scores[i] < 0.015 || (row.length === 4 && scores[i] <= row[3].score)) continue
          row.push({ text: alphabet[i], score: scores[i] })
          row.sort((a,b) => b.score-a.score)
          if (row.length > 4) row.pop()
        }
      }
    }
    previous = top
  }
  return rows
}

self.onmessage = async ({ data: { id, gray, width } }) => {
  try {
    const plane = width*48
    const input = new Float32Array(plane*3)
    // 48px BGR, mean/std 0.5. Leave padding at normalized zero.
    const stride = gray.length/48
    for (let y = 0; y < 48; y++) {
      for (let x = 0; x < stride; x++) input[y*width+x] = gray[y*stride+x]/127.5 - 1
    }
    input.set(input.subarray(0,plane),plane)
    input.set(input.subarray(0,plane),plane*2)
    const result = await session.run({ [session.inputNames[0]]: new Tensor('float32',input,[1,3,48,width]) })
    const output = result[session.outputNames[0]]
    const rows = decode(output)
    output.dispose()
    self.postMessage({ id,rows })
  } catch {
    self.postMessage({ id,error: true })
  }
}
start().catch(async () => {
  // A partial download or invalid cached response must not poison subsequent retries.
  await self.caches?.delete('workbook-ocr-v1').catch(() => {})
  self.postMessage({ error: true })
})
