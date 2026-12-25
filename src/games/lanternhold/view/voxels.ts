import * as THREE from 'three'

/**
 * What is drawn inside the bounds of a piece; without a shape it is a plain block.
 * turned: a profile spun around an axis, or a faceted one with few `sides` (blades, crystals, rocks).
 * slab: a block that narrows towards the top (roofs, tents, wedges). path: a bent rod. sheet: cloth, wings, leaves.
 */
export type Shape = 'soft' | 'ball' | 'tube' | 'turned' | 'slab' | 'path' | 'sheet'
type Spot3 = readonly [number, number, number]
/** Width as a share of the piece, and height from 0 to 1. */
export type Profile = readonly (readonly [number, number])[]
/** One piece of a model. x, y, z is the low corner; y is up. */
export interface Box {
  x: number; y: number; z: number; w: number; h: number; d: number; c: number; glow?: boolean; shape?: Shape
  /** For tubes: width at the upper and lower end, as a share of the box. */
  top?: number; foot?: number
  /** For tubes and turned pieces: along z instead of upright. */
  lying?: boolean
  profile?: Profile
  /** For turned pieces: this many flat faces instead of a round skin. */
  sides?: number
  /** For slabs: width and depth of the upper end, as shares. */
  taper?: readonly [number, number]
  /** For slabs: each side is split into this many boards or shingles, all of a slightly different tone. */
  boards?: number
  /** Turns the finished piece around its middle: around x, then y, then z. */
  tilt?: Spot3
  /** For paths: points with a radius each. For sheets: rows of points. All from the low corner. */
  points?: readonly (readonly number[])[]
  rows?: readonly (readonly Spot3[])[]
}
export const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, glow = false): Box => ({ x, y, z, w, h, d, c, glow })
/** Centred on x and z. */
export const mid = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, glow = false) =>
  box(x - w / 2, y, z - d / 2, w, h, d, c, glow)
type Mid = Parameters<typeof mid>
/** A block with rounded edges. */
export const soft = (...a: Mid): Box => ({ ...mid(...a), shape: 'soft' })
export const ball = (...a: Mid): Box => ({ ...mid(...a), shape: 'ball' })
/** Upright and round; `top` and `foot` below 1 taper it, 0 ends in a point. */
export const tube = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, o: { top?: number; foot?: number; glow?: boolean; lying?: boolean } = {}): Box => ({ ...mid(x, y, z, w, h, d, c, o.glow), shape: 'tube', top: o.top, foot: o.foot, lying: o.lying })
type Turned = { lying?: boolean; glow?: boolean; sides?: number; tilt?: Spot3 }
export const turned = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, profile: Profile, o: Turned = {}): Box => ({ ...mid(x, y, z, w, h, d, c, o.glow), shape: 'turned', profile, lying: o.lying, sides: o.sides, tilt: o.tilt })
type Slab = { glow?: boolean; boards?: number; tilt?: Spot3 }
/** Centred on x and z; `tx` and `tz` are what is left of width and depth at the upper end. */
export const slab = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, tx = 1, tz = tx, o: Slab = {}): Box => ({ ...mid(x, y, z, w, h, d, c, o.glow), shape: 'slab', taper: [tx, tz], boards: o.boards, tilt: o.tilt })
/** A rod through points of [x, y, z, radius]; three points or more make a smooth bend. */
export function path(points: readonly (readonly [number, number, number, number])[], c: number, glow = false): Box {
  const low = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k]! - p[3])))
  const high = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k]! + p[3])))
  return { ...box(low[0]!, low[1]!, low[2]!, high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!, c, glow), shape: 'path', points: points.map((p) => [p[0] - low[0]!, p[1] - low[1]!, p[2] - low[2]!, p[3]]) }
}
/** A thin skin through rows of points, seen from both sides. */
export function sheet(rows: readonly (readonly Spot3[])[], c: number, glow = false): Box {
  const all = rows.flat()
  const low = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k]!)))
  const high = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k]!)))
  return { ...box(low[0]!, low[1]!, low[2]!, high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!, c, glow), shape: 'sheet', rows: rows.map((row) => row.map((p) => [p[0] - low[0]!, p[1] - low[1]!, p[2] - low[2]!] as const)) }
}
export const tilted = (b: Box, x: number, y = 0, z = 0): Box => ({ ...b, tilt: [x, y, z] })
export const moved = (boxes: readonly Box[], x: number, y: number, z: number): Box[] => boxes.map((b) => ({ ...b, x: b.x + x, y: b.y + y, z: b.z + z }))
/** The same pieces larger or smaller, measured from the pivot. */
export const scaled = (boxes: readonly Box[], kx: number, ky = kx, kz = kx): Box[] => boxes.map((b) => ({
  ...b, x: b.x * kx, y: b.y * ky, z: b.z * kz, w: b.w * kx, h: b.h * ky, d: b.d * kz,
  ...(b.points && { points: b.points.map((p) => [p[0]! * kx, p[1]! * ky, p[2]! * kz, p[3]! * Math.min(kx, ky, kz)]) }),
  ...(b.rows && { rows: b.rows.map((row) => row.map((p) => [p[0] * kx, p[1] * ky, p[2] * kz] as const)) }),
}))
/** The same pieces on the side that faces x instead of z. */
export const sideways = (boxes: readonly Box[]): Box[] => boxes.map((b) => ({
  ...b, x: b.z, z: b.x, w: b.d, d: b.w,
  ...(b.taper && { taper: [b.taper[1], b.taper[0]] as const }),
  ...(b.tilt && { tilt: [-b.tilt[2], -b.tilt[1], -b.tilt[0]] as const }),
  ...(b.points && { points: b.points.map((p) => [p[2]!, p[1]!, p[0]!, p[3]!]) }),
  ...(b.rows && { rows: b.rows.map((row) => row.map((p) => [p[2], p[1], p[0]] as const)) }),
}))


/** Soft noise that repeats after `n` cells. */
function cloud(x: number, y: number, n: number, salt: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const ease = (t: number) => t * t * (3 - 2 * t)
  const [a, b] = [ease(x - i), ease(y - j)]
  const at = (p: number, q: number) => hash(((p % n) + n) % n, ((q % n) + n) % n, salt)
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}

let texture: THREE.DataTexture | null = null
/** Faint brushwork that everything is multiplied with, so that large faces do not look like plastic. */
export function grain(): THREE.DataTexture {
  if (texture) return texture
  const n = 64
  const data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = 205 + cloud(x / 16, y / 16, 4, 1) * 22 + cloud(x / 6.4, y / 6.4, 10, 2) * 16 + cloud(x / 2, y / 2, 32, 3) * 12
    data.set([v, v, v, 255], (y * n + x) * 4)
  }
  return (texture = painted(data, n))
}

function painted(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.colorSpace = THREE.SRGBColorSpace
  t.needsUpdate = true
  return t
}

/** How far lit things go past white; the bloom pass turns the excess into a halo. */
export const GLOW = 1.7

let solid: THREE.MeshLambertMaterial | null = null
let glow: THREE.MeshBasicMaterial | null = null
export const blockMaterial = () => (solid ??= new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() }))
export const glowMaterial = () => (glow ??= new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(GLOW) }))

interface Point { p: [number, number, number]; n: [number, number, number] }

/** How far from a surface its neighbours still cast a soft shadow on it. */
const NEAR = 0.07
/** Rods, cloth and tilted pieces fill too little of their box to say where they shade. */
const shades = (b: Box) => !b.glow && !b.tilt && b.shape !== 'path' && b.shape !== 'sheet' && Math.max(b.w, b.h, b.d) > 0.14
/** Distance to a piece, below zero inside it. Round ones count as ellipsoids. */
function distance(b: Box, x: number, y: number, z: number): number {
  const [a, h, d] = [b.w / 2, b.h / 2, b.d / 2]
  const [u, v, w] = [Math.abs(x - b.x - a), Math.abs(y - b.y - h), Math.abs(z - b.z - d)]
  if (b.shape === 'ball' || (b.shape === 'turned' && !b.sides)) return (Math.hypot(u / a, v / h, w / d) - 1) * Math.min(a, h, d)
  const [i, j, k] = [u - a, v - h, w - d]
  return Math.hypot(Math.max(0, i), Math.max(0, j), Math.max(0, k)) + Math.min(0, Math.max(i, j, k))
}

/** Where the grain lies on a surface that faces `n`: seen from above, from the side or from the front. */
const flatten = ([x, y, z]: Spot3, n: Spot3): [number, number] =>
  Math.abs(n[1]) > 0.7 ? [x / 2, z / 2] : Math.abs(n[0]) > Math.abs(n[2]) ? [z / 2, y / 2] : [x / 2, y / 2]

/** Collects quads into one geometry. */
class Quads {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private idx: number[] = []
  /** Where the corners of each piece begin and end. */
  private readonly pieces: { b: Box; from: number; to: number }[] = []
  get empty() {
    return this.idx.length === 0
  }
  /** Corners run counter-clockwise seen from outside; `shade` darkens each corner, `tints` colours each one by itself. */
  quad(p: readonly number[], n: readonly [number, number, number], color: THREE.Color, shade: readonly number[] = [1, 1, 1, 1], tints?: readonly THREE.Color[]) {
    const base = this.pos.length / 3
    this.pos.push(...p)
    for (let i = 0; i < 4; i++) {
      const x = p[i * 3]!
      const y = p[i * 3 + 1]!
      const z = p[i * 3 + 2]!
      this.nor.push(...n)
      this.uv.push(...flatten([x, y, z], n))
      const s = shade[i]!
      const c = tints?.[i] ?? color
      this.col.push(c.r * s, c.g * s, c.b * s)
    }
    // Split along the brighter diagonal so that corner shadows look even.
    if (shade[0]! + shade[2]! >= shade[1]! + shade[3]!) this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    else this.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base)
  }
  box(b: Box, color = new THREE.Color(b.c)) {
    const { x, y, z } = b
    const X = x + b.w
    const Y = y + b.h
    const Z = z + b.d
    this.quad([x, Y, Z, X, Y, Z, X, Y, z, x, Y, z], [0, 1, 0], color)
    this.quad([x, y, z, X, y, z, X, y, Z, x, y, Z], [0, -1, 0], color)
    this.quad([x, y, Z, X, y, Z, X, Y, Z, x, Y, Z], [0, 0, 1], color)
    this.quad([X, y, z, x, y, z, x, Y, z, X, Y, z], [0, 0, -1], color)
    this.quad([X, y, Z, X, y, z, X, Y, z, X, Y, Z], [1, 0, 0], color)
    this.quad([x, y, z, x, y, Z, x, Y, Z, x, Y, z], [-1, 0, 0], color)
  }
  /** A skin over rows of points, as smooth as their normals. Rows and columns may fall together. */
  private skin(rows: Point[][], color: THREE.Color, lit: boolean, girth: number) {
    const base = this.pos.length / 3
    const across = rows[0]!.length
    for (const row of rows) row.forEach(({ p, n }, i) => {
      const long = Math.hypot(...n) || 1
      this.pos.push(...p)
      this.nor.push(n[0] / long, n[1] / long, n[2] / long)
      this.uv.push(((i / (across - 1)) * girth) / 2, p[1] / 2)
      // Light has no shade of its own, so round lamps get a hint of one or they would look like paper discs.
      const s = lit ? 0.94 + (0.06 * n[1]) / long : 1
      this.col.push(color.r * s, color.g * s, color.b * s)
    })
    const { pos, nor } = this
    const tri = (i: number, j: number, k: number) => {
      const [a, b, c] = [i * 3, j * 3, k * 3]
      const [ax, ay, az] = [pos[a]!, pos[a + 1]!, pos[a + 2]!]
      const [ux, uy, uz] = [pos[b]! - ax, pos[b + 1]! - ay, pos[b + 2]! - az]
      const [vx, vy, vz] = [pos[c]! - ax, pos[c + 1]! - ay, pos[c + 2]! - az]
      const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      if (x * x + y * y + z * z < 1e-14) return
      const out = x * (nor[a]! + nor[b]! + nor[c]!) + y * (nor[a + 1]! + nor[b + 1]! + nor[c + 1]!) + z * (nor[a + 2]! + nor[b + 2]! + nor[c + 2]!)
      if (out > 0) this.idx.push(i, j, k)
      else this.idx.push(i, k, j)
    }
    for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i + 1 < across; i++) {
      const a = base + r * across + i
      tri(a, a + 1, a + across + 1)
      tri(a, a + across + 1, a + across)
    }
  }
  private ball(b: Box, color: THREE.Color) {
    const [a, h, d] = [b.w / 2, b.h / 2, b.d / 2]
    // Small things get fewer faces: nobody sees the difference.
    const size = Math.max(b.w, b.h, b.d)
    const [down, round] = size > 0.5 ? [8, 16] : size > 0.25 ? [6, 10] : size > 0.13 ? [4, 7] : [3, 5]
    const rows = Array.from({ length: down + 1 }, (_, r) => Array.from({ length: round + 1 }, (__, i): Point => {
      const up = (r / down - 0.5) * Math.PI
      const turn = ((i % round) / round) * Math.PI * 2
      const [x, y, z] = [Math.cos(up) * Math.cos(turn), Math.sin(up), Math.cos(up) * Math.sin(turn)]
      return { p: [b.x + a + x * a, b.y + h + y * h, b.z + d + z * d], n: [x / a, y / h, z / d] }
    }))
    this.skin(rows, color, !!b.glow, (a + d) * Math.PI)
  }
  private soft(b: Box, color: THREE.Color) {
    const half = [b.w / 2, b.h / 2, b.d / 2] as const
    const r = Math.min(...half) * 0.8
    // Seen from above, flat plates and belts follow the round body they lie on.
    const bend = Math.max(r, Math.min(0.22, Math.min(half[0], half[2]) * 0.8))
    const steps = Math.max(...half) > 0.25 ? [0, 30, 60, 90] : Math.max(...half) > 0.08 ? [0, 45, 90] : [0, 90]
    const rad = (deg: number) => (deg / 180) * Math.PI
    const ups = [...steps.map((s) => [s - 90, -1] as const), ...steps.map((s) => [s, 1] as const)]
    const turns = [0, 1, 2, 3, 0].flatMap((q, k) => (k < 4 ? steps : [0]).map((s) => [s + q * 90, q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1] as const))
    const [cx, cy, cz] = [b.x + half[0], b.y + half[1], b.z + half[2]]
    const cap = (y: -1 | 1) => turns.map((): Point => ({ p: [cx, cy + y * half[1], cz], n: [0, y, 0] }))
    const rows = ups.map(([up, sy]) => turns.map(([turn, sx, sz]): Point => {
      const [x, y, z] = [Math.cos(rad(up)) * Math.cos(rad(turn)), Math.sin(rad(up)), Math.cos(rad(up)) * Math.sin(rad(turn))]
      return { p: [cx + sx * (half[0] - bend) + x * r + Math.cos(rad(turn)) * (bend - r), cy + sy * (half[1] - r) + y * r, cz + sz * (half[2] - bend) + z * r + Math.sin(rad(turn)) * (bend - r)], n: [x, y, z] }
    }))
    this.skin([cap(-1), ...rows, cap(1)], color, !!b.glow, (b.w + b.d) * 2)
  }
  private tube(b: Box, color: THREE.Color) {
    const [w, h, d] = b.lying ? [b.w, b.d, b.h] : [b.w, b.h, b.d]
    const round = Math.max(w, d) > 0.5 ? 16 : Math.max(w, d) > 0.15 ? 10 : 6
    const [foot, top] = [b.foot ?? 1, b.top ?? 1]
    const slope = ((foot - top) * (w + d)) / 4 / h
    const ring = (y: number, share: number, n: 'side' | -1 | 1) => Array.from({ length: round + 1 }, (_, i): Point => {
      const turn = ((i % round) / round) * Math.PI * 2
      const [x, z] = [Math.cos(turn), Math.sin(turn)]
      const p = [(x * w * share) / 2, y, (z * d * share) / 2] as const
      const m = n === 'side' ? ([x, slope, z] as const) : ([0, n, 0] as const)
      const [ox, oz] = [b.x + b.w / 2, b.z + b.d / 2]
      return b.lying ? { p: [ox + p[0], b.y + b.h / 2 + p[2], b.z + p[1]], n: [m[0], m[2], m[1]] } : { p: [ox + p[0], b.y + p[1], oz + p[2]], n: [m[0], m[1], m[2]] }
    })
    const girth = ((w + d) / 2) * Math.PI
    this.skin([ring(0, 0, -1), ring(0, foot, -1)], color, !!b.glow, girth)
    this.skin([ring(0, foot, 'side'), ring(h, top, 'side')], color, !!b.glow, girth)
    this.skin([ring(h, top, 1), ring(h, 0, 1)], color, !!b.glow, girth)
  }
  /** A flat face with three corners or more, all in one plane. */
  private facet(points: readonly Spot3[], color: THREE.Color, away: Spot3) {
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const n = new THREE.Vector3()
    const long = points.map((p, i) => ({ p, q: points[(i + 1) % points.length]! })).filter(({ p, q }) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-5).map(({ p }) => p)
    if (long.length < 3) return
    a.set(...long[0]!)
    n.crossVectors(b.set(...long[1]!).sub(a), c.set(...long[2]!).sub(a))
    if (n.lengthSq() < 1e-14) return
    n.normalize()
    const flip = n.x * away[0] + n.y * away[1] + n.z * away[2] < 0
    if (flip) n.negate()
    const base = this.pos.length / 3
    for (const p of long) {
      this.pos.push(...p)
      this.nor.push(n.x, n.y, n.z)
      this.uv.push(...flatten(p, [n.x, n.y, n.z]))
      this.col.push(color.r, color.g, color.b)
    }
    for (let i = 1; i + 1 < long.length; i++) this.idx.push(base, base + (flip ? i + 1 : i), base + (flip ? i : i + 1))
  }
  /** A slightly different tone for each board, stone or face. */
  private tone(color: THREE.Color, b: Box, i: number, k: number) {
    return color.clone().multiplyScalar(0.83 + 0.34 * hash(Math.round((b.x + b.w) * 37) + i, Math.round((b.y + b.z) * 41), k))
  }
  private slab(b: Box, color: THREE.Color) {
    const [tx, tz] = b.taper ?? [1, 1]
    const [cx, cz] = [b.x + b.w / 2, b.z + b.d / 2]
    const [y, Y] = [b.y, b.y + b.h]
    const corner = (sx: number, sz: number, up: boolean): Spot3 => [cx + (sx * b.w * (up ? tx : 1)) / 2, up ? Y : y, cz + (sz * b.d * (up ? tz : 1)) / 2]
    const mix = (p: Spot3, q: Spot3, t: number): Spot3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
    const n = b.boards ?? 1
    for (const [k, [p, q]] of ([[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]] as const).entries()) {
      const [lp, lq, hp, hq] = [corner(p[0], p[1], false), corner(q[0], q[1], false), corner(p[0], p[1], true), corner(q[0], q[1], true)]
      const away: Spot3 = [p[0] + q[0], 0.01, p[1] + q[1]]
      for (let i = 0; i < n; i++) this.facet([mix(lp, lq, i / n), mix(lp, lq, (i + 1) / n), mix(hp, hq, (i + 1) / n), mix(hp, hq, i / n)], n > 1 ? this.tone(color, b, i, k) : color, away)
    }
    const [a, c, e, g] = [corner(-1, 1, true), corner(1, 1, true), corner(1, -1, true), corner(-1, -1, true)]
    for (let i = 0; i < n; i++) this.facet([mix(a, c, i / n), mix(a, c, (i + 1) / n), mix(g, e, (i + 1) / n), mix(g, e, i / n)], n > 1 ? this.tone(color, b, i, 0) : color, [0, 1, 0])
    this.facet([corner(-1, 1, false), corner(1, 1, false), corner(1, -1, false), corner(-1, -1, false)], color, [0, -1, 0])
  }
  private turned(b: Box, color: THREE.Color) {
    const long = b.lying ? b.d : b.h
    const [w, d] = b.lying ? [b.w, b.h] : [b.w, b.d]
    const profile = b.profile!
    const size = Math.max(w, d)
    const round = b.sides ?? (size > 0.9 ? 20 : size > 0.4 ? 16 : size > 0.15 ? 10 : 6)
    const place = (x: number, up: number, z: number): [number, number, number] => (b.lying ? [b.x + w / 2 + x, b.y + d / 2 + z, b.z + up] : [b.x + w / 2 + x, b.y + up, b.z + d / 2 + z])
    const spin = (i: number) => ((i % round) / round) * Math.PI * 2 + (b.sides && b.sides > 4 ? Math.PI / b.sides : 0)
    const at = (i: number, [r, t]: readonly [number, number]) => place((Math.cos(spin(i)) * w * r) / 2, t * long, (Math.sin(spin(i)) * d * r) / 2)
    if (b.sides) {
      const middle = profile.map(([, t]) => t).reduce((x, y) => x + y, 0) / profile.length
      for (let k = 0; k + 1 < profile.length; k++) for (let i = 0; i < round; i++) {
        const turn = (spin(i) + spin(i + 1) + (i + 1 === round ? Math.PI * 2 : 0)) / 2
        const [p, q] = [profile[k]!, profile[k + 1]!]
        const out = place(Math.cos(turn), (p[1] + q[1]) / 2 > middle ? 0.05 : -0.05, Math.sin(turn))
        // Where the profile runs flat the face looks up or down instead of outwards.
        const flat = Math.abs(p[1] - q[1]) * long < (Math.abs(p[0] - q[0]) * size) / 40
        const up = (p[0] > q[0] ? 1 : -1) * (q[1] >= p[1] ? 1 : -1)
        const zero = place(0, 0, 0)
        const side: Spot3 = flat ? (b.lying ? [0, 0, up] : [0, up, 0]) : [out[0] - zero[0], out[1] - zero[1], out[2] - zero[2]]
        this.facet([at(i, p), at(i + 1, p), at(i + 1, q), at(i, q)], round > 4 ? this.tone(color, b, i, k) : color, side)
      }
      for (const [end, up] of [[profile[0]!, -1], [profile.at(-1)!, 1]] as const) if (end[0] > 0) this.facet(Array.from({ length: round }, (_, i) => at(i, end)), color, b.lying ? [0, 0, up] : [0, up, 0])
      return
    }
    const girth = ((w + d) / 2) * Math.PI
    // Each stretch leans by its slope; neighbours share a normal unless the edge between them is sharp.
    const slopes = profile.slice(1).map((q, k) => {
      const p = profile[k]!
      const [dr, dt] = [((q[0] - p[0]) * (w + d)) / 4, (q[1] - p[1]) * long]
      const l = Math.hypot(dr, dt) || 1
      return [dt / l, -dr / l] as const
    })
    const blend = (k: number, o: number) => {
      const [a, c] = [slopes[k]!, slopes[o]]
      return c && a[0] * c[0] + a[1] * c[1] > 0.55 ? ([a[0] + c[0], a[1] + c[1]] as const) : a
    }
    const ring = (point: readonly [number, number], [out, up]: readonly [number, number]) => Array.from({ length: round + 1 }, (_, i): Point => {
      const [x, z] = [Math.cos(spin(i)) / w, Math.sin(spin(i)) / d]
      const l = Math.hypot(x, z)
      const [nx, nz] = [(x / l) * out, (z / l) * out]
      return { p: at(i, point), n: b.lying ? [nx, nz, up] : [nx, up, nz] }
    })
    slopes.forEach((_, k) => this.skin([ring(profile[k]!, blend(k, k - 1)), ring(profile[k + 1]!, blend(k, k + 1))], color, !!b.glow, girth))
    for (const [end, up] of [[profile[0]!, -1], [profile.at(-1)!, 1]] as const) if (end[0] > 0) this.skin([ring(end, [0, up]), ring([0, end[1]], [0, up])], color, !!b.glow, girth)
  }
  private path(b: Box, color: THREE.Color) {
    const given = b.points!.map((p) => new THREE.Vector4(b.x + p[0]!, b.y + p[1]!, b.z + p[2]!, p[3]!))
    const line: THREE.Vector4[] = []
    const steps = given.length > 2 ? 3 : 1
    for (let i = 0; i + 1 < given.length; i++) for (let s = 0; s < steps; s++) {
      const t = s / steps
      const [p, q] = [given[i]!, given[i + 1]!]
      const long = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)
      // Bends as long as their own stretch: longer ones would loop back where a short piece follows.
      const lean = (k: number) => {
        const [a, c] = [given[Math.max(0, k - 1)]!, given[Math.min(given.length - 1, k + 1)]!]
        return new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z).setLength(long)
      }
      const [from, to] = [lean(i), lean(i + 1)]
      const f = (axis: 'x' | 'y' | 'z') => (2 * t ** 3 - 3 * t * t + 1) * p[axis] + (t ** 3 - 2 * t * t + t) * from[axis] + (3 * t * t - 2 * t ** 3) * q[axis] + (t ** 3 - t * t) * to[axis]
      line.push(new THREE.Vector4(f('x'), f('y'), f('z'), p.w + (q.w - p.w) * t))
    }
    line.push(given.at(-1)!)
    const round = Math.max(...given.map((p) => p.w)) > 0.07 ? 8 : 5
    const at = (i: number) => new THREE.Vector3(line[i]!.x, line[i]!.y, line[i]!.z)
    let side = new THREE.Vector3()
    const rings = line.map((p, i) => {
      const along = at(Math.min(line.length - 1, i + 1)).sub(at(Math.max(0, i - 1))).normalize()
      if (!i) side.set(Math.abs(along.y) > 0.9 ? 1 : 0, Math.abs(along.y) > 0.9 ? 0 : 1, 0)
      // Carried along from ring to ring, so that the skin does not twist.
      side = side.addScaledVector(along, -side.dot(along)).normalize()
      const other = new THREE.Vector3().crossVectors(along, side)
      const ring = (share: number, end = 0) => Array.from({ length: round + 1 }, (_, k): Point => {
        const turn = ((k % round) / round) * Math.PI * 2
        const n = new THREE.Vector3().addScaledVector(side, Math.cos(turn)).addScaledVector(other, Math.sin(turn))
        const v = at(i).addScaledVector(n, p.w * share)
        return { p: [v.x, v.y, v.z], n: end ? [along.x * end, along.y * end, along.z * end] : [n.x, n.y, n.z] }
      })
      return { skin: ring(1), cap: (end: number) => [ring(1, end), ring(0, end)] }
    })
    const girth = given[0]!.w * 6
    this.skin(rings.map((o) => o.skin), color, !!b.glow, girth)
    this.skin(rings[0]!.cap(-1), color, !!b.glow, girth)
    this.skin(rings.at(-1)!.cap(1), color, !!b.glow, girth)
  }
  private sheet(b: Box, color: THREE.Color) {
    const at = (r: number, i: number) => {
      const row = b.rows![Math.max(0, Math.min(b.rows!.length - 1, r))]!
      return new THREE.Vector3(...row[Math.max(0, Math.min(row.length - 1, i))]!).add(new THREE.Vector3(b.x, b.y, b.z))
    }
    for (const side of [1, -1]) {
      this.skin(b.rows!.map((row, r) => row.map((_, i): Point => {
        const n = at(r + 1, i).sub(at(r - 1, i)).cross(at(r, i + 1).sub(at(r, i - 1)))
        // At a tip the row has no width, so the row next to it tells the direction.
        const next = r ? r - 1 : 1
        if (n.lengthSq() < 1e-12) n.copy(at(r + 1, i).sub(at(r - 1, i)).cross(at(next, i + 1).sub(at(next, i - 1))))
        n.normalize().multiplyScalar(side)
        const p = at(r, i).addScaledVector(n, 0.008)
        return { p: [p.x, p.y, p.z], n: [n.x, n.y, n.z] }
      })), color, !!b.glow, b.w + b.d)
    }
  }
  add(b: Box) {
    const color = new THREE.Color(b.c)
    const from = this.pos.length
    if (b.shape === 'ball') this.ball(b, color)
    else if (b.shape === 'soft') this.soft(b, color)
    else if (b.shape === 'tube') this.tube(b, color)
    else if (b.shape === 'turned') this.turned(b, color)
    else if (b.shape === 'slab') this.slab(b, color)
    else if (b.shape === 'path') this.path(b, color)
    else if (b.shape === 'sheet') this.sheet(b, color)
    else this.box(b, color)
    this.pieces.push({ b, from, to: this.pos.length })
    if (!b.tilt) return
    const turn = new THREE.Euler(...b.tilt, 'ZYX')
    const middle = new THREE.Vector3(b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2)
    const v = new THREE.Vector3()
    for (let i = from; i < this.pos.length; i += 3) {
      v.fromArray(this.pos, i).sub(middle).applyEuler(turn).add(middle).toArray(this.pos, i)
      v.fromArray(this.nor, i).applyEuler(turn).toArray(this.nor, i)
    }
  }
  /**
   * Paints light into the colours once, so that it costs nothing later: every piece fades from a warm upper to a cool lower edge,
   * is darker where another one touches it, and takes on the colour of lamps beside it.
   */
  paint(all: readonly Box[]) {
    const { pos, nor, col } = this
    const solids = all.filter(shades)
    const lamps = all.filter((b) => b.glow).map((b) => {
      // The middle one of the three measures: a long thin blade lights no more than its breadth.
      const size = b.w + b.h + b.d - Math.min(b.w, b.h, b.d) - Math.max(b.w, b.h, b.d)
      return { x: b.x + b.w / 2, y: b.y + b.h / 2, z: b.z + b.d / 2, reach: size * 1.9 + 0.12, c: new THREE.Color(b.c) }
    })
    for (const { b, from, to } of this.pieces) {
      let [low, high] = [Infinity, -Infinity]
      for (let i = from + 1; i < to; i += 3) {
        low = Math.min(low, pos[i]!)
        high = Math.max(high, pos[i]!)
      }
      const tall = Math.max(high - low, 0.04)
      // What cannot reach the piece at all is left out before its corners are looked at.
      const [mx, my, mz, far] = [b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2, Math.hypot(b.w, b.h, b.d) / 2]
      const beside = Math.max(b.w, b.h, b.d) < 0.14 ? [] : solids.filter((o) => o !== b && distance({ ...o, shape: undefined }, mx, my, mz) < far + NEAR * 2)
      const lit = lamps.filter((l) => Math.hypot(l.x - mx, l.y - my, l.z - mz) < far + l.reach)
      for (let i = from; i < to; i += 3) {
        const [x, y, z, nx, ny, nz] = [pos[i]!, pos[i + 1]!, pos[i + 2]!, nor[i]!, nor[i + 1]!, nor[i + 2]!]
        const t = (y - low) / tall
        let tone = 0.7 + 0.38 * t + 0.06 * Math.max(0, ny)
        for (const o of beside) {
          const gap = distance(o, x + nx * NEAR, y + ny * NEAR, z + nz * NEAR)
          if (gap < NEAR) tone *= 1 - 0.36 * Math.min(1, (NEAR - gap) / (NEAR * 1.6))
        }
        tone = Math.max(0.34, tone)
        const own = [col[i]!, col[i + 1]!, col[i + 2]!] as const
        // Shade leans to blue, light to yellow.
        col[i] = own[0] * tone ** 1.12
        col[i + 1] = own[1] * tone
        col[i + 2] = own[2] * tone ** 0.8
        for (const l of lit) {
          const [dx, dy, dz] = [l.x - x, l.y - y, l.z - z]
          const long = Math.hypot(dx, dy, dz) || 1
          if (long > l.reach) continue
          const power = (1 - long / l.reach) ** 2 * (0.3 + 0.7 * Math.max(0, (dx * nx + dy * ny + dz * nz) / long))
          col[i]! += l.c.r * power * (0.06 + own[0] * 1.6)
          col[i + 1]! += l.c.g * power * (0.06 + own[1] * 1.6)
          col[i + 2]! += l.c.b * power * (0.06 + own[2] * 1.6)
        }
      }
    }
  }
  /** Darker towards the ground, as if things stood in their own shade. */
  settle() {
    for (let i = 0; i < this.pos.length; i += 3) {
      const t = Math.max(0, Math.min(1, this.pos[i + 1]! / 0.8))
      const s = 0.7 + 0.3 * t * (2 - t)
      for (let k = 0; k < 3; k++) this.col[i + k]! *= s
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}

export interface Merged { solid: THREE.BufferGeometry | null; glow: THREE.BufferGeometry | null }
/** `standing` models get a little shade at their foot. */
export function merge(boxes: readonly Box[], standing = false): Merged {
  const a = new Quads()
  const b = new Quads()
  for (const item of boxes) (item.glow ? b : a).add(item)
  a.paint(boxes)
  if (standing) a.settle()
  return { solid: a.empty ? null : a.build(), glow: b.empty ? null : b.build() }
}

const models = new Map<string, Merged>()
/** Builds a model once and shares it between everything that looks the same. */
export function shared(key: string, boxes: () => Box[]): Merged {
  let m = models.get(key)
  if (!m) {
    models.set(key, (m = merge(boxes(), true)))
    for (const g of [m.solid, m.glow]) if (g) g.userData.shared = true
  }
  return m
}
/** Frees the shared models together with the graphics context they were drawn in. */
export function forgetShared() {
  for (const m of models.values()) for (const g of [m.solid, m.glow]) g?.dispose()
  models.clear()
}

export function meshOf(m: Merged): THREE.Group {
  const group = new THREE.Group()
  if (m.solid) {
    const mesh = new THREE.Mesh(m.solid, blockMaterial())
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  if (m.glow) group.add(new THREE.Mesh(m.glow, glowMaterial()))
  return group
}

export interface Ground {
  w: number
  h: number
  /** Whole blocks; NaN leaves the tile out. Coordinates may lie outside 0..w for the surroundings. */
  height: (x: number, z: number) => number
  color: (x: number, z: number, top: boolean, level: number) => number
  pad: number
}

/** Height of the top of a wall at a corner between tiles: walls beside each other share it, so their tops slope instead of stepping. */
export function crest(height: (x: number, z: number) => number, x: number, z: number): number {
  let [sum, n] = [0, 0]
  for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
    const y = height(x + i, z + j)
    if (y > 0) {
      sum += y
      n++
    }
  }
  return n ? sum / n : 0
}
/** Floors, pits and walls as one mesh of visible faces, with darker corners next to walls. */
export function terrain(g: Ground): THREE.Mesh {
  const q = new Quads()
  const c = new THREE.Color()
  const width = g.w + g.pad * 2 + 2
  const cache = new Float32Array(width * (g.h + g.pad * 2 + 2))
  const at = (x: number, z: number) => cache[(z + g.pad + 1) * width + x + g.pad + 1]!
  for (let z = -g.pad - 1; z <= g.h + g.pad; z++) for (let x = -g.pad - 1; x <= g.w + g.pad; x++) {
    const edge = x < -g.pad || z < -g.pad || x >= g.w + g.pad || z >= g.h + g.pad
    cache[(z + g.pad + 1) * width + x + g.pad + 1] = edge ? NaN : g.height(x, z)
  }
  /** Tiles of one floor share the colour of their corners, so moss and soot fade out instead of ending in squares. */
  const tint = (x: number, z: number, y: number) => {
    const sum = new THREE.Color(0)
    let n = 0
    for (const [i, j] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) if (y > 0 ? at(x + i, z + j) > 0 : at(x + i, z + j) === y) {
      sum.add(new THREE.Color(g.color(x + i, z + j, true, y)))
      n++
    }
    return sum.multiplyScalar(1 / n)
  }
  for (let z = -g.pad; z < g.h + g.pad; z++) for (let x = -g.pad; x < g.w + g.pad; x++) {
    const y = at(x, z)
    if (Number.isNaN(y)) continue
    const up = (i: number, j: number) => (at(x + i, z + j) > y ? 1 : 0)
    const corner = (i: number, j: number) => 1 - 0.17 * (up(i, 0) + up(0, j) + (up(i, 0) && up(0, j) ? 1 : up(i, j)))
    c.setHex(g.color(x, z, true, y))
    const wall = y > 0
    const top = (i: number, j: number) => (wall ? crest(at, x + i, z + j) : y)
    const [a, b, d, e] = [top(0, 1), top(1, 1), top(1, 0), top(0, 0)]
    if (wall) {
      const n = new THREE.Vector3((a + e - b - d) / 2, 1, (d + e - a - b) / 2).normalize()
      q.quad([x, a, z + 1, x + 1, b, z + 1, x + 1, d, z, x, e, z], [n.x, n.y, n.z], c, [1, 1, 1, 1], [tint(x, z + 1, y), tint(x + 1, z + 1, y), tint(x + 1, z, y), tint(x, z, y)])
    } else q.quad([x, y, z + 1, x + 1, y, z + 1, x + 1, y, z, x, y, z], [0, 1, 0], c, [corner(-1, 1), corner(1, 1), corner(1, -1), corner(-1, -1)], [tint(x, z + 1, y), tint(x + 1, z + 1, y), tint(x + 1, z, y), tint(x, z, y)])
    // Each side by its left and right end, seen from outside.
    for (const [i, j, l, r, high, right] of [[1, 0, [1, 1], [1, 0], b, d], [-1, 0, [0, 0], [0, 1], e, a], [0, 1, [0, 1], [1, 1], a, b], [0, -1, [1, 0], [0, 0], d, e]] as const) {
      const other = at(x + i, z + j)
      if (wall && other > 0) continue
      // Only the two sides the camera can see are ever drawn deep down.
      const floor = Number.isNaN(other) ? (i > 0 || j > 0 ? y - 3 : y) : other
      const side = (low: number, start: number, end: number, shade: number[]) => q.quad([x + l[0], low, z + l[1], x + r[0], low, z + r[1], x + r[0], end, z + r[1], x + l[0], start, z + l[1]], [i, 0, j], c, shade)
      if (wall && !(Number.isNaN(other) && floor === y)) {
        c.setHex(g.color(x, z, false, y))
        side(0, high, right, [0.72, 0.72, 1, 1])
      }
      for (let t = wall ? 0 : y; t > floor; t -= 1) {
        const low = Math.max(floor, t - 1)
        c.setHex(g.color(x, z, false, t))
        const s = low <= floor ? 0.72 : 1
        side(low, t, t, [s, s, 1, 1])
      }
    }
  }
  const mesh = new THREE.Mesh(q.build(), blockMaterial())
  mesh.receiveShadow = mesh.castShadow = true
  return mesh
}

/** Height of rolling ground at any point: tiles set the height of their middle, slopes join them. */
export function rolling(height: (x: number, z: number) => number) {
  const corner = (x: number, z: number) => (height(x, z) + height(x - 1, z) + height(x, z - 1) + height(x - 1, z - 1)) / 4
  return (x: number, z: number) => {
    const [i, j] = [Math.floor(x), Math.floor(z)]
    const [a, b] = [x - i, z - j]
    return (corner(i, j) * (1 - a) + corner(i + 1, j) * a) * (1 - b) + (corner(i, j + 1) * (1 - a) + corner(i + 1, j + 1) * a) * b
  }
}
/** Open country as one smooth skin over a height map. `steep` colours the slopes. */
export function hills(g: Ground, steep: number): THREE.Mesh {
  const at = rolling(g.height)
  const [w, h] = [g.w + g.pad * 2 + 1, g.h + g.pad * 2 + 1]
  const [pos, nor, uv, col, idx]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []]
  const [c, sum, rock, n] = [new THREE.Color(), new THREE.Color(), new THREE.Color(steep), new THREE.Vector3()]
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
    const [x, z] = [i - g.pad, k - g.pad]
    const y = at(x, z)
    pos.push(x, y, z)
    n.set(at(x - 1, z) - at(x + 1, z), 2, at(x, z - 1) - at(x, z + 1)).normalize()
    nor.push(n.x, n.y, n.z)
    uv.push(x / 2, z / 2)
    sum.setRGB(0, 0, 0)
    for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) sum.add(c.setHex(g.color(x + a, z + b, true, g.height(x + a, z + b))))
    sum.multiplyScalar(0.25).lerp(rock, Math.min(0.85, Math.max(0, (0.94 - n.y) * 4)))
    col.push(sum.r, sum.g, sum.b)
    if (i + 1 < w && k + 1 < h) {
      const v = k * w + i
      idx.push(v, v + w, v + 1, v + 1, v + w, v + w + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
  geometry.setIndex(idx)
  geometry.computeBoundingSphere()
  const mesh = new THREE.Mesh(geometry, blockMaterial())
  mesh.receiveShadow = true
  return mesh
}

/** Stable noise for colours and decoration, independent of the rules' random numbers. */
export function hash(x: number, y: number, salt = 0): number {
  let h = Math.imul(x + 374761, 668265263) ^ Math.imul(y + 982451, 1274126177) ^ Math.imul(salt + 1, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** '#a08a6c' as the menus write a colour, as the number the models use. */
export const hexOf = (color: string) => parseInt(color.slice(1), 16)
export function mixHex(a: number, b: number, t: number): number {
  const f = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s
  return f(16) | f(8) | f(0)
}
