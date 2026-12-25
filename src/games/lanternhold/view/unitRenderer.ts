import * as THREE from 'three'
import type { DungeonId, UnitKind } from '../rules/types'
import { figureFor, type Figure, type PartName } from './figures'
import { glowMaterial, grain, merge } from './voxels'

export interface Pose {
  kind: UnitKind
  x: number
  z: number
  y?: number
  /** Direction in the rules' plane. */
  facing: number
  moving: boolean
  /** Seconds since the attack started and since the last hit; large when long ago. */
  attack: number
  hit: number
  scale?: number
  roll?: number
  down?: boolean
  tint?: number
  phase?: number
  /** How the right arm attacks; a swing from above when left out. */
  style?: 'thrust' | 'shoot' | 'cast'
}

interface PartMesh { name: PartName; pivot: THREE.Vector3; meshes: THREE.InstancedMesh[]; on: PartMesh | null; /** Where it is in the frame being drawn. */ at: THREE.Matrix4 }
interface Batch { figure: Figure; parts: PartMesh[]; used: number }

const CAPACITY = 100
/** How far in front of the hero something has to stand before the hero shines through it. Less is grass, the hero's own arm or somebody of the same size. */
const COVER = 2.4
let rimMaterial: THREE.MeshLambertMaterial | null = null
/** Figures get a thin edge of moonlight, so that dark ones stand out from dark ground. It costs one line of arithmetic a pixel, not a light. */
const figureMaterial = () => {
  if (rimMaterial) return rimMaterial
  rimMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, map: grain() })
  rimMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5) * (0.35 + 0.65 * saturate(normal.y + 0.3));
      outgoingLight += (diffuseColor.rgb * 1.3 + 0.05) * vec3(0.8, 0.92, 1.15) * rim;
      #include <opaque_fragment>`)
  }
  return rimMaterial
}
let hiddenMaterial: THREE.MeshBasicMaterial | null = null
/** Draws only where something else is in front. */
const throughMaterial = () => {
  if (hiddenMaterial) return hiddenMaterial
  hiddenMaterial = new THREE.MeshBasicMaterial({ color: 0x2c6c88, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false })
  hiddenMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 closer = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + ${COVER.toFixed(1)}, 1.0);
      gl_Position.z = closer.z / closer.w * gl_Position.w;`)
  }
  return hiddenMaterial
}
const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)

/** Draws all figures with one instanced mesh per body part and kind. */
export class UnitRenderer {
  readonly root = new THREE.Group()
  private readonly batches = new Map<string, Batch>()
  private readonly body = new THREE.Matrix4()
  private readonly upper = new THREE.Matrix4()
  private readonly part = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly q2 = new THREE.Quaternion()
  private readonly e = new THREE.Euler()
  private readonly p = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly color = new THREE.Color()
  private heroFigure: Figure | null = null
  /** Foes dress for the wild they live in. */
  private readonly place: DungeonId | undefined

  constructor(place?: DungeonId) {
    this.place = place
  }

  setHero(figure: Figure) {
    this.heroFigure = figure
    const old = this.batches.get('hero')
    if (old) this.drop(old)
    this.batches.delete('hero')
  }

  private batch(kind: UnitKind): Batch {
    let b = this.batches.get(kind)
    if (b) return b
    const figure = kind === 'hero' && this.heroFigure ? this.heroFigure : figureFor(kind, this.place)
    const n = kind === 'hero' ? 1 : CAPACITY
    b = {
      figure, used: 0,
      parts: figure.parts.map((part) => {
        const merged = merge(part.boxes)
        const meshes = ([[merged.solid, figureMaterial()], [merged.glow, glowMaterial()]] as const).flatMap(([g, m]) => {
          if (!g) return []
          const mesh = new THREE.InstancedMesh(g, m, n)
          mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
          mesh.frustumCulled = false
          mesh.castShadow = mesh.receiveShadow = m === rimMaterial
          mesh.count = 0
          this.root.add(mesh)
          if (kind !== 'hero' || !mesh.castShadow) return [mesh]
          const through = new THREE.InstancedMesh(g, throughMaterial(), n)
          through.instanceMatrix = mesh.instanceMatrix
          through.frustumCulled = false
          through.count = 0
          this.root.add(through)
          return [mesh, through]
        })
        return { name: part.name, pivot: new THREE.Vector3(...part.pivot), meshes, on: null, at: new THREE.Matrix4() }
      }),
    }
    figure.parts.forEach((part, i) => {
      if (part.on) b!.parts[i]!.on = b!.parts.find((p) => p.name === part.on)!
    })
    this.batches.set(kind, b)
    return b
  }

  begin() {
    for (const b of this.batches.values()) b.used = 0
  }

  draw(o: Pose, time: number) {
    const b = this.batch(o.kind)
    if (b.used >= (o.kind === 'hero' ? 1 : CAPACITY)) return
    const index = b.used++
    const t = time + (o.phase ?? 0)
    const scale = b.figure.scale * (o.scale ?? 1)
    const wing = b.parts.some((p) => p.name === 'wingL')
    const bob = wing ? Math.sin(t * 5) * 0.12 : o.moving ? Math.abs(Math.sin(t * 10)) * 0.06 : Math.sin(t * 2) * 0.012
    this.e.set(o.down ? -Math.PI / 2 : o.roll ? o.roll * Math.PI * 2 : 0, Math.PI / 2 - o.facing, 0, 'YXZ')
    this.q.setFromEuler(this.e)
    this.p.set(o.x, (o.y ?? 0) + bob + (o.down ? 0.25 : 0), o.z)
    if (o.roll) {
      // Turn around the belly instead of the feet.
      this.s.set(0, 0.6 * scale, 0).applyQuaternion(this.q)
      this.p.sub(this.s)
      this.p.y += 0.6 * scale
    }
    this.s.setScalar(scale)
    this.body.compose(this.p, this.q, this.s)

    const walk = o.moving ? Math.sin(t * 10) * 0.75 : 0
    // Raise during the first moments, then swing through.
    const a = o.attack
    const swing = a < 0.1 ? -2.4 * (a / 0.1) : a < 0.24 ? -2.4 + 2.6 * ((a - 0.1) / 0.14) : a < 0.42 ? 0.2 * (1 - (a - 0.24) / 0.18) : 0
    // Two-legged figures bend at the hips: into a run, and around with the blow.
    const torso = b.parts.find((p) => p.name === 'body')
    const jointed = b.parts.some((p) => p.on)
    const twist = a < 0.1 ? -0.55 * (a / 0.1) : a < 0.24 ? -0.55 + 1.15 * ((a - 0.1) / 0.14) : a < 0.42 ? 0.6 * (1 - (a - 0.24) / 0.18) : 0
    this.upper.copy(this.body)
    if (jointed && torso && !o.down) {
      const strike = a < 0.42 && o.style !== 'shoot'
      this.e.set((o.moving ? 0.13 : 0.02) + (strike ? Math.max(0, twist) * 0.3 : 0), strike ? twist : o.moving ? Math.sin(t * 10) * 0.1 : 0, 0, 'YXZ')
      this.part.makeRotationFromEuler(this.e).setPosition(torso.pivot)
      this.upper.multiply(this.part).multiply(this.part.makeTranslation(-torso.pivot.x, -torso.pivot.y, -torso.pivot.z))
    }
    // How far the arm is stretched out during an attack, from 0 to 1.
    const reach = a < 0.1 ? 0 : a < 0.24 ? (a - 0.1) / 0.14 : a < 0.42 ? 1 - (a - 0.24) / 0.18 : 0
    const busy = a < 0.42
    const hot = o.hit < 0.1 ? 3.2 : 1
    this.color.setHex(o.tint ?? 0xffffff).multiplyScalar(hot)

    for (const part of b.parts) {
      this.q2.identity()
      switch (part.name) {
        case 'legL': this.q2.setFromAxisAngle(X, walk); break
        case 'legR': this.q2.setFromAxisAngle(X, -walk); break
        case 'armL': this.q2.setFromAxisAngle(X, busy && o.style === 'shoot' ? -1.25 : busy && o.style === 'cast' ? -2 : -walk * 0.7 + (a < 0.3 ? -0.9 : 0)); break
        case 'armR': this.q2.setFromAxisAngle(X, busy && o.style === 'thrust' ? 0.9 - reach * 1.5 : busy && o.style === 'shoot' ? -0.9 + reach * 0.5 : busy && o.style === 'cast' ? -2.2 : swing || walk * 0.7); break
        // Elbows give a little at rest, more in a run, and stretch in the blow.
        case 'foreL': this.q2.setFromAxisAngle(X, busy && o.style ? -0.1 : o.moving ? -0.6 : -0.18); break
        case 'foreR': this.q2.setFromAxisAngle(X, busy ? (o.style === 'shoot' ? -1.5 : -0.85 * (1 - reach)) : o.moving ? -0.6 : -0.18); break
        // The knee bends while its leg comes forward.
        case 'shinL': this.q2.setFromAxisAngle(X, o.moving ? 0.12 + Math.max(0, -Math.cos(t * 10)) * 1.05 : 0.04); break
        case 'shinR': this.q2.setFromAxisAngle(X, o.moving ? 0.12 + Math.max(0, Math.cos(t * 10)) * 1.05 : 0.04); break
        case 'head': this.q2.setFromAxisAngle(X, o.moving ? 0.06 : Math.sin(t * 1.6) * 0.04); break
        case 'wingL': this.q2.setFromAxisAngle(Z, Math.sin(t * 9) * 0.6); break
        case 'wingR': this.q2.setFromAxisAngle(Z, -Math.sin(t * 9) * 0.6); break
        case 'body': break
      }
      this.part.makeRotationFromQuaternion(this.q2).setPosition(part.pivot).premultiply(part.on ? part.on.at : part.name === 'legL' || part.name === 'legR' ? this.body : this.upper)
      part.at.copy(this.part)
      for (const mesh of part.meshes) {
        mesh.setMatrixAt(index, this.part)
        if (mesh.material !== hiddenMaterial) mesh.setColorAt(index, this.color)
      }
    }
  }

  end() {
    for (const b of this.batches.values()) for (const part of b.parts) for (const mesh of part.meshes) {
      mesh.count = b.used
      mesh.visible = b.used > 0
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  heightOf(kind: UnitKind): number {
    return this.batch(kind).figure.height
  }

  private drop(b: Batch) {
    for (const part of b.parts) for (const mesh of part.meshes) {
      mesh.geometry.dispose()
      mesh.dispose()
      mesh.removeFromParent()
    }
  }
  dispose() {
    for (const b of this.batches.values()) this.drop(b)
    this.batches.clear()
    this.root.removeFromParent()
  }
}
