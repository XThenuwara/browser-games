import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { BUILDING_KINDS, BUILDINGS } from '../rules/buildings'
import { idleInput, SOLID } from '../rules/battle'
import { canPlaceAt } from '../rules/economy'
import { createDungeon } from '../rules/dungeon'
import { campaignBase } from '../rules/raid'
import { newGame } from '../rules/state'
import type { UnitKind } from '../rules/types'
import { BOSSES, DUNGEONS, MOBS, TROOPS } from '../rules/units'
import { Input } from '../input'
import { stubStage } from './stubStage'
import { figureFor } from '../view/figures'
import { CAMP_LOOKS, dungeonScenery, fieldScenery } from '../view/scenery'
import { BaseView, heroSpot } from '../view/baseView'
import { buildStructure } from '../view/battleView'
import { paint } from '../view/paint'
import { brightness, release, Stage } from '../view/stage'
import { structureBoxes } from '../view/structures'
import { ball, crest, forgetShared, hexOf, merge, mid, path, rolling, sheet, slab, soft, tilted, tube, turned, type Box } from '../view/voxels'

/** Counts triangles whose winding disagrees with their normal; those would be invisible. */
function insideOut(g: THREE.BufferGeometry | null): number {
  if (!g) return 0
  const pos = g.getAttribute('position')
  const nor = g.getAttribute('normal')
  const index = g.getIndex()!
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]
  let bad = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i))
    b.fromBufferAttribute(pos, index.getX(i + 1)).sub(a)
    c.fromBufferAttribute(pos, index.getX(i + 2)).sub(a)
    n.fromBufferAttribute(nor, index.getX(i))
    if (b.cross(c).dot(n) <= 0) bad++
  }
  return bad
}
const meshes = (root: THREE.Object3D) => {
  const out: THREE.Mesh[] = []
  root.traverse((o) => o instanceof THREE.Mesh && out.push(o))
  return out
}

describe('models', () => {
  it('every figure and building faces outwards', () => {
    const kinds = ['hero', ...Object.keys(TROOPS), ...Object.keys(MOBS), ...Object.keys(BOSSES)] as UnitKind[]
    for (const kind of kinds) for (const part of figureFor(kind).parts) {
      const m = merge(part.boxes)
      expect(insideOut(m.solid) + insideOut(m.glow), `${kind} ${part.name}`).toBe(0)
    }
    for (const kind of Object.keys(MOBS) as UnitKind[]) for (const d of DUNGEONS) for (const part of figureFor(kind, d.id).parts) {
      const m = merge(part.boxes)
      expect(insideOut(m.solid) + insideOut(m.glow), `${kind} in ${d.id}, ${part.name}`).toBe(0)
    }
    for (const kind of BUILDING_KINDS) for (let level = 1; level <= BUILDINGS[kind].maxLevel; level++) {
      const { base } = structureBoxes(kind, level)
      const m = merge(base)
      expect(insideOut(m.solid) + insideOut(m.glow), `${kind} ${level}`).toBe(0)
      // Nothing may stick out of the footprint.
      const size = BUILDINGS[kind].size
      const bounds = new THREE.Box3()
      for (const g of [m.solid, m.glow]) if (g) bounds.union(new THREE.Box3().setFromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute))
      expect(Math.min(bounds.min.x, bounds.min.z, size - bounds.max.x, size - bounds.max.z), `${kind} ${level} size`).toBeGreaterThan(-0.02)
      expect(bounds.min.y, `${kind} ${level} ground`).toBeGreaterThan(-0.1)
    }
  }, 20_000)
})

describe('smooth ground', () => {
  it('slopes between tiles and keeps flat places flat', () => {
    const at = rolling((x) => (x >= 2 ? 2 : 0))
    expect([at(0.5, 0.5), at(1, 1), at(2, 1), at(3, 1)]).toEqual([0, 0, 1, 2])
    for (let look = 0; look < 5; look++) {
      const g = (fieldScenery(38, 6, look).root.children[0] as THREE.Mesh).geometry.getAttribute('position')
      for (let i = 0; i < g.count; i++) if (g.getX(i) >= 0 && g.getX(i) <= 38 && g.getZ(i) >= 0 && g.getZ(i) <= 38) expect(g.getY(i)).toBe(0)
    }
  })
  it('walls beside each other share the height of their corners; floor does not count', () => {
    const height = (x: number, z: number) => [[3, 1], [0, 0]][z]?.[x] ?? NaN
    expect([crest(height, 1, 1), crest(height, 0, 0), crest(height, 0, 2)]).toEqual([2, 3, 0])
  })
})

describe('dungeon columns', () => {
  it('stand on every single wall tile, no higher than the hero', () => {
    const [w, h] = [12, 12]
    const solid = new Uint8Array(w * h).fill(SOLID)
    for (let z = 2; z < 10; z++) for (let x = 2; x < 10; x++) solid[z * w + x] = 0
    const standing = (tiles: [number, number][]) => {
      const map = solid.slice()
      for (const [x, z] of tiles) map[z * w + x] = SOLID
      const at = new THREE.Matrix4()
      return meshes(dungeonScenery('mosscrypt', w, h, map).root).filter((m): m is THREE.InstancedMesh => m instanceof THREE.InstancedMesh).filter((m) => {
        m.geometry.computeBoundingBox()
        const { min, max } = m.geometry.boundingBox!
        m.getMatrixAt(0, at)
        const spot = new THREE.Vector3().setFromMatrixPosition(at)
        return spot.x === 5.5 && spot.z === 5.5 && max.x - min.x > 0.9 && max.x - min.x < 1.05 && max.y > 1 && max.y < 1.4
      }).length
    }
    expect(standing([[5, 5]])).toBe(1)
    expect(standing([[5, 5], [6, 5]])).toBe(0)
  })
})

describe('resolution', () => {
  it('drops in steps while a fight is slow, comes back in the hold and climbs again fight by fight', () => {
    let ratio = 0
    vi.stubGlobal('devicePixelRatio', 2)
    const stage = Object.assign(Object.create(Stage.prototype) as object, {
      slow: 0, counted: 0, took: 0, tookFull: 0, helpless: false, share: 1, fightShare: 1, lift: 0, host: { clientWidth: 100, clientHeight: 100 }, camera: new THREE.PerspectiveCamera(), composer: { setPixelRatio: () => {}, setSize: () => {} },
      renderer: { getPixelRatio: () => ratio, setPixelRatio: (r: number) => (ratio = r), setSize: () => {} },
    }) as unknown as Stage
    const run = (frames: number, late: number) => { for (let i = 0; i < frames; i++) stage.keepPace(late) }
    ;(stage as unknown as { resize(): void }).resize()
    expect(ratio).toBe(1.5)
    run(400, 0.017)
    run(400, 3)
    expect(ratio).toBe(1.5)
    // Each step helps a little.
    for (const late of [0.05, 0.045, 0.04, 0.036, 0.033, 0.03, 0.028]) run(90, late)
    expect(ratio).toBe(0.75)
    stage.freshPlace(false)
    expect(ratio).toBe(1.5)
    stage.freshPlace(true)
    const second = ratio
    expect(second).toBeLessThan(1.5)
    for (let i = 0; i < 4; i++) stage.freshPlace(true)
    expect(ratio).toBe(1.5)
    // A screen that only shows 30 frames stays sharp: the steps down change nothing and are taken back.
    run(2000, 0.0333)
    expect(ratio).toBe(1.5)
    vi.unstubAllGlobals()
  })
})

describe('cost', () => {
  const triangles = (boxes: Box[]) => { const m = merge(boxes); return ((m.solid?.getIndex()!.count ?? 0) + (m.glow?.getIndex()!.count ?? 0)) / 3 }
  it('models stay light enough for a crowd', () => {
    for (const kind of [...Object.keys(TROOPS), ...Object.keys(MOBS)] as UnitKind[]) expect(figureFor(kind).parts.reduce((n, p) => n + triangles(p.boxes), 0), kind).toBeLessThan(6900)
    for (const kind of Object.keys(MOBS) as UnitKind[]) for (const d of DUNGEONS) expect(figureFor(kind, d.id).parts.reduce((n, p) => n + triangles(p.boxes), 0), `${kind} in ${d.id}`).toBeLessThan(6900)
    for (const kind of BUILDING_KINDS) expect(triangles(structureBoxes(kind, BUILDINGS[kind].maxLevel).base), kind).toBeLessThan(kind === 'hall' ? 11000 : 7000)
    for (let level = 1; level <= 5; level++) expect(triangles(structureBoxes('wall', level).base)).toBeLessThan(450)
  })
  it('foes dress for the wild they live in', () => {
    const colours = (id: 'mosscrypt' | 'rimevault') => JSON.stringify(figureFor('husk', id).parts)
    expect(colours('mosscrypt')).not.toBe(colours('rimevault'))
  })
  it('equal buildings share one model, and taking one down leaves the others whole', () => {
    const [a, b] = [buildStructure('arrow', 2).group, buildStructure('arrow', 2).group]
    const first = (g: THREE.Group) => (g.children[0] as THREE.Mesh).geometry
    expect(first(a)).toBe(first(b))
    let freed = 0
    first(a).addEventListener('dispose', () => freed++)
    release(a)
    expect(freed).toBe(0)
    forgetShared()
    expect(freed).toBe(1)
  })
})

it('a menu colour becomes the number the models use', () => {
  expect(hexOf('#a08a6c')).toBe(0xa08a6c)
  expect(hexOf('#00000f')).toBe(15)
})

describe('painted light', () => {
  const floor = mid(0, 0, 0, 2, 0.1, 2, 0x808080)
  /** Mean colour of the corners that `at` picks. */
  const tone = (boxes: Box[], at: (x: number, y: number, z: number) => boolean) => {
    const g = merge(boxes).solid!
    const [pos, col] = [g.getAttribute('position'), g.getAttribute('color')]
    const sum = [0, 0, 0]
    let n = 0
    for (let i = 0; i < pos.count; i++) if (at(pos.getX(i), pos.getY(i), pos.getZ(i))) {
      n++
      for (const [k, v] of [col.getX(i), col.getY(i), col.getZ(i)].entries()) sum[k]! += v
    }
    expect(n).toBeGreaterThan(0)
    return sum.map((v) => v / n) as [number, number, number]
  }
  it('fades from a light upper to a dark lower edge', () => {
    const post = [mid(0, 0, 0, 1, 2, 1, 0x808080)]
    expect(tone(post, (_, y) => y > 1.9)[1]).toBeGreaterThan(tone(post, (_, y) => y < 0.1)[1] * 1.3)
  })
  it('is darker where pieces touch, and only there', () => {
    const corner = (x: number, y: number) => x < -0.9 && y > 0.09
    const alone = tone([floor], corner)[1]
    expect(tone([floor, mid(-1, 0.1, 0, 0.4, 1, 2, 0x808080)], corner)[1]).toBeLessThan(alone * 0.9)
    expect(tone([floor, mid(1, 0.1, 0, 0.4, 1, 2, 0x808080)], corner)[1]).toBeCloseTo(alone)
  })
  it('takes on the colour of a lamp beside it, not of one far away', () => {
    const top = (_: number, y: number) => y > 0.09
    const plain = tone([floor], top)
    const lit = tone([floor, mid(0, 0.3, 0, 0.8, 0.8, 0.8, 0xff2000, true)], top)
    expect(lit[0]).toBeGreaterThan(plain[0])
    expect(lit[2]).toBeCloseTo(plain[2])
    expect(tone([floor, mid(9, 0.3, 0, 0.8, 0.8, 0.8, 0xff2000, true)], top)).toEqual(plain)
  })
})

describe('icons', () => {
  it('are drawn with the middle filled and the corners clear', () => {
    const image = paint(structureBoxes('hall', 3).base, 32)
    const alpha = (x: number, y: number) => image[(y * 32 + x) * 4 + 3]
    expect(image).toHaveLength(32 * 32 * 4)
    expect([alpha(16, 16), alpha(0, 0), alpha(31, 31)]).toEqual([255, 0, 0])
  })
})

describe('round shapes', () => {
  const at = [0.3, 0.2, -0.4, 1.2, 0.8, 0.6, 0xffffff] as const
  const more = {
    turned: turned(0.9, 0.2, 0.3, 1, 0.8, 0.6, 0xffffff, [[0.4, 0], [1, 0.5], [0, 1]]), cut: turned(0.9, 0.2, 0.3, 1, 0.8, 1, 0xffffff, [[1, 0], [1, 0.5], [0, 1]], { sides: 8 }),
    slab: slab(0, 0, 0, 1, 0.5, 1, 0xffffff, 0.5, 0.2, { boards: 3 }), path: path([[0, 0, 0, 0.1], [0.5, 1, 0, 0.1], [1, 0, 0.5, 0.05]], 0xffffff), short: path([[0, 0, 0, 0.02], [0.7, 1, 0, 0.03], [0.76, 1.1, 0, 0.02]], 0xffffff),
    sheet: sheet([[[0, 0, 0], [1, 0, 0]], [[0.2, 1, 0.1], [0.8, 1, 0.1]], [[0.5, 1.5, 0], [0.5, 1.5, 0]]], 0xffffff),
  }
  it.each(Object.entries(more))('%s faces outwards, tilted too', (_, b) => {
    expect(insideOut(merge([b]).solid)).toBe(0)
    expect(insideOut(merge([tilted(b, 0.7, 1, -0.4)]).solid)).toBe(0)
  })
  const shapes = { soft: soft(...at), flat: soft(0.3, 0.2, -0.4, 1.2, 0.1, 0.6, 0xffffff), ball: ball(...at), tiny: ball(0, 0, 0, 0.1, 0.1, 0.1, 0xffffff), tube: tube(...at), cone: tube(...at, { top: 0 }), drop: tube(...at, { foot: 0 }), lying: tube(...at, { lying: true }) }
  it.each(Object.entries(shapes))('%s faces outwards and fills its box', (_, b) => {
    const g = merge([b]).solid!
    expect(insideOut(g)).toBe(0)
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    const inside = [min.x - b.x, min.y - b.y, min.z - b.z, b.x + b.w - max.x, b.y + b.h - max.y, b.z + b.d - max.z]
    for (const gap of inside) {
      expect(gap).toBeGreaterThan(-1e-5)
      expect(gap).toBeLessThan(0.08)
    }
  })
})

describe('scenes', () => {
  const s = newGame(0)
  it('terrain faces outwards and unlit ground is dim but readable', () => {
    for (const d of DUNGEONS) {
      const w = createDungeon(s, d.id, 1, 4)
      const scene = dungeonScenery(d.id, w.w, w.h, w.solid)
      for (const m of meshes(scene.root)) expect(insideOut(m.geometry), d.id).toBe(0)
      expect(scene.lamps.length).toBeGreaterThan(5)
      const value = brightness(scene.mood, scene.ground)
      expect(value, d.id).toBeGreaterThan(0.2)
      // Open country under a low sun, no brighter than the fields around the hold.
      expect(value, d.id).toBeLessThan(0.5)
    }
    const field = fieldScenery(38, 6, 0)
    for (const m of meshes(field.root)) expect(insideOut(m.geometry)).toBe(0)
    expect(brightness(field.mood, field.ground)).toBeGreaterThan(0.25)
    expect(brightness(field.mood, field.ground)).toBeLessThan(0.5)
  })
  it('every field has scenery, and only flat things where buildings stand', () => {
    const [size, margin] = [38, 6]
    const at = new THREE.Matrix4()
    const inside = (v: number) => v > margin && v < size - margin
    for (let look = 0; look < 5; look++) {
      const pieces = fieldScenery(size, margin, look).root.children.filter((c) => c instanceof THREE.InstancedMesh)
      expect(pieces.reduce((n, m) => n + m.count, 0)).toBeGreaterThan(500)
      for (const m of pieces) {
        expect(insideOut(m.geometry)).toBe(0)
        m.geometry.computeBoundingBox()
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, at)
          const spot = new THREE.Vector3().setFromMatrixPosition(at)
          const tall = m.geometry.boundingBox!.max.y * new THREE.Vector3().setFromMatrixScale(at).y
          if (inside(spot.x) && inside(spot.z)) expect(tall).toBeLessThan(0.2)
        }
      }
    }
  })
  it('every place has its own mist and specks, thin enough to fight in', () => {
    const w = createDungeon(newGame(0), 'mosscrypt', 1, 4)
    const moods = [...DUNGEONS.map((d) => dungeonScenery(d.id, w.w, w.h, w.solid).mood), ...[0, 1, 2, 3, 4].map((look) => fieldScenery(38, 6, look).mood)]
    expect(new Set(moods.map((m) => JSON.stringify(m.air))).size).toBe(moods.length)
    expect(new Set(moods.map((m) => m.sky)).size).toBe(moods.length)
    for (const m of moods) {
      expect(m.air.density).toBeLessThan(0.5)
      expect(m.air.specks.reduce((n, k) => n + k.count, 0)).toBeGreaterThan(100)
    }
  })
  it('every camp stands on a field that fits its name', () => {
    const look = Object.fromEntries(newGame(0).campaign.map((_, i) => [campaignBase(newGame(0), i).name, CAMP_LOOKS[i]]))
    expect(CAMP_LOOKS).toHaveLength(newGame(0).campaign.length)
    expect(look).toMatchObject({ 'Ashfall Yard': 2, 'Winter Stockade': 3, 'The Black Quay': 4, 'Crown of Cinders': 2 })
  })
  it('each of the wilds looks like a country of its own, with something on its edges and on its ground', () => {
    const w = createDungeon(newGame(0), 'mosscrypt', 1, 4)
    const looks = DUNGEONS.map((d) => dungeonScenery(d.id, w.w, w.h, w.solid))
    expect(new Set(looks.map((l) => l.ground)).size).toBe(DUNGEONS.length)
    expect(new Set(DUNGEONS.map((d) => d.biome)).size).toBe(DUNGEONS.length)
    for (const l of looks) expect(l.root.children.filter((c) => c instanceof THREE.InstancedMesh).reduce((n, m) => n + m.count, 0)).toBeGreaterThan(600)
  })
  it.each(DUNGEONS.map((d) => [d.id] as const))('trees and rocks of %s never stand between the camera and the way', (id) => {
    const w = createDungeon(newGame(0), id, 1, 4)
    const scene = dungeonScenery(id, w.w, w.h, w.solid)
    const at = new THREE.Matrix4()
    const [spot, size] = [new THREE.Vector3(), new THREE.Vector3()]
    let bad = 0
    for (const m of scene.root.children) if (m instanceof THREE.InstancedMesh) {
      m.geometry.computeBoundingBox()
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, at)
        spot.setFromMatrixPosition(at)
        size.setFromMatrixScale(at)
        const [x, z] = [Math.floor(spot.x), Math.floor(spot.z)]
        const top = spot.y + m.geometry.boundingBox!.max.y * size.y
        if (x < 0 || z < 0 || x >= w.w || z >= w.h || w.solid[z * w.w + x] !== SOLID) continue
        // A tile further from the camera is hidden up to the height the view line has lost by then.
        for (let d = 1; d <= 4; d++) if (w.solid[Math.max(0, z - d) * w.w + Math.max(0, x - d)] === 0 && top - d * 1.32 > 1.45) bad++
      }
    }
    expect(bad).toBe(0)
  })
  it('no wall hides the floor behind it by more than a step', () => {
    const w = createDungeon(s, 'mosscrypt', 1, 4)
    const mesh = dungeonScenery('mosscrypt', w.w, w.h, w.solid).root.children[0] as THREE.Mesh
    const camera = new THREE.Vector3(1, 1.32, 1).normalize()
    const ray = new THREE.Raycaster()
    let hidden = 0
    let tiles = 0
    for (let y = 0; y < w.h; y += 2) for (let x = 0; x < w.w; x += 2) {
      if (w.solid[y * w.w + x] !== 0) continue
      tiles++
      // Chest height of a figure on this tile.
      ray.set(new THREE.Vector3(x + 0.5, 1.1, y + 0.5), camera)
      if (ray.intersectObject(mesh).length) hidden++
    }
    expect(tiles).toBeGreaterThan(100)
    expect(hidden / tiles).toBeLessThan(0.03)
  }, 20_000)
})

describe('keys', () => {
  it('R shoots the bow, for those without a right button', () => {
    const input = new Input()
    const out = idleInput()
    input.keyDown('KeyR')
    input.used(false)
    input.fill(out, { x: 0, y: 0 }, true)
    expect(out.ranged).toBe(true)
    input.keyUp('KeyR')
    input.fill(out, { x: 0, y: 0 }, true)
    expect(out.ranged).toBe(false)
  })
  it('a click shorter than a frame still counts, once', () => {
    const input = new Input()
    const out = idleInput()
    input.press(0)
    input.press(2)
    input.left = input.right = false
    input.fill(out, { x: 0, y: 0 }, true)
    expect([out.melee, out.ranged]).toEqual([true, true])
    input.used(false)
    input.fill(out, { x: 0, y: 0 }, true)
    expect([out.melee, out.ranged]).toEqual([false, false])
    // With a troop picked, the click waits for the landing instead of the blade.
    input.press(0)
    input.left = false
    input.used(true)
    expect([input.takeLeft(), input.takeLeft()]).toEqual([true, false])
  })
  it('up on the screen is away from the camera, right is right', () => {
    const input = new Input()
    input.keyDown('KeyW')
    expect(input.move().x).toBeCloseTo(-Math.SQRT1_2)
    expect(input.move().y).toBeCloseTo(-Math.SQRT1_2)
    input.keyUp('KeyW')
    input.keyDown('KeyD')
    expect(input.move().x).toBeCloseTo(Math.SQRT1_2)
    expect(input.move().y).toBeCloseTo(-Math.SQRT1_2)
  })
})

it('the preview of a moved row shows every wall and hides those that move', () => {
  const s = newGame(0)
  for (let x = 0; x < 3; x++) s.buildings.push({ id: 50 + x, kind: 'wall', level: 1 + x, x, y: 0, work: null, stored: 0 })
  const view = new BaseView(new (stubStage({ x: 0, y: 0 }))() as unknown as Stage)
  const ghost = () => (Reflect.get(view, 'ghost') as { group: THREE.Group } | null)?.group
  const spots = () => ghost()!.children.map((c) => [c.position.x, c.position.z])
  const shown = () => [...(Reflect.get(view, 'built') as Map<number, { group: THREE.Group }>)].filter(([id, v]) => id >= 50 && v.group.visible).length
  const row = { kind: 'wall' as const, moving: 51, row: true }
  view.frame(0.1, s, null, row, { x: 5, y: 5 })
  expect(spots()).toEqual([[0, 0], [-1, 0], [1, 0]])
  expect(shown()).toBe(0)
  view.frame(0.1, s, null, { ...row, turned: true }, { x: 5, y: 5 })
  expect(spots()).toEqual([[0, 0], [0, -1], [0, 1]])
  view.frame(0.1, s, null, { kind: 'wall', moving: 51 }, { x: 5, y: 5 })
  expect([spots().length, shown()]).toEqual([1, 2])
  view.frame(0.1, s, null, null, null)
  expect(ghost()).toBeUndefined()
  expect(shown()).toBe(3)
  view.dispose()
})

it('the hero waits beside the hall and never inside a building', () => {
  const s = newGame(0)
  expect(heroSpot(s)).toEqual({ x: 15, y: 15 })
  const add = (kind: 'stonevault' | 'wall', x: number, y: number) => s.buildings.push({ id: s.nextId++, kind, level: 1, x, y, work: null, stored: 0 })
  add('stonevault', 15, 14)
  expect(heroSpot(s)).toEqual({ x: 14, y: 15 })
  for (let i = 10; i <= 15; i++) for (const [x, y] of [[i, 10], [i, 15], [10, i], [15, i]] as const) if (!s.buildings.some((b) => b.x === x && b.y === y)) add('wall', x, y)
  // Walled in all around: outside the wall instead of nowhere. The vault takes the corner next to it.
  const spot = heroSpot(s)!
  expect(Math.max(spot.x, spot.y)).toBe(16)
  expect(canPlaceAt(s, 'wall', spot.x, spot.y)).toBe(true)
})
