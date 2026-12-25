import * as THREE from 'three'
import { GLOW, hash } from './voxels'

/** One kind of speck in the air: snow, ash, embers, leaves, fireflies. Speeds are tiles per second. */
export interface Specks { color: number; count: number; size: number; /** Below zero it falls. */ rise: number; wind: number; sway: number; /** 0 is steady, 1 goes fully dark in between. */ flicker: number; glow?: boolean }
/** What hangs in the air of a place. */
export interface AirLook { mist: number; /** Opacity of the thickest wisps, 0 to 1. */ density: number; /** Tiles per second. */ drift: number; specks: Specks[] }

/** Specks live in a box of this size that follows the view and wraps around, so they never run out. */
const WIDTH = 46
const HEIGHT = 9
/** Low sheets of mist: people stand in the first, and only heads and roofs clear the second. */
const SHEETS = [{ y: 0.32, share: 1, shift: 0 }, { y: 0.95, share: 0.6, shift: 0.43 }]

let cloud: THREE.DataTexture | null = null
/** Soft seamless noise, shared by every stage. */
function clouds(): THREE.DataTexture {
  if (cloud) return cloud
  const n = 128
  const data = new Uint8Array(n * n * 4)
  const ease = (t: number) => t * t * (3 - 2 * t)
  const layer = (x: number, y: number, cells: number) => {
    const fx = (x / n) * cells
    const fy = (y / n) * cells
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const at = (a: number, b: number) => hash(a % cells, b % cells, 80 + cells)
    const a = ease(fx - i)
    const b = ease(fy - j)
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = (layer(x, y, 4) * 0.55 + layer(x, y, 9) * 0.3 + layer(x, y, 20) * 0.15) * 255
    data.set([v, v, v, 255], (y * n + x) * 4)
  }
  cloud = new THREE.DataTexture(data, n, n)
  cloud.wrapS = cloud.wrapT = THREE.RepeatWrapping
  cloud.magFilter = cloud.minFilter = THREE.LinearFilter
  cloud.needsUpdate = true
  return cloud
}

const MIST_VERTEX = `
varying vec2 vAt;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vAt = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`
// Thin around the hero, so that fights stay readable, and gone before the edge of the sheet.
const MIST_FRAGMENT = `
uniform sampler2D uCloud;
uniform vec3 uColor;
uniform vec2 uFocus;
uniform float uTime, uDensity, uDrift, uFar, uShift;
varying vec2 vAt;
void main() {
  float t = uTime * uDrift;
  float slow = texture2D(uCloud, vAt / 34.0 + vec2(t, t * 0.6) / 34.0 + uShift).r;
  float fast = texture2D(uCloud, vAt / 15.0 + vec2(-t * 0.7, t) / 15.0 - uShift).r;
  float wisp = smoothstep(0.44, 0.7, slow * 0.6 + fast * 0.4);
  float d = distance(vAt, uFocus);
  float clear = mix(0.3, 1.0, smoothstep(2.0, 11.0, d));
  gl_FragColor = vec4(uColor, (0.06 + 0.94 * wisp) * uDensity * clear * (1.0 - smoothstep(uFar * 0.6, uFar, d)));
}`

// All movement happens here, so thousands of specks cost the processor nothing.
const SPECK_VERTEX = `
attribute vec4 aSeed;
uniform vec2 uFocus;
uniform float uTime, uSize, uScale, uRise, uWind, uSway, uFlicker;
varying float vLight;
void main() {
  vec3 box = vec3(${WIDTH.toFixed(1)}, ${HEIGHT.toFixed(1)}, ${WIDTH.toFixed(1)});
  float own = 0.6 + aSeed.w * 0.8;
  vec3 p = aSeed.xyz * box + vec3(uWind, uRise, uWind * 0.4) * uTime * own;
  p.x += sin(uTime * own + aSeed.w * 40.0) * uSway;
  p.z += cos(uTime * own * 0.8 + aSeed.x * 40.0) * uSway;
  vec3 low = vec3(uFocus.x - box.x * 0.5, -0.4, uFocus.y - box.z * 0.5);
  vec3 part = fract((p - low) / box);
  p = low + part * box;
  vec3 rim = smoothstep(vec3(0.0), vec3(0.1), part) * smoothstep(vec3(0.0), vec3(0.1), 1.0 - part);
  vLight = 1.0 - uFlicker * (0.5 + 0.5 * sin(uTime * (1.0 + aSeed.y * 2.5) + aSeed.z * 60.0));
  vec4 view = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  gl_PointSize = max(1.0, uSize * own * uScale / -view.z) * rim.x * rim.y * rim.z;
}`
const SPECK_FRAGMENT = `
uniform vec3 uColor;
varying float vLight;
void main() {
  // Round, with a soft edge.
  gl_FragColor = vec4(uColor, vLight * (1.0 - smoothstep(0.34, 0.5, distance(gl_PointCoord, vec2(0.5)))));
}`

/** Mist and drifting specks of the place in view. */
export class Air {
  readonly root = new THREE.Group()
  private readonly focus = { value: new THREE.Vector2() }
  private readonly time = { value: 0 }
  private readonly far = { value: 30 }
  private readonly scale = { value: 1 }

  set(look: AirLook) {
    this.clear()
    for (const s of SHEETS) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        vertexShader: MIST_VERTEX, fragmentShader: MIST_FRAGMENT, transparent: true, depthWrite: false,
        uniforms: {
          uCloud: { value: clouds() }, uColor: { value: new THREE.Color(look.mist) }, uDensity: { value: look.density * s.share }, uDrift: { value: look.drift },
          uShift: { value: s.shift }, uFocus: this.focus, uTime: this.time, uFar: this.far,
        },
      }))
      sheet.rotation.x = -Math.PI / 2
      sheet.position.y = s.y
      // Before every other see-through thing: warnings on the ground must show through the mist.
      sheet.renderOrder = -1
      this.root.add(sheet)
    }
    look.specks.forEach((s, k) => {
      const seed = new Float32Array(s.count * 4)
      for (let i = 0; i < seed.length; i++) seed[i] = hash(i, k, 91)
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(s.count * 3), 3))
      geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
      const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
        vertexShader: SPECK_VERTEX, fragmentShader: SPECK_FRAGMENT, transparent: true, depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color(s.color).multiplyScalar(s.glow ? GLOW : 1) }, uSize: { value: s.size }, uRise: { value: s.rise }, uWind: { value: s.wind },
          uSway: { value: s.sway }, uFlicker: { value: s.flicker }, uFocus: this.focus, uTime: this.time, uScale: this.scale,
        },
      }))
      this.root.add(points)
    })
    for (const o of this.root.children) o.frustumCulled = false
  }

  /** `reach` is the distance of the camera, `scale` how many pixels one tile covers at distance one. */
  frame(time: number, focus: THREE.Vector3, reach: number, scale: number) {
    this.time.value = time
    this.focus.value.set(focus.x, focus.z)
    this.far.value = Math.max(26, reach * 1.2)
    this.scale.value = scale
    SHEETS.forEach((s, i) => {
      const sheet = this.root.children[i]
      if (!sheet) return
      sheet.position.set(focus.x, s.y, focus.z)
      sheet.scale.setScalar(this.far.value * 2)
    })
  }

  clear() {
    for (const o of this.root.children as (THREE.Mesh | THREE.Points)[]) {
      o.geometry.dispose()
      ;(o.material as THREE.Material).dispose()
    }
    this.root.clear()
  }
}
