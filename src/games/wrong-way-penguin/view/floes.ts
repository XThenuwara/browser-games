import * as THREE from 'three'
import { LAKE, onLake, trail } from '../rules/land'
import { isBroken, kindOf, middle, PLATE, THIN, wear } from '../rules/plates'
import type { World } from '../rules/world'
import { crackTexture, type Debris } from './debris'

/** How far the plates stand out of the water. */
export const FREEBOARD = 0.14
type Plate = { q: number; r: number; e: number; n: number; tilt: number; down: boolean }

/** The plates of thin ice, their cracks, and what is left when they break. */
export class Floes {
  readonly root = new THREE.Group()
  private plates: Plate[] = []
  private slabs: THREE.InstancedMesh
  private cracks: THREE.InstancedMesh
  private texture = crackTexture()
  private dummy = new THREE.Object3D()
  private seed = NaN

  constructor() {
    for (let r = 0; middle(0, r).n <= THIN.to + 1; r++) {
      const at = middle(0, r).n
      for (let q = -60; q <= 60; q++) {
        const { e, n } = middle(q, r)
        if (Math.abs(e - trail(at)) < 62 && onLake(e, n)) this.plates.push({ q, r, e, n, tilt: ((q * 7 + r * 13) % 10) / 10 - 0.5, down: false })
      }
    }
    this.slabs = new THREE.InstancedMesh(new THREE.CylinderGeometry(PLATE * 0.965, PLATE * 0.9, 0.42, 6), new THREE.MeshLambertMaterial({ flatShading: true }), this.plates.length)
    this.cracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(PLATE * 1.75, PLATE * 1.75).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.texture, color: '#1d5b86', transparent: true, depthWrite: false }), 40)
    this.slabs.receiveShadow = true
    this.slabs.frustumCulled = this.cracks.frustumCulled = false
    this.root.add(this.slabs, this.cracks)
  }

  draw(w: World, time: number, debris: Debris) {
    this.root.visible = w.n > THIN.from - 170 && w.n < THIN.to + 90
    if (!this.root.visible) return
    const fresh = this.seed !== w.seed
    this.seed = w.seed
    const d = this.dummy
    const color = new THREE.Color()
    let cracked = 0
    this.plates.forEach((p, i) => {
      const kind = kindOf(w.seed, p.q, p.r)
      const worn = wear(w.plates, w.seed, p.q, p.r)
      const down = isBroken(w.plates, w.seed, p.q, p.r)
      if (down && !p.down && !fresh && kind !== 'hole') debris.burst(new THREE.Vector3(p.e, LAKE + 0.1, -p.n), 13, PLATE * 0.7, 2.6, 0.75, kind === 'thin' ? '#a9d8f0' : '#eef6fd')
      p.down = down
      const shake = worn > 0 ? Math.sin(time * 38 + i) * 0.02 * worn : 0
      d.position.set(p.e, LAKE + FREEBOARD - 0.21 - worn * 0.1 + Math.sin(time * 0.8 + p.tilt * 9) * 0.015, -p.n)
      d.rotation.set(p.tilt * 0.035 + shake, 0, shake)
      d.scale.setScalar(down ? 0 : 1)
      d.updateMatrix()
      this.slabs.setMatrixAt(i, d.matrix)
      color.set(kind === 'thin' ? '#7fbfe0' : '#f3f8fd').lerp(CRACKED, worn * 0.35)
      // The echo of the horn runs over the ice and leaves the hollow plates glowing.
      if (w.ring > 0 && kind === 'thin') color.lerp(HOLLOW, Math.min(1, w.ring) * (0.6 + 0.3 * Math.sin(time * 9 - Math.hypot(p.e - w.e, p.n - w.n) * 0.6)))
      this.slabs.setColorAt(i, color)
      if (worn > 0 && !down && cracked < 40) {
        d.position.y = LAKE + FREEBOARD + 0.03 - worn * 0.1
        d.rotation.y = i
        d.scale.setScalar(0.35 + worn * 0.65)
        d.updateMatrix()
        this.cracks.setMatrixAt(cracked++, d.matrix)
      }
    })
    this.cracks.count = cracked
    this.slabs.instanceMatrix.needsUpdate = this.cracks.instanceMatrix.needsUpdate = true
    this.slabs.instanceColor!.needsUpdate = true
  }

  dispose() {
    this.texture.dispose()
  }
}
const CRACKED = new THREE.Color('#5f9fc4')
const HOLLOW = new THREE.Color('#ff8a3d')
