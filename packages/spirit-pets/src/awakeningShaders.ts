// All coordinates are normalized to the scene, origin at the upper left.
export const portraitVertex = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position;
  gl_Position = vec4(position * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`

// Use the same alpha-distance field for the dissolving artwork and the points
// leaving it. The face stays intact while the outer hairs turn to light.
const timing = `
float releaseAt(float d) { return .254 + .208 * d; }
float arriveAt(float d) { return .544 + .219 * d; }
`

export const portraitFragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D before, after, delays;
uniform vec3 ink, light;
uniform float time;
${timing}
void main() {
  bool arriving = time > .503;
  vec2 field = texture2D(delays, uv).rg;
  vec4 pet = arriving ? texture2D(after, uv) : texture2D(before, uv);
  if (pet.a < .002) discard;
  float distanceToFront = arriving ? time - arriveAt(field.g) : releaseAt(field.r) - time;
  float visible = smoothstep(-.036, .036, distanceToFront);
  float rim = 1. - smoothstep(.0, .066, abs(distanceToFront));
  vec3 color = pet.rgb / pet.a;
  // Pick up painted accents such as the jade on Baize's antlers first.
  float tint = max(max(color.r, color.g), color.b) - min(min(color.r, color.g), color.b);
  float breath = 1. - smoothstep(.0, .125, abs(.31 - uv.y * .18 - time));
  color = mix(color, light, breath * min(.78, .09 + 1.3 * tint));
  color = mix(color, ink, rim * .68);
  color = mix(color, light, rim * rim * .94);
  float alpha = pet.a * visible;
  gl_FragColor = vec4(color * alpha, alpha);
}`

export const moteVertex = `
precision highp float;
attribute vec4 endpoints, traits;
uniform float time, density;
varying mediump vec3 speck;
${timing}
void main() {
  float seed = traits.z;
  float depth = traits.w;
  float depart = releaseAt(traits.x);
  float land = arriveAt(traits.y);
  float u = clamp((time - depart) / (land - depart), 0., 1.);
  float a = smoothstep(0., 1., u);
  float drift = sin(3.141593 * u);
  float angle = fract(seed * 17.) * 6.283185 + u * (1. + depth * 2.);
  vec2 p = mix(endpoints.xy, endpoints.zw, a);
  vec2 aspect = vec2(1.77778, 1.);
  vec2 local = (p - .5) * aspect;
  // Project a shallow spiral in depth. Neighbouring particles follow the
  // same updraft, but each carries a small, independent lateral velocity.
  float spin = drift * (.55 + .22 * sin(local.x * 9. + time * 7.));
  vec2 wind = vec2(cos(angle), sin(angle)) * (.025 + .17 * depth * depth);
  wind.y -= .05 + .064 * cos(local.x * 7. + u * 3.);
  wind.x += .064 * sin(local.y * 8. - u * 4.);
  vec2 arc = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * local;
  float z = (depth - .5) * .35 * drift;
  p = .5 + (arc + wind * drift) / ((1. - z) * aspect);
  float opacity = smoothstep(depart - .034, depart + .015, time)
    * (1. - smoothstep(land - .018, land + .052, time));
  // A few embers keep some of their momentum as the body settles.
  if (seed > .94) {
    float tail = max(0., time - land);
    p += vec2(.18 * sin(angle), -.58) * tail;
    opacity = smoothstep(depart - .06, depart, time) * (1. - smoothstep(land, land + .18, time));
  }
  float flash = .5 + .5 * sin(seed * 323. + time * (24. + 38. * depth));
  float radius = 1.7 + depth * 2.8 + flash * .85;
  if (seed > .94) radius *= 2.18;
  gl_PointSize = max(1., radius * density * (.4 + .6 * opacity) / (1. - z));
  gl_Position = vec4(p * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  speck = vec3(seed, opacity * (.63 + flash * .37), flash);
}`

export const moteFragment = `
precision mediump float;
uniform vec3 ink, light;
uniform float material;
varying mediump vec3 speck;
void main() {
  if (speck.y < .01) discard;
  vec2 q = gl_PointCoord * 2. - 1.;
  float angle = speck.x * 27. + 1.2 * speck.z;
  vec2 p = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * q;
  vec3 pigment = ink;
  float d = length(p);
  if (material == 1.) d = abs(p.x) * .94 + p.y * p.y * 2.8; // bamboo leaf
  if (material == 2.) d = length(p) + .23 * p.y;           // water
  if (material == 3.) pigment = .62 + .35 * cos(vec3(0.,2.,4.) + speck.x * 90.);
  if (material == 4.) d = length(q * vec2(1.55,.9)) - .22 * q.y;
  if (material == 5.) d = length(p * vec2(1.3,1.)) + max(0., .18 - abs(p.x));
  if (material == 6.) d = abs(p.x) + abs(p.y);
  if (speck.x > .94 && (material == 0. || material == 3. || material == 6.))
    d = min(d, 4.5 * abs(q.x * q.y) + length(q) * .84);
  float alpha = (1. - smoothstep(.45, 1., d)) * speck.y;
  vec3 color = mix(pigment, light, (1. - smoothstep(.02, .61, d)) * (.52 + .48 * speck.z));
  gl_FragColor = vec4(color * alpha, alpha);
}`
