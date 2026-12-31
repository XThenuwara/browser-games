import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const BLACK = '#1b2230'
const WHITE = '#f7f8f5'
const ORANGE = '#f08a4b'

function part(geometry: THREE.BufferGeometry, color: string, at: [number, number, number], scale: [number, number, number] = [1, 1, 1], turn: [number, number, number] = [0, 0, 0]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...scale)))
  const c = new THREE.Color(color)
  const colors = new Float32Array(g.attributes.position!.count * 3)
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.deleteAttribute('uv')
  return g
}
const ball = (w = 14, h = 10) => new THREE.SphereGeometry(1, w, h)

/** An Adélie penguin, about a metre high, looking north (-z). */
function bodyParts() {
  return [
    part(ball(), BLACK, [0, 0.5, 0.03], [0.27, 0.42, 0.25]),
    part(ball(), WHITE, [0, 0.47, -0.05], [0.225, 0.37, 0.215]),
    part(ball(), BLACK, [0, 0.93, -0.02], [0.17, 0.17, 0.18]),
    part(ball(10, 8), BLACK, [0, 0.8, 0], [0.17, 0.14, 0.17]),
    part(ball(8, 6), WHITE, [0.125, 0.97, -0.1], [0.045, 0.05, 0.05]),
    part(ball(8, 6), WHITE, [-0.125, 0.97, -0.1], [0.045, 0.05, 0.05]),
    part(ball(6, 5), BLACK, [0.145, 0.97, -0.125], [0.028, 0.03, 0.03]),
    part(ball(6, 5), BLACK, [-0.145, 0.97, -0.125], [0.028, 0.03, 0.03]),
    part(new THREE.ConeGeometry(0.05, 0.16, 6), '#8a3d2b', [0, 0.91, -0.25], [1, 1, 1], [-Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.1, 0.3, 5), BLACK, [0, 0.16, 0.25], [1, 1, 0.5], [2.3, 0, 0]),
  ]
}
const flipper = (side: number) => part(ball(8, 6), BLACK, [side * 0.03, -0.2, 0], [0.035, 0.24, 0.09])
const foot = () => part(ball(8, 5), ORANGE, [0, 0.03, -0.06], [0.085, 0.035, 0.15])

/** All in one piece, for the many who only pass by. */
export function crowdGeometry() {
  const parts = bodyParts()
  for (const side of [-1, 1]) parts.push(flipper(side).rotateZ(side * 0.2).translate(side * 0.26, 0.72, 0), foot().translate(side * 0.11, 0, 0))
  return mergeGeometries(parts)
}

export class Penguin {
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private wings: THREE.Mesh[] = []
  private feet: THREE.Mesh[] = []
  private lie = 0
  stride = 0

  constructor(material: THREE.Material) {
    const mesh = (g: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(g, material)
      m.castShadow = true
      return m
    }
    this.body.add(mesh(mergeGeometries(bodyParts())))
    for (const side of [-1, 1]) {
      const wing = mesh(flipper(side))
      wing.position.set(side * 0.26, 0.72, 0)
      this.wings.push(wing)
      this.body.add(wing)
      const f = mesh(foot())
      f.position.x = side * 0.11
      this.feet.push(f)
      this.body.add(f)
    }
    this.root.add(this.body)
  }

  pose(p: { speed: number; down: boolean; stunned: boolean; lost: number }, time: number, dt: number) {
    this.lie += ((p.down ? 1 : 0) - this.lie) * Math.min(1, dt * 9)
    if (!p.down) this.stride += p.speed * dt * 3.1
    const s = Math.sin(this.stride)
    const going = Math.min(1, p.speed / 2) * (1 - this.lie)
    this.body.rotation.set(-this.lie * 1.42, 0, s * 0.13 * going + (p.stunned ? Math.sin(time * 22) * 0.12 : 0))
    this.body.position.set(0, this.lie * 0.26 + Math.abs(Math.cos(this.stride)) * 0.05 * going, this.lie * 0.45)
    // Standing or lost, it looks around.
    this.body.rotation.y = (1 - this.lie) * Math.sin(time * 0.8) * (p.speed < 0.2 ? 0.5 : p.lost * 0.35)
    this.wings.forEach((w, i) => {
      const side = i ? 1 : -1
      w.rotation.set(this.lie * 0.5, 0, side * (0.2 + going * 0.25 + this.lie * 0.6 + s * side * 0.12 * going + (p.stunned ? 0.8 : 0)))
    })
    this.feet.forEach((f, i) => {
      const lift = Math.max(0, i ? s : -s) * going
      f.position.y = lift * 0.1
      f.position.z = (i ? Math.cos(this.stride) : -Math.cos(this.stride)) * 0.1 * going
      f.rotation.x = this.lie * 1.2
    })
  }
}
