import { merge, type Box } from './voxels'

const COS = Math.cos(Math.PI / 6)
/** Light from above and the left, as in the game. */
const LIGHT = [0.16, 0.84, 0.52] as const
const bright = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)

/** Draws a model without a graphics card, from the corner the camera of the game looks from. Gives `size` x `size` pixels. */
export function paint(boxes: Box[], size: number): Uint8ClampedArray<ArrayBuffer> {
  const n = size * 2
  const model = merge(boxes)
  const layers = [model.solid, model.glow].flatMap((g, lit) => (g ? [{ lit: lit === 1, pos: g.getAttribute('position').array, nor: g.getAttribute('normal').array, col: g.getAttribute('color').array, idx: g.getIndex()!.array }] : []))
  let [low, near, high, far] = [Infinity, Infinity, -Infinity, -Infinity]
  const flat = layers.map(({ pos }) => {
    const out = new Float32Array(pos.length)
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = [pos[i]!, pos[i + 1]!, pos[i + 2]!]
      const [u, v] = [(x - z) * COS, (x + z) * 0.5 - y]
      out[i] = u
      out[i + 1] = v
      out[i + 2] = x + y + z
      low = Math.min(low, u)
      high = Math.max(high, u)
      near = Math.min(near, v)
      far = Math.max(far, v)
    }
    return out
  })
  const wide = Math.max(high - low, far - near) * 1.05
  const [left, up, k] = [(low + high - wide) / 2, (near + far - wide) / 2, n / wide]
  const depth = new Float32Array(n * n).fill(-Infinity)
  const color = new Float32Array(n * n * 3)
  layers.forEach(({ lit, nor, col, idx }, l) => {
    const p = flat[l]!
    // Light is worked out at the corners and only blended in between.
    const shaded = new Float32Array(col.length)
    for (let i = 0; i < col.length; i += 3) {
      const shine = LIGHT[0] * nor[i]! + LIGHT[1] * nor[i + 1]! + LIGHT[2] * nor[i + 2]!
      const shade = lit ? 1.02 + 0.16 * shine : 0.52 + 0.68 * Math.max(-0.2, shine)
      for (let at = i; at < i + 3; at++) shaded[at] = bright(col[at]!) * shade + (lit ? 0.05 : 0)
    }
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t]! * 3
      const b = idx[t + 1]! * 3
      const c = idx[t + 2]! * 3
      const ax = (p[a]! - left) * k
      const ay = (p[a + 1]! - up) * k
      const bx = (p[b]! - left) * k
      const by = (p[b + 1]! - up) * k
      const cx = (p[c]! - left) * k
      const cy = (p[c + 1]! - up) * k
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      // Faces that look away from the viewer.
      if (area >= 0) continue
      const y1 = Math.min(n - 1, Math.max(ay, by, cy) - 0.5)
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5))
      const x1 = Math.min(n - 1, Math.max(ax, bx, cx) - 0.5)
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area
        const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area
        const w = 1 - u - v
        if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue
        const deep = u * p[a + 2]! + v * p[b + 2]! + w * p[c + 2]!
        const at = y * n + x
        if (deep <= depth[at]!) continue
        depth[at] = deep
        color[at * 3] = u * shaded[a]! + v * shaded[b]! + w * shaded[c]!
        color[at * 3 + 1] = u * shaded[a + 1]! + v * shaded[b + 1]! + w * shaded[c + 1]!
        color[at * 3 + 2] = u * shaded[a + 2]! + v * shaded[b + 2]! + w * shaded[c + 2]!
      }
    }
  })
  model.solid?.dispose()
  model.glow?.dispose()
  const out = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let [r, g, b, hits] = [0, 0, 0, 0]
    for (const at of [y * 2 * n + x * 2, y * 2 * n + x * 2 + 1, (y * 2 + 1) * n + x * 2, (y * 2 + 1) * n + x * 2 + 1]) {
      if (depth[at] === -Infinity) continue
      hits++
      r += color[at * 3]!
      g += color[at * 3 + 1]!
      b += color[at * 3 + 2]!
    }
    if (hits) out.set([(r / hits) * 255, (g / hits) * 255, (b / hits) * 255, (hits / 4) * 255], (y * size + x) * 4)
  }
  return out
}
