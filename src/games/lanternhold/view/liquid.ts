import * as THREE from 'three'

/**
 * Water and lava:
 * water has moving ripples, glints and foam along its banks, lava has drifting crust with glowing cracks.
 */
export interface LiquidLook {
  lava: boolean
  color: number
  /** Above 1 the bloom picks it up. */
  power: number
  /** Second colour of the light that drifts over lava. */
  shine?: number
  /** Tiles a second along x and z. */
  flow: [number, number]
}
/** Where the liquid is: 0 in the middle, 1 on land. One value for each tile, starting at x0, z0. */
export interface Shore { x0: number; z0: number; w: number; h: number; land: (x: number, z: number) => boolean }

const NOISE = `
uniform float uTime, uLava;
uniform vec2 uFlow;
uniform vec4 uArea;
uniform sampler2D uShore;
uniform vec3 uShine;
varying vec2 vAt;
float chance(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
float cloud(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y);
}
/** Distance to the closest border between plates of crust, and the number of the plate. */
vec2 plates(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float near = 9.0, next = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    float r = chance(i + o);
    vec2 at = o + 0.5 + 0.38 * sin(uTime * 0.25 + 6.28 * vec2(r, chance(i + o + 7.0))) - f;
    float d = dot(at, at);
    if (d < near) { next = near; near = d; id = r; } else if (d < next) next = d;
  }
  return vec2(sqrt(next) - sqrt(near), id);
}`
const SURFACE = `
  float bank = uArea.z > 0.0 ? texture2D(uShore, (vAt - uArea.xy) / uArea.zw).r : 0.0;
  vec2 at = vAt - uFlow * uTime;
  vec3 tint = diffuseColor.rgb;
  if (uLava > 0.5) {
    vec2 plate = plates(at * 0.55 + cloud(at * 0.9) * 0.6);
    float pulse = 0.75 + 0.25 * sin(uTime * 0.9 + cloud(vAt * 0.4) * 9.0);
    float crack = 1.0 - smoothstep(0.0, 0.05 + 0.2 * cloud(at * 0.5 + 3.0), plate.x);
    float crust = 0.07 + 0.16 * plate.y * pulse;
    float heat = max(crust, crack * pulse) * (1.0 - 0.55 * smoothstep(0.3, 0.9, bank));
    diffuseColor.rgb = tint * heat + (tint * 0.5 + tint.r * vec3(0.1, 0.5, 0.12)) * pow(crack, 3.0) * pulse;
    // Silk bands of light glide over the crust.
    float band = cloud(vec2(dot(vAt, vec2(0.5, 0.35)) + cloud(vAt * 0.3 + uTime * 0.05) * 3.0 - uTime * 0.12, dot(vAt, vec2(-0.05, 0.08))));
    diffuseColor.rgb += mix(tint * 0.5, uShine, smoothstep(0.5, 0.85, band)) * smoothstep(0.45, 0.8, band) * (uArea.z > 0.0 ? 0.16 : 0.42);
  } else {
    // Still pools in a room are small, so their ripples are too.
    if (length(uFlow) < 0.1) at *= 2.2;
    float a = cloud(at * 1.3 + vec2(uTime * 0.22, -uTime * 0.13));
    float b = cloud(at * 1.7 - vec2(uTime * 0.16, uTime * 0.2) + 31.0);
    float ripple = smoothstep(0.88, 0.99, 1.0 - abs(a - b)) * smoothstep(0.42, 0.7, cloud(at * 0.8 + 17.0));
    float deep = 0.3 + 0.4 * cloud(at * 0.35 + 9.0);
    vec2 cell = floor(vAt * 5.0);
    float glint = step(0.985, chance(cell + floor(uTime * 2.0 + chance(cell) * 2.0))) * ripple * smoothstep(0.45, 0.1, length(fract(vAt * 5.0) - 0.5));
    float edge = 0.8 + 0.12 * sin(uTime * 1.3 + cloud(vAt * 1.5) * 8.0) * (1.0 - bank);
    float foam = smoothstep(edge - 0.05, edge + 0.05, bank + a * 0.25);
    diffuseColor.rgb = tint * (deep + ripple * 0.55) + (vec3(0.7) + tint * 0.6) * (foam * 0.3 + glint * 1.2);
  }
`

function shoreMap(s: Shore): THREE.DataTexture {
  const data = new Uint8Array(s.w * s.h * 4)
  for (let z = 0; z < s.h; z++) for (let x = 0; x < s.w; x++) data.fill(s.land(s.x0 + x, s.z0 + z) ? 255 : 0, (z * s.w + x) * 4, (z * s.w + x) * 4 + 4)
  const map = new THREE.DataTexture(data, s.w, s.h)
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

export function liquidMaterial(look: LiquidLook, shore?: Shore): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.color).multiplyScalar(look.power) })
  const map = shore ? shoreMap(shore) : null
  const uniforms = {
    uTime: { value: 0 }, uLava: { value: look.lava ? 1 : 0 }, uFlow: { value: new THREE.Vector2(...look.flow) }, uShine: { value: new THREE.Color(look.shine ?? look.color) },
    uArea: { value: new THREE.Vector4(shore?.x0 ?? 0, shore?.z0 ?? 0, shore?.w ?? 0, shore?.h ?? 0) }, uShore: { value: map },
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace('#include <map_fragment>', SURFACE)
  }
  material.customProgramCacheKey = () => 'liquid'
  // Wraps after an hour, before the numbers get too large for the graphics card.
  material.userData.tick = () => (uniforms.uTime.value = (performance.now() / 1000) % 3600)
  if (map) material.addEventListener('dispose', () => map.dispose())
  return material
}

/** One flat surface over the given tiles. */
export function pool(tiles: { x: number; z: number }[], y: number, material: THREE.MeshBasicMaterial): THREE.Mesh {
  const at = tiles.flatMap(({ x, z }) => [x, y, z, x, y, z + 1, x + 1, y, z + 1, x, y, z, x + 1, y, z + 1, x + 1, y, z])
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setIndex(Array.from({ length: at.length / 3 }, (_, i) => i))
  return surface(geometry, material)
}
/** A sea around a middle point. */
export function sea(x: number, y: number, z: number, size: number, material: THREE.MeshBasicMaterial): THREE.Mesh {
  const mesh = surface(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), material)
  mesh.position.set(x, y, z)
  return mesh
}
function surface(geometry: THREE.BufferGeometry, material: THREE.MeshBasicMaterial): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData.ownMaterial = true
  mesh.onBeforeRender = () => (material.userData.tick as () => void)()
  return mesh
}

/** A line on the ground that a curtain of light stands on. */
export type Hem = [x0: number, z0: number, x1: number, z1: number]

const CURTAIN_VERTEX = `
uniform float uTime;
varying vec3 vAt;
varying float vRise;
void main() {
  vRise = uv.y;
  vec3 p = position;
  // The upper edge sways, the hem stays on the lava.
  p.x += sin(p.z * 0.7 + uTime * 0.6) * 0.35 * uv.y;
  p.z += cos(p.x * 0.6 - uTime * 0.5) * 0.35 * uv.y;
  vec4 at = modelMatrix * vec4(p, 1.0);
  vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`
const CURTAIN_FRAGMENT = `
uniform float uTime, uPower;
uniform vec3 uLow, uHigh;
varying vec3 vAt;
varying float vRise;
void main() {
  float along = vAt.x * 0.8 - vAt.z * 0.65;
  float fold = 0.5 + 0.5 * sin(along * 1.7 + sin(along * 0.45 + uTime * 0.35) * 2.6 + uTime * 0.5);
  float ray = 0.6 + 0.4 * sin(along * 6.5 - uTime * 0.9 + sin(along * 1.3) * 2.0);
  float breath = 0.55 + 0.45 * sin(uTime * 0.4 + along * 0.21);
  float light = fold * ray * breath * pow(clamp(1.0 - vRise, 0.0, 1.0), 1.6) * smoothstep(0.0, 0.08, vRise);
  gl_FragColor = vec4(mix(uLow, uHigh, smoothstep(0.05, 0.7, vRise + fold * 0.2)) * light * uPower, 1.0);
}`

/** Curtains of light like an aurora. They only add light, so their order does not matter. */
export function aurora(hems: Hem[], y: number, height: number, colors: [low: number, high: number], power: number): THREE.Mesh {
  const at: number[] = []
  const uv: number[] = []
  const index: number[] = []
  for (const [x0, z0, x1, z1] of hems) {
    const n = at.length / 3
    at.push(x0, y, z0, x1, y, z1, x1, y + height, z1, x0, y + height, z0)
    uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    index.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const time = { value: 0 }
  const material = new THREE.ShaderMaterial({
    vertexShader: CURTAIN_VERTEX, fragmentShader: CURTAIN_FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTime: time, uPower: { value: power }, uLow: { value: new THREE.Color(colors[0]) }, uHigh: { value: new THREE.Color(colors[1]) } },
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.userData.ownMaterial = true
  mesh.onBeforeRender = () => (time.value = (performance.now() / 1000) % 3600)
  return mesh
}

/** Long waving lines across an area, `gap` tiles apart. */
export function waves(x0: number, z0: number, x1: number, z1: number, gap: number, keep: (x: number, z: number) => boolean = () => true): Hem[] {
  const out: Hem[] = []
  const bend = (x: number, row: number) => row + Math.sin(x * 0.19 + row) * 2.4 + Math.sin(x * 0.43) * 0.8
  for (let row = z0; row <= z1; row += gap) for (let x = x0; x < x1; x += 1.5) {
    if (keep(x + 0.75, bend(x + 0.75, row))) out.push([x, bend(x, row), x + 1.5, bend(x + 1.5, row)])
  }
  return out
}
