import * as THREE from 'three'
import { BUILDINGS, collectorOf, GRID } from '../rules/buildings'
import { canPlaceAt, rowSpots } from '../rules/economy'
import { FIELD, MARGIN } from '../rules/raid'
import type { Building, BuildingKind, SaveState, TroopKind } from '../rules/types'
import { TROOP_KINDS } from '../rules/units'
import { buildStructure, heroLook } from './battleView'
import { cube, ring } from './marks'
import { fieldScenery } from './scenery'
import { release, type Stage } from './stage'
import { scaffold, structureLamps } from './structures'
import { UnitRenderer } from './unitRenderer'
import { meshOf, shared } from './voxels'

export interface Placement { kind: BuildingKind; moving: number | null; /** The whole row of walls goes along. */ row?: boolean; turned?: boolean }

/** Where the hero waits: the free tile closest to the front corner of the hall, right beside it or, when that is all built up, further out. */
export function heroSpot(save: SaveState): { x: number; y: number } | null {
  const hall = save.buildings.find((b) => b.kind === 'hall')!
  const { size } = BUILDINGS.hall
  for (let out = 1; out < GRID; out++) {
    let best: { x: number; y: number } | null = null
    let least = Infinity
    const end = size - 1 + out
    for (let dy = -out; dy <= end; dy++) for (let dx = -out; dx <= end; dx++) {
      if (dx !== -out && dx !== end && dy !== -out && dy !== end) continue
      const far = Math.hypot(end - dx, end - dy)
      if (far >= least || !canPlaceAt(save, 'wall', hall.x + dx, hall.y + dy)) continue
      best = { x: hall.x + dx, y: hall.y + dy }
      least = far
    }
    if (best) return best
  }
  return null
}

/** The player's hold between battles: buildings, sleeping troops, and the ghost while placing. */
export class BaseView {
  private readonly stage: Stage
  private readonly root = new THREE.Group()
  private readonly units = new UnitRenderer()
  private readonly built = new Map<number, { key: string; group: THREE.Group; work: THREE.Group | null }>()
  private readonly tiles = cube(40, 0.45)
  private readonly grid: THREE.LineSegments
  private ghost: { key: string; group: THREE.Group } | null = null
  private select: { key: string; mesh: THREE.Group } | null = null
  private lampKey = ''
  private heroKey = ''
  private readonly mood
  private readonly lights
  private readonly m = new THREE.Matrix4()
  readonly pan = { x: FIELD / 2, y: FIELD / 2 + 1 }

  constructor(stage: Stage) {
    this.stage = stage
    const s = fieldScenery(FIELD, MARGIN, 0)
    this.mood = s.mood
    this.lights = s.lamps
    const points: number[] = []
    for (let i = 0; i <= GRID; i++) {
      points.push(MARGIN + i, 0.02, MARGIN, MARGIN + i, 0.02, MARGIN + GRID, MARGIN, 0.02, MARGIN + i, MARGIN + GRID, 0.02, MARGIN + i)
    }
    const lines = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    this.grid = new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.22 }))
    this.grid.visible = false
    this.root.add(s.root, this.units.root, this.tiles.mesh, this.grid)
    stage.scene.add(this.root)
    stage.distance = 40
  }

  frame(dt: number, save: SaveState, selected: number | null, placing: Placement | null, at: { x: number; y: number } | null) {
    const { stage } = this
    const k = 1 - Math.exp(-dt * 10)
    stage.focus.x += (this.pan.x - stage.focus.x) * k
    stage.focus.y = 0.6
    stage.focus.z += (this.pan.y - stage.focus.z) * k
    const moving = placing?.moving ?? null
    // Without a pointer on the ground the row still counts, so that it is known what to hide.
    const spots = placing?.row && moving !== null ? rowSpots(save, moving, at?.x ?? 0, at?.y ?? 0, placing.turned) : null
    const hidden = spots ? spots.map((p) => p.wall.id) : moving === null ? [] : [moving]
    this.syncBuildings(save, hidden)
    const level = save.buildings.find((b) => b.id === moving)?.level ?? 1
    this.syncGhost(save, placing, at, hidden, spots ? spots.map((p) => ({ x: p.x, y: p.y, level: p.wall.level })) : at ? [{ ...at, level }] : [])
    this.syncSelection(save.buildings.find((b) => b.id === selected && !placing) ?? null)
    this.syncUnits(save)
  }

  private syncBuildings(save: SaveState, hidden: readonly number[]) {
    const seen = new Set<number>()
    for (const b of save.buildings) {
      seen.add(b.id)
      const key = `${b.kind}${b.level}${b.work !== null}`
      let v = this.built.get(b.id)
      if (!v || v.key !== key) {
        if (v) release(v.group)
        const group = buildStructure(b.kind, b.level).group
        if (b.level === 0) group.children.forEach((c) => (c.scale.y = 0.35))
        const work = b.work !== null ? meshOf(shared(`scaffold${BUILDINGS[b.kind].size}`, () => scaffold(BUILDINGS[b.kind].size))) : null
        if (work) group.add(work)
        group.traverse((o) => (o.userData.building = b.id))
        v = { key, group, work }
        this.built.set(b.id, v)
        this.root.add(group)
      }
      v.group.position.set(b.x + MARGIN, 0, b.y + MARGIN)
      v.group.visible = !hidden.includes(b.id)
    }
    for (const [id, v] of this.built) if (!seen.has(id)) {
      release(v.group)
      this.built.delete(id)
    }
    const lampKey = save.buildings.map((b) => `${b.kind[0]}${b.kind[1]}${b.x},${b.y}`).join()
    if (lampKey !== this.lampKey) {
      this.lampKey = lampKey
      const lamps = [...this.lights, ...save.buildings.flatMap((b) => structureLamps(b.kind, BUILDINGS[b.kind].size, b.x + MARGIN, b.y + MARGIN))]
      this.stage.setMood(this.mood, lamps)
    }
  }

  private syncGhost(save: SaveState, placing: Placement | null, at: { x: number; y: number } | null, own: readonly number[], pieces: readonly { x: number; y: number; level: number }[]) {
    this.grid.visible = !!placing
    this.tiles.begin()
    // Off the ground there is no piece to compare with, and the old preview only hides.
    const key = placing && at ? placing.kind + pieces.map((p) => `${p.level}:${p.x - at.x},${p.y - at.y}`).join(' ') : this.ghost?.key ?? ''
    if (this.ghost && (!placing || this.ghost.key !== key)) {
      release(this.ghost.group)
      this.ghost = null
    }
    if (placing && at) {
      if (!this.ghost) {
        const group = new THREE.Group()
        for (const p of pieces) {
          const part = buildStructure(placing.kind, p.level).group
          part.position.set(p.x - at.x, 0, p.y - at.y)
          group.add(part)
        }
        this.ghost = { key, group }
        this.root.add(group)
      }
      this.ghost.group.position.set(at.x + MARGIN, 0.12, at.y + MARGIN)
      const { size } = BUILDINGS[placing.kind]
      for (const p of pieces) {
        const ok = canPlaceAt(save, placing.kind, p.x, p.y, own)
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          this.tiles.add(this.m.makeScale(0.96, 0.06, 0.96).setPosition(p.x + MARGIN + x + 0.5, 0.05, p.y + MARGIN + y + 0.5), ok ? 0x5ae07a : 0xff4a34)
        }
      }
    }
    if (this.ghost) this.ghost.group.visible = !!at
    this.tiles.end()
  }

  private syncSelection(b: Building | null) {
    const key = b ? `${b.id}${b.x},${b.y}` : ''
    if (this.select && this.select.key !== key) {
      release(this.select.mesh)
      this.select = null
    }
    if (!b || this.select) return
    const def = BUILDINGS[b.kind]
    const g = new THREE.Group()
    g.position.set(b.x + MARGIN + def.size / 2, 0.06, b.y + MARGIN + def.size / 2)
    g.add(ring(def.size * 0.72, 0xffe0a0, 0.12))
    if (def.weapon) {
      g.add(ring(def.weapon.range, 0xffe2a8, 0.12))
      if (def.weapon.minRange) g.add(ring(def.weapon.minRange, 0xff6a4a, 0.1))
    }
    this.select = { key, mesh: g }
    this.root.add(g)
  }

  private syncUnits(save: SaveState) {
    const heroKey = `${save.hero.equipped.blade}${save.hero.equipped.armour}`
    if (heroKey !== this.heroKey) {
      this.heroKey = heroKey
      this.units.setHero(heroLook(save))
    }
    this.units.begin()
    const idle = { moving: false, attack: 99, hit: 99 }
    const spot = heroSpot(save)
    if (spot) this.units.draw({ ...idle, kind: 'hero', x: spot.x + MARGIN + 0.6, z: spot.y + MARGIN + 0.6, facing: Math.PI / 4 }, this.stage.time)
    const camps = save.buildings.filter((b) => b.kind === 'camp' && b.level > 0)
    if (camps.length) {
      const all: TroopKind[] = TROOP_KINDS.flatMap((kind) => Array.from({ length: Math.min(save.army[kind], 40) }, () => kind))
      all.forEach((kind, i) => {
        const camp = camps[i % camps.length]!
        const n = Math.floor(i / camps.length)
        const a = n * 2.399
        const r = 1 + Math.sqrt(n) * 0.38
        this.units.draw({ ...idle, kind, x: camp.x + MARGIN + 2 + Math.cos(a) * r, z: camp.y + MARGIN + 2 + Math.sin(a) * r, y: kind === 'emberwing' ? 1.6 : 0.1, facing: a + Math.PI, phase: i }, this.stage.time)
      })
    }
    this.units.end()
  }

  /** The building under the pointer: its model first, then the ground tile. */
  pick(save: SaveState, clientX: number, clientY: number): number | null {
    const hit = this.stage.pick(clientX, clientY, [...this.built.values()].map((v) => v.group))
    if (hit) return (hit.userData.building as number | undefined) ?? null
    const g = this.stage.groundAt(clientX, clientY)
    if (!g) return null
    const x = g.x - MARGIN
    const y = g.y - MARGIN
    return save.buildings.find((b) => x >= b.x && y >= b.y && x < b.x + BUILDINGS[b.kind].size && y < b.y + BUILDINGS[b.kind].size)?.id ?? null
  }

  /** Grid position so that the building is centred under the pointer. */
  tileAt(clientX: number, clientY: number, kind: BuildingKind): { x: number; y: number } | null {
    const g = this.stage.groundAt(clientX, clientY)
    if (!g) return null
    const half = BUILDINGS[kind].size / 2
    return { x: Math.round(g.x - MARGIN - half), y: Math.round(g.y - MARGIN - half) }
  }

  /** Where the floating marker of a building belongs on the screen. */
  anchor(b: Building): { x: number; y: number } {
    const { size } = BUILDINGS[b.kind]
    return this.stage.project(b.x + MARGIN + size / 2, collectorOf(b.kind) ? 2.9 : 1.6 + size * 0.5, b.y + MARGIN + size / 2)
  }

  dispose() {
    this.units.dispose()
    this.grid.geometry.dispose()
    ;(this.grid.material as THREE.Material).dispose()
    release(this.root)
    this.stage.clearEffects()
  }
}
