import * as THREE from 'three'
import { merge, type Shape } from './voxels'

/** Small pooled helpers drawn on or above the ground: bars, bolts, drops, markers. */
class Instances {
  readonly mesh: THREE.InstancedMesh
  private used = 0
  private readonly max: number
  private readonly color = new THREE.Color()

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, max: number) {
    this.max = max
    this.mesh = new THREE.InstancedMesh(geometry, material, max)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.userData.ownMaterial = true
    this.mesh.count = 0
    // Creates the colour buffer before the first compile of the material.
    this.mesh.setColorAt(0, this.color)
  }
  begin() {
    this.used = 0
  }
  add(m: THREE.Matrix4, color: number) {
    if (this.used >= this.max) return
    this.mesh.setMatrixAt(this.used, m)
    this.mesh.setColorAt(this.used, this.color.setHex(color))
    this.used++
  }
  end() {
    this.mesh.count = this.used
    this.mesh.visible = this.used > 0
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}

export const cube = (max: number, opacity = 1) =>
  new Instances(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }), max)

/** Like `cube`, but round: shots are balls, loot is a pebble of light. A little shade shows the form. */
export function gems(max: number, shape: Shape) {
  const g = merge([{ x: -0.5, y: -0.5, z: -0.5, w: 1, h: 1, d: 1, c: 0xffffff, glow: true, shape }]).glow!
  const [normal, color] = [g.getAttribute('normal'), g.getAttribute('color')]
  for (let i = 0; i < color.count; i++) {
    const light = 0.62 + 0.38 * normal.getY(i)
    color.setXYZ(i, light, light, light)
  }
  return new Instances(g, new THREE.MeshBasicMaterial({ toneMapped: false, vertexColors: true }), max)
}

/** Camera-facing health bars. */
export class Bars {
  readonly root = new THREE.Group()
  private readonly back: Instances
  private readonly fill: Instances
  private readonly m = new THREE.Matrix4()
  private readonly p = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  constructor() {
    const layer = (max: number, order: number) => {
      const i = new Instances(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, fog: false }), max)
      i.mesh.renderOrder = order
      this.root.add(i.mesh)
      return i
    }
    this.back = layer(220, 20)
    this.fill = layer(220, 21)
  }
  begin() {
    this.back.begin()
    this.fill.begin()
  }
  add(x: number, y: number, z: number, share: number, width: number, color: number, camera: THREE.Camera) {
    const q = camera.quaternion
    this.back.add(this.m.compose(this.p.set(x, y, z), q, this.s.set(width + 0.08, 0.17, 1)), 0x120e14)
    this.right.set(1, 0, 0).applyQuaternion(q)
    const w = Math.max(0.001, width * Math.min(1, share))
    this.p.addScaledVector(this.right, (w - width) / 2)
    this.fill.add(this.m.compose(this.p, q, this.s.set(w, 0.1, 1)), color)
  }
  end() {
    this.back.end()
    this.fill.end()
  }
}

export const flatMaterial = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })

/** Dashes around the hero's feet. A faint copy shows through whatever stands in front. */
export function heroMark(): THREE.Group {
  const g = new THREE.Group()
  for (const seen of [true, false]) for (let i = 0; i < 8; i++) {
    const material = flatMaterial(i % 2 ? 0xff9a3c : 0xffe8b8, seen ? 0.95 : 0.4)
    if (seen) material.color.multiplyScalar(1.7)
    else material.depthTest = false
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.66, 6, 1, (i * Math.PI) / 4 + 0.12, Math.PI / 4 - 0.24), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.renderOrder = seen ? 0 : 15
    mesh.userData.ownMaterial = true
    g.add(mesh)
  }
  return g
}

/** Four brackets around whatever is locked, one unit wide, seen through what stands in front. */
export function lockRing(): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const material = flatMaterial(0xff5a3a, 0.95)
    material.color.multiplyScalar(1.8)
    material.depthTest = false
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 10, 1, (i * Math.PI) / 2 + 0.35, Math.PI / 2 - 0.7), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.renderOrder = 15
    mesh.userData.ownMaterial = true
    g.add(mesh)
  }
  return g
}

export function ring(radius: number, color: number, width = 0.1, opacity = 0.75): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.RingGeometry(Math.max(0, radius - width), radius, 56), flatMaterial(color, opacity))
  mesh.rotation.x = -Math.PI / 2
  mesh.userData.ownMaterial = true
  return mesh
}
