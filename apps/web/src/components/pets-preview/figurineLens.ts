import {
  DepthTexture, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget,
  type Camera, type Scene, type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Keep preview and stills on the same optical path. Each export tile includes
// enough neighbouring pixels for the largest occlusion and aperture samples.
const border = 64
const fragmentShader = `
  uniform sampler2D beauty;
  uniform sampler2D depths;
  uniform vec2 frameSize, bufferSize, tileOrigin;
  uniform float focus, focalPixels, nearPlane, farPlane, margin;
  #include <packing>

  vec2 coord(vec2 pixel) {
    return (clamp(pixel, vec2(0.5), frameSize-0.5) - tileOrigin + margin) / bufferSize;
  }
  float distanceAt(vec2 uv) {
    return -perspectiveDepthToViewZ(texture2D(depths,uv).x, nearPlane, farPlane);
  }
  vec3 viewPoint(vec2 pixel, float z) {
    return vec3((pixel - frameSize*0.5) * z/focalPixels, -z);
  }

  void main() {
    vec2 pixel = tileOrigin + gl_FragCoord.xy;
    vec2 uv = coord(pixel);
    float z = distanceAt(uv);
    vec3 center = texture2D(beauty,uv).rgb;
    vec3 pos = viewPoint(pixel,z);
    vec3 n = normalize(cross(dFdx(pos),dFdy(pos)));
    vec3 result = center;
    if (z < 0.99 * farPlane) {
      // Sample a short neighbourhood in view space. Only geometry rising above
      // the local tangent plane should darken a crease or reflect colour into it.
      float scale = focalPixels/z;
      float radius = clamp(0.086 * scale, 2.0, 60.0);
      vec3 bounce = vec3(0.0);
      float blocked = 0.0;
      vec2 dir = vec2(1.0,0.0);
      mat2 turn = mat2(-0.73737,0.67549,-0.67549,-0.73737);
      for (int i=0; i<12; ++i) {
        vec2 offset = floor(dir * radius * (float(i)+1.0)/12.0 + 0.5);
        vec2 tap = coord(pixel+offset);
        vec3 delta = viewPoint(pixel+offset, distanceAt(tap)) - pos;
        float d = max(length(delta), 0.0001);
        float contact = max(0.0,dot(n,delta)/d-0.10) * (1.0-smoothstep(0.012,0.133,d));
        blocked += contact;
        bounce += contact * texture2D(beauty,tap).rgb;
        dir = turn*dir;
      }
      vec3 shade = vec3(1.0) - min(0.43,blocked*0.113) * vec3(1.0,0.96,0.88) + bounce * 0.023;

      // Keep the face in focus. Reject nearer samples so the blurred wings and
      // base don't pull the silhouette of the face across their edges.
      float blur = min(16.0, max(0.0,abs(z-focus)-0.32) * scale * 0.016);
      if (blur > 0.48) {
        vec3 sum = center;
        float weight = 1.0;
        for (int i=0; i<16; ++i) {
          vec2 tap = coord(pixel + dir * blur * sqrt((float(i)+0.5)/16.0));
          float w = smoothstep(-0.42,-0.09,distanceAt(tap)-z);
          sum += w * texture2D(beauty,tap).rgb;
          weight += w;
          dir = turn*dir;
        }
        result = mix(center, sum/weight, smoothstep(0.48,1.65,blur));
      }
      result *= shade;
    }
    gl_FragColor = vec4(result,1.0);
    #include <colorspace_fragment>
  }
`

export function createFigurineLens(tiled = false) {
  const margin = tiled ? border : 0
  const source = new WebGLRenderTarget(1, 1, {
    colorSpace: SRGBColorSpace, depthTexture: new DepthTexture(1, 1), samples: tiled ? 0 : 2,
  })
  const frameSize = new Vector2()
  const bufferSize = new Vector2()
  const tileOrigin = new Vector2()
  const point = new Vector3()
  const uniforms = {
    beauty: { value: source.texture }, depths: { value: source.depthTexture },
    frameSize: { value: frameSize }, bufferSize: { value: bufferSize }, tileOrigin: { value: tileOrigin },
    margin: { value: margin }, focus: { value: 0 }, focalPixels: { value: 0 },
    nearPlane: { value: 0 }, farPlane: { value: 0 },
  }
  const material = new ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, fragmentShader,
    vertexShader: 'void main() { gl_Position = vec4(position.xy,0.0,1.0); }',
  })
  const quad = new FullScreenQuad(material)
  return {
    render(gl: WebGLRenderer, scene: Scene, camera: Camera & { near: number; far: number },
      tile?: { target: WebGLRenderTarget; x: number; y: number; width: number; height: number }) {
      if (tile) {
        frameSize.set(tile.width, tile.height)
        bufferSize.set(tile.target.width + 2 * margin, tile.target.height + 2 * margin)
        tileOrigin.set(tile.x, tile.y)
      } else {
        gl.getDrawingBufferSize(frameSize)
        bufferSize.copy(frameSize)
      }
      if (!bufferSize.x || !bufferSize.y) return
      source.setSize(bufferSize.x, bufferSize.y)
      source.viewport.set(margin - tileOrigin.x, margin - tileOrigin.y, frameSize.x, frameSize.y)
      const previous = gl.getRenderTarget()
      try {
        gl.setRenderTarget(source)
        gl.render(scene, camera)
        // Near surface of the skull, even when orbiting around to the back.
        uniforms.focus.value = -point.set(0, 1.92, 0.08).applyMatrix4(camera.matrixWorldInverse).z - 0.68
        uniforms.focalPixels.value = frameSize.y * camera.projectionMatrix.elements[5] * 0.5
        uniforms.nearPlane.value = camera.near
        uniforms.farPlane.value = camera.far
        gl.setRenderTarget(tile?.target ?? null)
        quad.render(gl)
      } finally {
        gl.setRenderTarget(previous)
      }
    },
    dispose() {
      source.dispose()
      material.dispose()
      quad.dispose()
    },
  }
}
