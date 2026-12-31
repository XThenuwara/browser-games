import * as THREE from 'three'
import { random } from '../rules/track'

const MOST = 420
type Bit = { at: THREE.Vector3; way: THREE.Vector3; turn: THREE.Vector3; spin: THREE.Vector3; size: THREE.Vector3; age: number; life: number }

/** Broken ice: lumps that fly, fall and are gone. A fixed number of them, the oldest are used again. */
export class Debris {
  readonly mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshLambertMaterial({ flatShading: true }), MOST)
  private bits: Bit[] = Array.from({ length: MOST }, () => ({ at: new THREE.Vector3(), way: new THREE.Vector3(), turn: new THREE.Vector3(), spin: new THREE.Vector3(), size: new THREE.Vector3(), age: 1, life: 0 }))
  private next = 0
  private rnd = random(99)
  private dummy = new THREE.Object3D()

  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    for (let i = 0; i < MOST; i++) this.mesh.setColorAt(i, new THREE.Color('#ffffff'))
  }

  burst(at: THREE.Vector3, count: number, wide: number, up: number, size: number, tint: string) {
    const r = () => this.rnd() * 2 - 1
    const color = new THREE.Color(tint)
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.next]!
      b.at.set(at.x + r() * wide, at.y + this.rnd() * 0.2, at.z + r() * wide)
      b.way.set(r() * up * 0.45, up * (0.4 + this.rnd() * 0.8), r() * up * 0.45)
      b.turn.set(r() * 3, r() * 3, r() * 3)
      b.spin.set(r() * 6, r() * 6, r() * 6)
      const s = size * (0.35 + this.rnd() * 0.9)
      b.size.set(s, s * (0.35 + this.rnd() * 0.5), s)
      b.age = 0
      b.life = 1.3 + this.rnd() * 1.1
      this.mesh.setColorAt(this.next, color)
      this.next = (this.next + 1) % MOST
    }
    this.mesh.instanceColor!.needsUpdate = true
  }

  move(dt: number) {
    const d = this.dummy
    this.bits.forEach((b, i) => {
      b.age += dt
      const left = Math.max(0, Math.min(1, (b.life - b.age) * 2.5))
      if (left) {
        b.way.y -= 9 * dt
        b.at.addScaledVector(b.way, dt)
        b.turn.addScaledVector(b.spin, dt)
      }
      d.position.copy(b.at)
      d.rotation.set(b.turn.x, b.turn.y, b.turn.z)
      d.scale.copy(b.size).multiplyScalar(left)
      d.updateMatrix()
      this.mesh.setMatrixAt(i, d.matrix)
    })
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** Cracks that run out from one point, white on nothing. */
export function crackTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  const rnd = random(41)
  c.strokeStyle = '#ffffff'
  c.lineCap = 'round'
  const run = (x: number, y: number, angle: number, long: number, wide: number) => {
    for (let gone = 0; gone < long; gone += 13) {
      c.lineWidth = Math.max(0.8, wide * (1 - gone / long))
      c.beginPath()
      c.moveTo(x, y)
      angle += (rnd() - 0.5) * 0.7
      x += Math.cos(angle) * 13
      y += Math.sin(angle) * 13
      c.lineTo(x, y)
      c.stroke()
      if (wide > 2 && rnd() < 0.28) run(x, y, angle + (rnd() < 0.5 ? -0.8 : 0.8), long * 0.4, wide * 0.5)
    }
  }
  for (let i = 0; i < 9; i++) run(size / 2, size / 2, (i / 9) * Math.PI * 2 + rnd() * 0.4, 112, 5)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
