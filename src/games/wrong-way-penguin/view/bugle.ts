import * as THREE from 'three'

/** Bugle: small, plum-coloured, pear-shaped, with a straw crest, a striped scarf and a dented brass horn. */
export class Bugle {
  readonly root = new THREE.Group()
  private body = new THREE.Group()
  private horn = new THREE.Group()
  private crest = new THREE.Group()
  private wings: THREE.Object3D[] = []
  private feet: THREE.Object3D[] = []
  private stride = 0
  private waves: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[] = []

  constructor() {
    const paint = (color: string) => new THREE.MeshLambertMaterial({ color })
    const plum = paint('#6b3f73')
    const cream = paint('#f3dcc0')
    const straw = paint('#f6c945')
    const brass = new THREE.MeshPhongMaterial({ color: '#d79a2b', specular: '#fff0c0', shininess: 90 })
    const dark = paint('#1d1622')
    const ball = (m: THREE.Material, at: [number, number, number], size: [number, number, number], to: THREE.Object3D = this.body) => {
      const b = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m)
      b.position.set(...at)
      b.scale.set(...size)
      b.castShadow = true
      to.add(b)
      return b
    }
    ball(plum, [0, 0.33, 0.02], [0.33, 0.33, 0.3])
    ball(plum, [0, 0.66, 0], [0.23, 0.25, 0.22])
    ball(cream, [0, 0.31, -0.09], [0.25, 0.26, 0.23])
    ball(cream, [0, 0.67, -0.1], [0.17, 0.15, 0.14])
    for (const side of [-1, 1]) {
      ball(paint('#ffffff'), [side * 0.085, 0.74, -0.2], [0.062, 0.075, 0.04])
      ball(dark, [side * 0.075, 0.74, -0.237], [0.026, 0.034, 0.015])
      const wing = new THREE.Group()
      wing.position.set(side * 0.27, 0.5, 0)
      ball(plum, [side * 0.04, -0.13, 0], [0.05, 0.18, 0.11], wing)
      this.wings.push(wing)
      this.feet.push(ball(paint('#e8743b'), [side * 0.13, 0.03, -0.08], [0.1, 0.035, 0.15]))
      this.body.add(wing)
    }
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.13, 4).rotateX(-Math.PI / 2), paint('#3f2a45'))
    beak.position.set(0, 0.65, -0.27)
    this.body.add(beak)
    // The crest sweeps back over both sides of the head.
    for (let i = 0; i < 7; i++) {
      const side = i / 3 - 1
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.38, 5), straw)
      plume.position.set(side * 0.13, 0.12 - Math.abs(side) * 0.04, 0.05)
      plume.rotation.set(0.95, 0, -side * 0.95)
      this.crest.add(plume)
    }
    this.crest.position.y = 0.84
    this.body.add(this.crest)
    for (let i = 0; i < 3; i++) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.045, 8, 20).rotateX(Math.PI / 2), paint(i % 2 ? '#f7f1e3' : '#1f9c91'))
      wrap.position.y = 0.46 + i * 0.045
      this.body.add(wrap)
    }
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.04), paint('#1f9c91'))
    tail.position.set(0.12, 0.34, 0.26)
    this.body.add(tail)

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.34, 9).rotateX(-Math.PI / 2), brass)
    tube.position.z = -0.17
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 18).rotateY(Math.PI / 2), brass)
    loop.position.set(0, -0.06, -0.14)
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.17, 0.2, 14, 1, true).rotateX(Math.PI / 2).scale(1, 0.92, 1), brass)
    brass.side = THREE.DoubleSide
    bell.position.z = -0.42
    this.horn.add(tube, loop, bell)
    this.body.add(this.horn)
    for (let i = 0; i < 3; i++) {
      const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 28), new THREE.MeshBasicMaterial({ color: '#ffd88a', transparent: true, depthWrite: false }))
      this.waves.push(wave)
      this.root.add(wave)
    }
    this.root.add(this.body)
  }

  /** blowing: seconds since the horn was raised, or a negative number. */
  pose(speed: number, down: boolean, blowing: number, time: number, dt: number) {
    this.stride += speed * dt * 4.2
    const go = Math.min(1, speed / 2) * (down ? 0 : 1)
    const s = Math.sin(this.stride)
    const blow = blowing >= 0 && blowing < 1.1 ? Math.sin(Math.min(1, blowing * 4) * (Math.PI / 2)) : 0
    this.body.rotation.set(down ? -1.35 : blow * 0.3, 0, s * 0.17 * go)
    this.body.position.y = (down ? 0.25 : 0) + Math.abs(Math.cos(this.stride)) * 0.1 * go + (go ? 0 : Math.abs(Math.sin(time * 2.2)) * 0.02)
    this.body.scale.set(1 + blow * 0.12, 1 - blow * 0.06, 1 + blow * 0.12)
    this.crest.rotation.x = blow * -0.9 + s * 0.08
    // Carried at the side, up to the beak to blow.
    this.horn.position.set(0.3 * (1 - blow), 0.36 + blow * 0.29, -0.12 - blow * 0.2)
    this.horn.rotation.x = -0.7 * (1 - blow) + blow * 0.25 + Math.sin(time * 60) * 0.03 * blow
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.25 + go * 0.4 + blow * 0.9 + s * 0.1)))
    this.feet.forEach((f, i) => (f.position.y = 0.03 + Math.max(0, i ? s : -s) * 0.1 * go))
    this.waves.forEach((w, i) => {
      const t = blowing - i * 0.16
      w.visible = t > 0 && t < 1.1
      w.position.set(0, 0.85, -0.8 - t * 3.4)
      w.scale.setScalar(0.18 + t * 1.5)
      w.material.opacity = Math.max(0, 0.8 - t * 0.75)
    })
  }
}
