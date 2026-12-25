import { awakeningSamples } from './awakeningSamples'
import { moteFragment, moteVertex, portraitFragment, portraitVertex } from './awakeningShaders'
import { ids, type PetId } from './growth'

export type Portrait = { image: HTMLImageElement; box: number[] }

export function place(ctx: CanvasRenderingContext2D, { image, box }: Portrait) {
  const [cx, cy, w, h] = box
  const { width, height } = ctx.canvas
  const scale = Math.min(w * width / image.naturalWidth, h * height / image.naturalHeight) / 100
  const drawnWidth = image.naturalWidth * scale, drawnHeight = image.naturalHeight * scale
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(image, cx * width / 100 - drawnWidth / 2, cy * height / 100 - drawnHeight / 2,
    drawnWidth, drawnHeight)
}

function rgb(hex: string) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
}

// Some embedded browsers disable WebGL. Reuse the contour timing on the CPU
// with a smaller swarm and a low-resolution alpha mask over the full artwork.
function canvasSwarm(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, poses: Portrait[],
  palette: { ink: string; light: string }, { vertices, delays }: ReturnType<typeof awakeningSamples>) {
  const view = canvas.getContext('2d')
  if (!view) throw new Error('无法绘制形态')
  const { width, height } = canvas
  const mask = ctx.createImageData(ctx.canvas.width, ctx.canvas.height)
  const clamp = (n: number) => Math.min(1, Math.max(0, n))
  return {
    dispose() { view.clearRect(0, 0, width, height) },
    draw(t: number) {
      const phase = t > .503 ? 1 : 0
      place(view, poses[phase])
      if (t < .19 || t > .95) return
      for (let i = 0; i < delays.length; i += 4) {
        const d = delays[i + phase] / 255
        const front = phase ? t - (.544 + .219 * d) : .254 + .208 * d - t
        mask.data[i + 3] = 255 * clamp(.5 + front / .072)
      }
      ctx.putImageData(mask, 0, 0)
      view.globalCompositeOperation = 'destination-in'
      view.drawImage(ctx.canvas, 0, 0, width, height)
      view.globalCompositeOperation = 'source-over'
      for (let i = 0; i < vertices.length; i += 8) {
        const depart = .254 + .208 * vertices[i + 4], land = .544 + .219 * vertices[i + 5]
        if (t < depart - .03 || t > land + .06) continue
        const u = clamp((t - depart) / (land - depart))
        const a = u * u * (3 - 2 * u)
        const angle = vertices[i + 6] * Math.PI * 2 + u * 2
        const depth = vertices[i + 7]
        const drift = height * (.05 + depth * .16) * Math.sin(Math.PI * u)
        const x = width * (vertices[i] * (1 - a) + vertices[i + 2] * a) + drift * Math.cos(angle)
        const y = height * (vertices[i + 1] * (1 - a) + vertices[i + 3] * a) + drift * (Math.sin(angle) - .52)
        const size = (2 + 4 * depth) * width / 640
        view.globalAlpha = .82 * clamp(Math.min(t - depart + .03, land + .06 - t) / .065)
        view.fillStyle = depth > .8 ? palette.light : palette.ink
        view.beginPath()
        view.arc(x, y, size / 2, 0, Math.PI * 2)
        view.fill()
      }
      view.globalAlpha = 1
    },
  }
}

export function createAwakeningRenderer(canvas: HTMLCanvasElement, id: PetId, before: Portrait, after: Portrait,
  palette: { ink: string; light: string }) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false })
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法启动粒子绘制')
  const cleanups: (() => void)[] = []
  const dispose = () => { for (const release of cleanups.splice(0)) release() }
  const width = canvas.clientWidth < 460 ? 960 : 1280
  canvas.width = width
  canvas.height = width * 9 / 16
  const count = !gl ? 2200 : width === 960 ? 6400 : 9600
  const poses = [before, after]
  // The fur mask only schedules the effect. The visible coat stays at full resolution.
  scratch.width = 448
  scratch.height = 252
  const masks = poses.map(pose => {
    place(ctx, pose)
    return ctx.getImageData(0, 0, scratch.width, scratch.height)
  })
  const samples = awakeningSamples(masks[0], masks[1], count)
  if (!gl) return canvasSwarm(canvas, ctx, poses, palette, samples)

  const program = (vertex: string, fragment: string, attributes: string[]) => {
    const handle = gl.createProgram()
    if (!handle) throw new Error('无法创建粒子程序')
    cleanups.push(() => gl.deleteProgram(handle))
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)
      if (!shader) throw new Error('无法创建着色器')
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      gl.deleteShader(shader)
    }
    attributes.forEach((name, i) => gl.bindAttribLocation(handle, i, name))
    gl.linkProgram(handle)
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle) ?? '着色器不可用')
    gl.useProgram(handle)
    gl.uniform3fv(gl.getUniformLocation(handle, 'ink'), rgb(palette.ink))
    gl.uniform3fv(gl.getUniformLocation(handle, 'light'), rgb(palette.light))
    return { handle, clock: gl.getUniformLocation(handle, 'time') }
  }

  const buffer = (data: Float32Array) => {
    const handle = gl.createBuffer()
    if (!handle) throw new Error('无法创建粒子缓冲')
    cleanups.push(() => gl.deleteBuffer(handle))
    gl.bindBuffer(gl.ARRAY_BUFFER, handle)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    return handle
  }

  try {
    const body = program(portraitVertex, portraitFragment, ['position'])
    const texture = (name: string, unit: number) => {
      const handle = gl.createTexture()
      if (!handle) throw new Error('无法创建形态纹理')
      cleanups.push(() => gl.deleteTexture(handle))
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, handle)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.uniform1i(gl.getUniformLocation(body.handle, name), unit)
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    scratch.width = width
    scratch.height = canvas.height
    poses.forEach((pose, i) => {
      place(ctx, pose)
      texture(i ? 'after' : 'before', i)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scratch)
    })
    texture('delays', 2)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, masks[0].width, masks[0].height, 0, gl.RGBA, gl.UNSIGNED_BYTE, samples.delays)
    const quad = buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]))
    const points = buffer(samples.vertices)
    const motes = program(moteVertex, moteFragment, ['endpoints', 'traits'])
    gl.uniform1f(gl.getUniformLocation(motes.handle, 'material'), ids.indexOf(id))
    gl.uniform1f(gl.getUniformLocation(motes.handle, 'density'), width / 640)
    gl.viewport(0, 0, width, canvas.height)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.enableVertexAttribArray(0)
    return {
      dispose,
      draw(t: number) {
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.useProgram(body.handle)
        gl.uniform1f(body.clock, t)
        gl.bindBuffer(gl.ARRAY_BUFFER, quad)
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.useProgram(motes.handle)
        gl.uniform1f(motes.clock, t)
        gl.bindBuffer(gl.ARRAY_BUFFER, points)
        gl.enableVertexAttribArray(1)
        gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0)
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16)
        gl.drawArrays(gl.POINTS, 0, count)
        gl.disableVertexAttribArray(1)
      },
    }
  } catch (error) {
    dispose()
    throw error
  }
}
