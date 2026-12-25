/** A* over a tile grid. Buffers are kept between calls because battles search often. */
export interface Rect { x: number; y: number; w: number; h: number }

export const rectDistance = (px: number, py: number, r: Rect) =>
  Math.hypot(Math.max(r.x - px, 0, px - r.x - r.w), Math.max(r.y - py, 0, py - r.y - r.h))

let size = 0
let cost = new Float32Array(0)
let from = new Int32Array(0)
let mark = new Uint32Array(0)
let closed = new Uint32Array(0)
let run = 0

const heapNode: number[] = []
const heapKey: number[] = []
function push(node: number, key: number) {
  let i = heapNode.length
  heapNode.push(node)
  heapKey.push(key)
  while (i > 0) {
    const p = (i - 1) >> 1
    if (heapKey[p]! <= key) break
    heapNode[i] = heapNode[p]!
    heapKey[i] = heapKey[p]!
    i = p
  }
  heapNode[i] = node
  heapKey[i] = key
}
function pop(): number {
  const top = heapNode[0]!
  const node = heapNode.pop()!
  const key = heapKey.pop()!
  const n = heapNode.length
  if (n) {
    let i = 0
    for (;;) {
      let c = i * 2 + 1
      if (c >= n) break
      if (c + 1 < n && heapKey[c + 1]! < heapKey[c]!) c++
      if (heapKey[c]! >= key) break
      heapNode[i] = heapNode[c]!
      heapKey[i] = heapKey[c]!
      i = c
    }
    heapNode[i] = node
    heapKey[i] = key
  }
  return top
}

/**
 * Finds the cheapest way from a tile to any tile whose centre is within
 * `reach` of `goal`. `enter(tile)` is the extra cost of a tile, or -1 when it
 * is closed. Returns tile indexes without the start, or null.
 */
export function findPath(
  w: number, h: number, sx: number, sy: number, goal: Rect, reach: number, enter: (tile: number) => number,
): number[] | null {
  if (w * h > size) {
    size = w * h
    cost = new Float32Array(size)
    from = new Int32Array(size)
    mark = new Uint32Array(size)
    closed = new Uint32Array(size)
  }
  run++
  heapNode.length = 0
  heapKey.length = 0
  const start = sy * w + sx
  cost[start] = 0
  from[start] = -1
  mark[start] = run
  push(start, 0)
  while (heapNode.length) {
    const tile = pop()
    if (closed[tile] === run) continue
    closed[tile] = run
    const tx = tile % w
    const ty = (tile / w) | 0
    if (rectDistance(tx + 0.5, ty + 0.5, goal) <= reach && (tile === start || enter(tile) === 0)) {
      const out: number[] = []
      for (let t = tile; t !== start; t = from[t]!) out.push(t)
      return out.reverse()
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const nx = tx + dx
        const ny = ty + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const next = ny * w + nx
        if (closed[next] === run) continue
        const extra = enter(next)
        if (extra < 0) continue
        // No squeezing diagonally past a corner.
        if (dx && dy && (enter(ty * w + nx) !== 0 || enter(ny * w + tx) !== 0)) continue
        const c = cost[tile]! + (dx && dy ? Math.SQRT2 : 1) + extra
        if (mark[next] === run && cost[next]! <= c) continue
        mark[next] = run
        cost[next] = c
        from[next] = tile
        push(next, c + Math.max(0, rectDistance(nx + 0.5, ny + 0.5, goal) - reach))
      }
    }
  }
  return null
}
