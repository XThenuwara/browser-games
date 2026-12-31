import * as THREE from 'three'
import type { SoulId, SoulState } from '../rules/souls'
import { crackTexture } from './debris'
import { crowdGeometry } from './penguin'

export type SoulModel = {
  root: THREE.Group
  /** Height above the snow. */
  lift: number
  move: (state: SoulState, time: number, dt: number) => void
  /** Walks up at the end: t from 0 to 1, where 1 is there. */
  arrive: (t: number, time: number) => void
  /** How far the ice is broken, 0 to 1. */
  crack?: (t: number) => void
}

const paint = (color: string) => new THREE.MeshLambertMaterial({ color })
const ball = (color: string, at: [number, number, number], size: [number, number, number]) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), paint(color))
  m.position.set(...at)
  m.scale.set(...size)
  m.castShadow = true
  return m
}

function seal() {
  const g = new THREE.Group()
  g.add(
    ball('#8d97a3', [0, 0.3, 0.1], [0.36, 0.32, 0.85]), ball('#a3adb8', [0, 0.52, -0.68], [0.25, 0.24, 0.27]), ball('#d3d8dd', [0, 0.46, -0.9], [0.14, 0.11, 0.1]),
    ball('#12161c', [0.12, 0.6, -0.86], [0.045, 0.05, 0.04]), ball('#12161c', [-0.12, 0.6, -0.86], [0.045, 0.05, 0.04]), ball('#12161c', [0, 0.5, -1], [0.04, 0.03, 0.03]),
    ball('#7c8692', [0.38, 0.12, -0.2], [0.24, 0.05, 0.12]), ball('#7c8692', [-0.38, 0.12, -0.2], [0.24, 0.05, 0.12]), ball('#7c8692', [0, 0.18, 0.98], [0.26, 0.06, 0.2]),
  )
  return g
}

function flying(back: string, head: string, wings: string, mark: string) {
  const g = new THREE.Group()
  const wing = (side: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(side * 0.13, 0.42, 0)
    pivot.add(ball(wings, [side * 0.38, 0, 0.05], [0.42, 0.03, 0.15]), ball(mark, [side * 0.6, 0.012, 0.05], [0.09, 0.026, 0.1]))
    g.add(pivot)
    return pivot
  }
  g.add(ball(back, [0, 0.35, 0], [0.18, 0.17, 0.34]), ball(head, [0, 0.53, -0.27], [0.11, 0.11, 0.13]), ball('#1c1a1a', [0, 0.51, -0.41], [0.035, 0.035, 0.08]), ball(wings, [0, 0.36, 0.38], [0.1, 0.03, 0.17]))
  return { g, wings: [wing(-1), wing(1)] }
}

export function makeSoul(id: SoulId, solid: THREE.Material): SoulModel {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  let since = 0
  const model: SoulModel = { root, lift: 0, move: () => {}, arrive: () => {} }

  if (id === 'seal') {
    body.add(seal())
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.1, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a9cbe2' }))
    hole.position.set(0, 0.09, -1.9)
    root.add(hole)
    const cracks = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: crackTexture(), color: '#0f3d5e', transparent: true, depthWrite: false }))
    cracks.position.set(0, 0.12, -1.9)
    root.add(cracks)
    model.crack = (t) => {
      cracks.visible = t > 0 && t < 1
      cracks.scale.setScalar(0.2 + t * 0.8)
    }
    model.move = (state, time, dt) => {
      if (state === 'helped') since += dt
      hole.material.color.set(since ? '#0c2c45' : '#a9cbe2')
      const t = Math.min(1, since / 2.4)
      body.position.set(0, -Math.max(0, t - 0.6) * 4, -t * 1.9)
      body.rotation.set(-Math.max(0, t - 0.5) * 1.2, Math.sin(time * 0.7) * 0.2 * (1 - t), 0)
      body.visible = t < 1
    }
    model.arrive = (t, time) => {
      hole.visible = false
      body.visible = true
      body.position.set(0, Math.abs(Math.sin(time * 5)) * 0.1 * (t < 1 ? 1 : 0), 0)
      body.rotation.set(0, 0, 0)
    }
    return model
  }

  if (id === 'skua' || id === 'petrel') {
    const white = id === 'petrel'
    const flyer = white ? flying('#fbfcff', '#ffffff', '#e4ebf5', '#cfdbea') : flying('#6d5442', '#7b604c', '#5b4636', '#e6ddd0')
    body.add(flyer.g)
    // The slab that holds the petrel down.
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.6), paint('#a9d3ec'))
    slab.position.set(0.62, 0.34, 0.12)
    slab.rotation.z = -0.35
    slab.castShadow = slab.visible = white
    root.add(slab)
    const flap = (a: number, b: number) => {
      flyer.wings[0]!.rotation.z = -a
      flyer.wings[1]!.rotation.z = b
    }
    model.move = (state, time, dt) => {
      if (state === 'helped') since += dt
      const t = Math.max(0, since - 2)
      if (white) {
        const push = Math.min(1, since / 1.2)
        slab.position.x = 0.62 + push * 1.6
        slab.rotation.z = -0.35 - push * 1.2
        slab.position.y = 0.34 - push * 0.2
      }
      model.lift = t * 2.4
      body.position.set(Math.sin(t * 0.7) * t * 1.5, 0, -t * 3)
      body.visible = t < 14
      if (t) flap(Math.sin(time * 9) * 0.6, Math.sin(time * 9) * 0.6)
      else flap(-0.9, -0.35 + Math.sin(time * 6) * 0.08)
    }
    model.arrive = (t, time) => {
      slab.visible = false
      model.lift = 0
      body.visible = true
      body.position.set(0, (1 - t) * 6, 0)
      if (t < 1) flap(Math.sin(time * 9) * 0.6, Math.sin(time * 9) * 0.6)
      else flap(-1.1, -1.1)
    }
    return model
  }

  const small = id === 'chick'
  // Chicks are grey all over, so this one does not share the colours of the others.
  const look = small ? new THREE.MeshLambertMaterial({ vertexColors: true, color: '#c9ccd4', emissive: '#3a3d45' }) : solid
  const bird = new THREE.Mesh(crowdGeometry(), look)
  bird.castShadow = true
  bird.scale.setScalar(small ? 0.6 : id === 'old' ? 0.95 : 1)
  body.add(bird)
  const catchOfIt = new THREE.Group()
  if (id !== 'chick') {
    catchOfIt.add(ball('#f0925a', [0, 0.1, 0], [0.32, 0.09, 0.14]), ball('#d9773f', [0.36, 0.1, 0], [0.1, 0.03, 0.13]))
    catchOfIt.position.set(1, 0.05, -0.5)
    root.add(catchOfIt)
  }
  const rope = new THREE.Group()
  if (id === 'rope') {
    for (const [y, tilt] of [[0.3, 0.2], [0.48, -0.25], [0.62, 0.1]] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.03, 6, 18).rotateX(Math.PI / 2 + tilt), paint('#2f7f8c'))
      ring.position.y = y
      rope.add(ring)
    }
    root.add(rope)
  }
  // The chick runs back to the camp; the others get up and follow the trail for a while.
  const homeward = small ? 1 : -1
  const lies = id === 'walker' ? 1.35 : id === 'old' ? 0.5 : 0
  model.move = (state, time, dt) => {
    if (state === 'helped') since += dt
    const t = Math.max(0, since - 2.6)
    const up = Math.min(1, since / 2)
    catchOfIt.visible = state === 'waiting' || state === 'passed' || (state === 'helped' && id !== 'old')
    rope.visible = !since
    body.rotation.set(-lies * (1 - up), t && homeward > 0 ? Math.PI : Math.sin(time * (small ? 1.6 : 0.7)) * 0.5 * (lies ? 0.15 : 1), t ? Math.sin(time * 11) * 0.13 : id === 'rope' && !since ? Math.sin(time * 7) * 0.07 : 0)
    body.position.set(0, lies * 0.16 * (1 - up), homeward * Math.min(t, 40) * (small ? 2.6 : 1.1))
    model.lift = 0
    body.visible = t < 40
  }
  model.arrive = (t, time) => {
    catchOfIt.visible = false
    rope.visible = false
    body.visible = true
    body.position.set(0, 0, 0)
    body.rotation.set(0, 0, t < 1 ? Math.sin(time * 9) * 0.13 : 0)
  }
  return model
}
