import * as THREE from 'three'
import { ground, LAKE, land, onLake, slopeAt, smooth, FORKS, lane, laneHeading, trail, type Route } from '../rules/land'
import { isPlated, THIN } from '../rules/plates'
import { BREAK, BRIDGE, brokenTo, DROPS, PEOPLE, random, TREK, zoneAt } from '../rules/track'
import { forkAt, REST, SHORE, STAMPS, type World } from '../rules/world'
import { Bugle } from './bugle'
import { Debris } from './debris'
import { Floes, FREEBOARD } from './floes'
import { Mirror } from './mirror'
import { makePeaks } from './peaks'
import { crowdGeometry, Penguin } from './penguin'
import { Sky } from './sky'
import { Snowfield } from './snowfield'
import { makeSoul, type SoulModel } from './souls'

const HAZE = new THREE.Color('#f0dccb')
/** The sea lies this much below the ice of the crossing. */
const SEA = -0.55
const PRINTS = 320
const FLAKES = 1100
const WALKERS = 18
const COLONY = 110

/** The first scene: level ice that falls off into the sea in the west and rises to the camp in the east. */
const shoreland = (e: number, n: number) => 0.3 * Math.sin(e * 0.045 + 1) * Math.cos(n * 0.052) + smooth(62, 96, e) * (5 + 3 * Math.sin(n * 0.05)) - smooth(SHORE - 1, SHORE + 7, -e) * 6 + smooth(70, 220, n) * 5 * (0.5 + 0.5 * Math.sin(e * 0.03)) * smooth(-70, -30, e)

/** This far along the trail Bugle joins. */
export const BUGLE = 16

/** Draws the world. Reads the rules, never changes them. */
export class Stage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(52, 1, 0.2, 4500)
  private fog = new THREE.Fog(HAZE.clone(), 120, 460)
  private sun = new THREE.DirectionalLight('#ffd9ae', 2.6)
  private sphere = new THREE.HemisphereLight('#bcd6f2', '#dfe6f2', 1.75)
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true })
  private penguin = new Penguin(this.solid)
  private field = new Snowfield()
  private lake = new Mirror(230, 250, false)
  private sea = new Mirror(300, 620, true)
  private floes = new Floes()
  private debris = new Debris()
  private bugle = new Bugle()
  private buglePlace = new THREE.Vector3()
  private blowing = -1
  private rang = 0
  private shake = 0
  /** What a frame has been taking lately, in seconds. */
  private slow = 1 / 60
  /** How far the slope has broken away in the picture. */
  private front = 0
  /** What stands on the slope and goes down with it. */
  private loose: { it: THREE.Object3D; e: number; n: number; y: number; fall: number }[] = []
  private mountains: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private sky = new Sky()
  private peaks = makePeaks()
  private falling: THREE.Object3D[] = []
  private marks: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = []
  private crossing = new THREE.Group()
  private trek = new THREE.Group()
  private crowd: THREE.InstancedMesh
  private fish: THREE.Object3D[] = []
  private souls: SoulModel[] = []
  /** 0 to 1: how far the last light has changed, to dawn or to night. */
  private dusk = 0
  private prints: THREE.InstancedMesh
  private printed = 0
  private lastPrint = new THREE.Vector3()
  private snow: THREE.Points
  private flakes = new Float32Array(FLAKES * 3)
  private look = new THREE.Vector3()
  private track: World['track'] | null = null
  private scenery = ''
  private storm = 0
  private cut = true
  private watch: ResizeObserver
  private calm = matchMedia('(prefers-reduced-motion: reduce)')
  private host: HTMLElement
  private dummy = new THREE.Object3D()

  constructor(host: HTMLElement) {
    this.host = host
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    this.renderer.shadowMap.enabled = true
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    host.append(this.renderer.domElement)
    this.scene.fog = this.fog

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 })
    this.sun.shadow.normalBias = 0.04
    this.scene.add(this.sun, this.sun.target, this.sphere)

    this.scene.add(this.sky.mesh)
    this.mountains = makeMountains()
    this.crowd = new THREE.InstancedMesh(crowdGeometry(), this.solid, WALKERS + COLONY)
    this.crowd.frustumCulled = false
    this.crowd.castShadow = true
    this.prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.12, 7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8fa9c6', transparent: true, opacity: 0.75, depthWrite: false }), PRINTS)
    this.prints.count = 0
    this.prints.frustumCulled = false

    const rnd = random(5)
    for (let i = 0; i < this.flakes.length; i++) this.flakes[i] = rnd() * 40
    const points = new THREE.BufferGeometry()
    points.setAttribute('position', new THREE.BufferAttribute(this.flakes, 3))
    this.snow = new THREE.Points(points, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }))
    this.snow.frustumCulled = false

    this.buildCrossing()
    this.lake.mesh.position.set(trail(290), LAKE, -290)
    this.sea.mesh.position.set(-SHORE - 150, SEA, -40)
    this.scene.add(this.field.root, this.lake.mesh, this.sea.mesh, this.floes.root, this.debris.mesh, this.bugle.root, this.peaks, this.mountains, this.crossing, this.trek, this.prints, this.snow, this.penguin.root)
    this.watch = new ResizeObserver(() => this.resize())
    this.watch.observe(host)
    this.resize()
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    // A tall phone would otherwise see a slit of ice and neither sea nor camp.
    this.camera.fov = w < h ? 68 : 52
    this.camera.updateProjectionMatrix()
  }

  private height(e: number, n: number) {
    return this.scenery === 'trek' ? ground(e, n) + (isPlated(e, n) ? FREEBOARD : 0) : shoreland(e, n)
  }

  /** The land as it is drawn: without the lake on top, and with the hole where the slope was. */
  private surface = (e: number, n: number) => {
    if (this.scenery !== 'trek') return shoreland(e, n)
    const y = land(e, n)
    if (!this.front || n < BREAK.from - 8 || n > BREAK.to + 8) return y
    const jagged = 2 * Math.sin(e * 0.7) + 1.4 * Math.sin(e * 1.9)
    const inside = Math.min(brokenTo(this.front, e, n) - 1 + jagged - n, n - (BREAK.from - 3) + jagged)
    return y - smooth(0, 4, inside) * (17 + 5 * Math.sin(e * 0.5) * Math.cos(n * 0.6))
  }

  private buildCrossing() {
    const ice = new THREE.MeshLambertMaterial({ color: '#dcebf7', flatShading: true })
    const rock = new THREE.MeshLambertMaterial({ color: '#6d5f5a', flatShading: true })
    const block = new THREE.DodecahedronGeometry(1)
    const rnd = random(11)
    const put = (material: THREE.Material, e: number, n: number, s: [number, number, number]) => {
      const m = new THREE.Mesh(block, material)
      m.position.set(e, Math.max(SEA, this.height(e, n)), -n)
      m.scale.set(...s)
      m.rotation.y = rnd() * 6
      this.crossing.add(m)
    }
    // The broken edge of the ice, floes behind it, and the stones the camp nests on.
    for (let n = -110; n < 230; n += 3.4) put(ice, -SHORE - 2.5 - rnd() * 2, n, [2.6 + rnd() * 1.5, 0.9 + rnd() * 1, 2.6])
    for (let i = 0; i < 34; i++) put(ice, -SHORE - 14 - rnd() * 110, -80 + rnd() * 290, [2 + rnd() * 7, 0.9 + rnd() * (i % 6 ? 0.8 : 8), 2 + rnd() * 6])
    for (let i = 0; i < 60; i++) put(rock, SHORE + 6 + rnd() * 34, -30 + rnd() * 110, [0.5 + rnd() * 2, 0.3 + rnd() * (i % 9 ? 0.6 : 3), 0.5 + rnd() * 2])
  }

  private buildTrek(track: World['track']) {
    this.trek.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    this.trek.clear()
    this.fish = []
    this.souls = []
    this.loose = []
    const loosen = (it: THREE.Object3D, e: number, n: number) => {
      if (n > BREAK.from - 4 && n < BREAK.to) this.loose.push({ it, e, n, y: it.position.y, fall: 0 })
    }
    const ice = new THREE.MeshLambertMaterial({ color: '#d3e6f5', flatShading: true })
    const rock = new THREE.MeshLambertMaterial({ color: '#75727c', flatShading: true })
    const rnd = random(23)
    const lump = (e: number, n: number, r: number, tall: number) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), n > 590 && rnd() < 0.7 ? rock : ice)
      m.position.set(e, this.height(e, n) + r * 0.1, -n)
      m.scale.y = tall
      m.rotation.set(rnd() * 0.3, rnd() * 6, rnd() * 0.3)
      m.castShadow = true
      m.receiveShadow = true
      this.trek.add(m)
      loosen(m, e, n)
    }
    for (const r of track.ridges) lump(r.e, r.n, r.r * 1.08, 0.75 + rnd() * 0.5)
    // Far out, a few lonely blocks. They make the emptiness look as large as it is.
    for (let i = 0; i < 16; i++) lump((i % 2 ? 1 : -1) * (90 + rnd() * 190), i * 62 + rnd() * 40, 3 + rnd() * 6, 0.5 + rnd() * 0.6)
    this.trek.add(this.trailMesh([], -30, TREK - 40), this.trailMesh(['ridge'], 104, 480), this.trailMesh(['gorge'], 512, 784))
    const pole = new THREE.MeshLambertMaterial({ color: '#7a5a3a' })
    // Every way has flags of its own colour.
    const flags: { way: Route[]; from: number; to: number; color: string }[] = [
      { way: [], from: 12, to: TREK - 30, color: '#d8432f' },
      { way: ['ridge'], from: 122, to: 466, color: '#3a5fd0' },
      { way: ['gorge'], from: 530, to: 770, color: '#f0b429' },
    ]
    for (const { way, from, to, color } of flags) {
      const cloths = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })
      for (let n = from; n < to; n += way.length ? 26 : 38) {
        if (!way.length && n > THIN.from - 3 && n < THIN.to) continue
        const e = lane(n, way) + (way[0] === 'ridge' ? 4.4 : 2.2)
        const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), pole)
        stick.position.set(e, this.height(e, n) + 1, -n)
        stick.castShadow = true
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), cloths)
        flag.position.set(e + 0.32, this.height(e, n) + 1.88, -n)
        flag.rotation.y = -0.4
        this.trek.add(stick, flag)
        loosen(stick, e, n)
        loosen(flag, e, n)
      }
    }
    for (const f of FORKS) this.trek.add(this.signpost(f.n, f.left === 'gorge' ? '#f0b429' : '#d8432f', f.right === 'ridge' ? '#3a5fd0' : '#d8432f'))
    this.hangIce(track)

    for (const c of track.cracks) this.trek.add(this.crackMesh(c.n, c.middle - c.reach, c.bridge - BRIDGE, c.wide, rnd), this.crackMesh(c.n, c.bridge + BRIDGE, c.middle + c.reach, c.wide, rnd))
    for (const s of track.souls) {
      const model = makeSoul(s.id, this.solid)
      model.root.position.set(s.e, this.height(s.e, s.n), -s.n)
      this.trek.add(model.root)
      this.souls.push(model)
    }

    const silver = new THREE.MeshLambertMaterial({ color: '#ff9d5c', emissive: '#a63d10', emissiveIntensity: 0.55 })
    for (const f of track.fish) {
      const g = new THREE.Group()
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 7).scale(1.5, 0.75, 0.45), silver)
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.34, 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.35).translate(0.55, 0, 0), silver)
      body.castShadow = true
      g.add(body, tail)
      g.position.set(f.e, this.height(f.e, f.n) + 0.6, -f.n)
      this.trek.add(g)
      this.fish.push(g)
      loosen(g, f.e, f.n)
    }

    // Two people who keep to their rule and do not move.
    const cloth = (color: string) => new THREE.MeshLambertMaterial({ color })
    for (const [e, coat] of ([[-8, '#c8402f'], [-10, '#c8402f']] as const).map(([at, red]) => [at + trail(PEOPLE), red] as const)) {
      const y = this.height(e, PEOPLE)
      const add = (g: THREE.BufferGeometry, color: string, at: number, side = 0) => {
        const m = new THREE.Mesh(g, cloth(color))
        m.position.set(e + side, y + at, -PEOPLE)
        m.castShadow = true
        this.trek.add(m)
      }
      add(new THREE.CapsuleGeometry(0.34, 0.6, 4, 10), coat, 1.25)
      add(new THREE.SphereGeometry(0.25, 12, 9), '#2b3442', 2.02)
      for (const s of [-0.17, 0.17]) add(new THREE.CylinderGeometry(0.14, 0.16, 0.8, 8), '#26303d', 0.4, s)
    }
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2, 2.3, 4), cloth('#e2a93b'))
    const camp = trail(PEOPLE) - 14.5
    tent.position.set(camp, this.height(camp, PEOPLE + 4) + 1.1, -PEOPLE - 4)
    tent.castShadow = true
    this.trek.add(tent)
  }

  /** Two boards at a fork, each in the colour of the flags it points to. */
  private signpost(n: number, left: string, right: string) {
    const g = new THREE.Group()
    const wood = new THREE.MeshLambertMaterial({ color: '#7a5a3a' })
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.1, 6), wood)
    post.position.y = 1.5
    g.add(post)
    for (const [side, color, y] of [[-1, left, 2.65], [1, right, 2.05]] as const) {
      const shape = new THREE.Shape([[0, -0.24], [1.35, -0.24], [1.75, 0], [1.35, 0.24], [0, 0.24]].map(([x, h]) => new THREE.Vector2(x! * side, h!)))
      const board = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }))
      board.position.set(-0.12 * side, y, 0.06)
      board.rotation.y = side * 0.25
      g.add(board)
    }
    for (const m of g.children) m.castShadow = true
    g.position.set(trail(n), this.height(trail(n), n + 7), -n - 7)
    return g
  }

  /** The loose ice of the gorge, with a shadow on the floor where each piece will land. */
  private hangIce(track: World['track']) {
    this.falling = []
    this.marks = []
    const ice = new THREE.MeshLambertMaterial({ color: '#8cc6ea', emissive: '#1d4f7a', emissiveIntensity: 0.35, flatShading: true })
    track.drops.forEach((d, i) => {
      const it = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.4 + (i % 3) * 0.7, 6).rotateX(Math.PI), ice)
      it.castShadow = true
      const mark = new THREE.Mesh(new THREE.CircleGeometry(DROPS.reach, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0c2f4d', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
      const y = this.height(d.e, d.n)
      it.position.set(d.e, y, -d.n)
      mark.position.set(d.e, y + 0.12, -d.n)
      mark.rotation.x = Math.atan(slopeAt(d.e, d.n, 0))
      this.falling.push(it)
      this.marks.push(mark)
      this.trek.add(it, mark)
    })
  }

  private dropIce(w: World) {
    w.track.drops.forEach((d, i) => {
      const age = w.drops.get(i)
      const [it, mark] = [this.falling[i]!, this.marks[i]!]
      const t = Math.min(1, (age ?? 0) / DROPS.time)
      const y = this.height(d.e, d.n)
      const down = t >= 1
      it.visible = age === undefined ? Math.abs(d.n - w.n) < 90 : true
      // Half buried once it is down.
      it.position.y = down ? y - 0.6 : y + 1.6 + 21 * (1 - t * t)
      it.rotation.z = down ? 0.5 + (i % 5) * 0.2 : age === undefined ? 0 : Math.sin(t * 30) * 0.05
      it.scale.setScalar(down ? 0.55 : 1)
      mark.visible = age !== undefined && !down
      mark.scale.setScalar(0.35 + t * 0.65)
      mark.material.opacity = 0.25 + t * 0.5
      if (down && it.userData.down === false) {
        this.debris.burst(new THREE.Vector3(d.e, y + 0.2, -d.n), 15, 1.1, 4.2, 0.5, '#a9d9f5')
        this.shake = Math.max(this.shake, 0.5)
      }
      it.userData.down = down
    })
  }

  /** Snow trodden flat: a faint blue band that fades out before the pass. */
  private trailMesh(way: Route[], from: number, to: number) {
    const at: number[] = []
    const colors: number[] = []
    const index: number[] = []
    let i = 0
    const main = !way.length
    for (let n = from; n <= to; n += 3) {
      const a = laneHeading(n, way)
      for (const side of [-0.9, 0.9]) {
        const e = lane(n, way) + Math.cos(a) * side
        const north = n - Math.sin(a) * side
        at.push(e, this.height(e, north) + 0.05, -north)
        colors.push(0.55, 0.68, 0.84, 0.42 * Math.min(1, (n - from) / 20, (to - n) / (main ? 160 : 20)) * (main ? (1 - smooth(176, 190, n) * (1 - smooth(394, 408, n))) * (1 - smooth(585, 599, n) * (1 - smooth(700, 712, n))) : 1))
      }
      if (i) index.push(i - 2, i - 1, i, i - 1, i + 1, i)
      i += 2
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
    g.setIndex(index)
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  }

  /** Not a real gap: a jagged dark band with a paler far wall, which looks like one from behind the penguin. */
  private crackMesh(n: number, from: number, to: number, wide: boolean, rnd: () => number) {
    const at: number[] = []
    const colors: number[] = []
    const half = wide ? 1.7 : 0.75
    const lines = [half, half * 0.25, -half]
    const tint = ['#5f9cc9', '#123a5c', '#071c30'].map((c) => new THREE.Color(c))
    const steps = Math.max(2, Math.ceil((to - from) / 1.4))
    const rows = Array.from({ length: steps + 1 }, (_, i) => {
      const e = from + ((to - from) * i) / steps
      const tip = i === 0 || i === steps ? 0.25 : 1
      const shift = (rnd() - 0.5) * 0.7
      return lines.map((l) => [e, this.height(e, n + l) + 0.07, -(n + shift + l * tip * (0.85 + rnd() * 0.3))])
    })
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < 2; k++) {
        for (const [r, l] of [[i, k], [i, k + 1], [i + 1, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]] as const) {
          at.push(...rows[r]![l]!)
          colors.push(...tint[l]!.toArray())
        }
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  }

  private moveCrowd(time: number) {
    const d = this.dummy
    const rnd = random(3)
    for (let i = 0; i < WALKERS + COLONY; i++) {
      const a = rnd()
      const b = rnd()
      if (i < WALKERS) {
        // Two lines, one to the water and one back from it.
        const west = i % 2 === 0
        const way = ((a * 12 + i * 8 + time * 1.5) % 140) - 70
        const e = west ? -way : way
        const n = (west ? 7 : 10.5) + b * 0.8
        d.position.set(e, this.height(e, n), -n)
        d.rotation.set(0, west ? Math.PI / 2 : -Math.PI / 2, Math.sin(time * 5 + i) * 0.12)
      } else {
        const e = SHORE + 3 + a * 34
        const n = -24 + b * 100
        d.position.set(e, this.height(e, n), -n)
        d.rotation.set(0, a * 40 + Math.sin(time * 0.5 + i) * 0.5, Math.sin(time * 2 + i * 3) * 0.04)
      }
      d.scale.setScalar(i < WALKERS ? 1 : 1.5)
      d.updateMatrix()
      this.crowd.setMatrixAt(i, d.matrix)
    }
    this.crowd.instanceMatrix.needsUpdate = true
  }

  private leavePrint(w: World, at: THREE.Vector3) {
    const apart = w.sliding ? 0.3 : 0.55
    if (at.distanceToSquared(this.lastPrint) < apart * apart) return
    this.lastPrint.copy(at)
    // Bare ice takes no prints.
    if (this.scenery === 'trek' && onLake(w.e, w.n)) return
    const side = w.sliding ? 0 : this.printed % 2 ? 0.13 : -0.13
    const d = this.dummy
    d.position.set(at.x + Math.cos(w.heading) * side, at.y + 0.07, at.z + Math.sin(w.heading) * side)
    d.rotation.set(0, -w.heading, 0)
    d.scale.set(w.sliding ? 2.1 : 0.8, 1, w.sliding ? 2 : 1.25)
    d.updateMatrix()
    this.prints.setMatrixAt(this.printed % PRINTS, d.matrix)
    this.prints.instanceMatrix.needsUpdate = true
    this.printed++
    this.prints.count = Math.min(PRINTS, this.printed)
  }

  /** The next frame starts from its own view instead of gliding there. */
  jump() {
    this.cut = true
  }

  /** A computer that cannot keep up gets fewer pixels, not fewer frames. */
  private ease(dt: number) {
    this.slow = this.slow * 0.97 + dt * 0.03
    const ratio = this.renderer.getPixelRatio()
    if (this.slow < 0.024 || ratio <= 0.75) return
    this.slow = 1 / 60
    this.renderer.setPixelRatio(Math.max(0.75, ratio * 0.8))
  }

  draw(w: World, time: number, dt: number) {
    this.ease(dt)
    const last = w.ending === 'kind' || w.ending === 'cold'
    const onTrek = w.phase === 'trek' || last || w.ending === 'snow'
    const scenery = onTrek ? 'trek' : 'crossing'
    if (scenery !== this.scenery || w.track !== this.track) {
      this.scenery = scenery
      if (onTrek) this.buildTrek(w.track)
      this.track = w.track
      this.printed = 0
      this.prints.count = 0
      this.crossing.visible = this.crowd.visible = !onTrek
      if (!onTrek && !this.crowd.parent) this.scene.add(this.crowd)
      this.trek.visible = onTrek
      this.cut = true
    }
    const y = this.height(w.e, w.n)
    const me = this.penguin.root.position.set(w.e, y, -w.n)
    this.penguin.root.rotation.y = -w.heading
    this.penguin.root.rotation.x = onTrek ? Math.atan(slopeAt(w.e, w.n, w.heading)) * (w.sliding ? 1 : 0.2) : 0
    this.penguin.pose({ speed: w.speed, down: w.sliding || w.ending === 'snow' || (last && w.since > REST + (w.ending === 'kind' ? 9 : 5)), stunned: w.stun > 0, lost: w.daze }, time, dt)
    if (w.speed > 0.3) this.leavePrint(w, me)
    this.breakUp(w, me, time, dt)
    // Every two metres of broken slope are cut out of the land anew.
    this.field.lay(w.e, w.n, this.surface, `${this.scenery} ${Math.round(this.front / 2)}`, this.cut, time, this.storm)
    this.leadBugle(w, me, time, dt)
    if (!onTrek) this.moveCrowd(time)
    if (onTrek) this.fish.forEach((f, i) => {
      f.visible = !w.track.fish[i]!.eaten
      f.rotation.y = time * 1.4 + i
    })

    this.moveSouls(w, time, dt)

    const zone = zoneAt(w.n, w.routes).id
    this.peaks.visible = onTrek
    this.dusk = last ? Math.min(1, w.since / 9) : 0
    const wanted = !onTrek ? 0 : w.ending === 'snow' ? 0.7 : w.ending === 'cold' ? 0.45 : zone === 'storm' ? 1 : zone === 'ridge' ? 0.22 : 0
    this.storm = this.cut ? wanted : this.storm + (wanted - this.storm) * Math.min(1, dt * 0.8)
    const now = this.sky.set(onTrek ? Math.max(0, w.n) / TREK : 0, w.ending === 'kind' ? this.dusk : last ? -this.dusk : 0, this.storm, time)
    this.fog.color.copy(now.low)
    this.fog.near = 120 - this.storm * 105
    this.fog.far = 640 - this.storm * 555
    this.sun.intensity = now.power * (1 - this.storm * 0.7)
    this.sun.color.copy(now.sun)
    this.sphere.intensity = now.fill * 1.15
    this.sphere.color.set('#bcd6f2').lerp(now.mid, 0.35)
    // The foot of the range is painted in the haze of the morning; this turns it into the haze of now.
    this.mountains.material.color.setRGB(now.low.r / HAZE.r, now.low.g / HAZE.g, now.low.b / HAZE.b)
    const bright = Math.min(1, (now.power * 0.5 + now.fill) / 3)
    this.lake.mesh.visible = onTrek && w.n > 20 && w.n < 520
    this.sea.mesh.visible = !onTrek
    ;(onTrek ? this.lake : this.sea).set(this.fog, now.sun, this.sky.toSun, bright, time)

    // They stay ahead and grow with every kilometre, faster near the end.
    const near = onTrek ? Math.min(1, w.n / TREK) : 0
    const size = 1.4 + near * 0.6 + near * near * 0.8
    this.mountains.scale.setScalar(size)
    this.mountains.position.set(w.e * 0.9, y * 0.75 - 14, -w.n - 760)
    this.mountains.material.opacity = 1 - this.storm
    this.mountains.visible = this.storm < 0.98

    this.sun.target.position.copy(me)
    this.sun.position.copy(me).addScaledVector(this.sky.toSun, 58)
    this.blowSnow(w, me, dt)
    this.film(w, me, time, dt)
    this.sky.mesh.position.copy(this.camera.position)
    this.renderer.render(this.scene, this.camera)
    this.cut = false
  }

  /** Everything that shatters: plates, the slope, and the ice over the seal's hole. */
  private breakUp(w: World, me: THREE.Vector3, time: number, dt: number) {
    const trek = this.scenery === 'trek'
    this.shake = Math.max(0, this.shake - dt * 1.6)
    if (trek) this.dropIce(w)
    if (trek) this.floes.draw(w, time, this.debris)
    else this.floes.root.visible = false
    const before = this.front
    this.front = trek ? w.front : 0
    if (this.front < before) for (const l of this.loose) l.fall = 0
    const running = this.front > 0 && this.front < BREAK.to
    if (running) {
      this.shake = Math.max(this.shake, 0.45)
      // Blocks jump up all along the edge, close to the penguin more than elsewhere.
      if (Math.random() < dt * 40) {
        const e = me.x + (Math.random() - 0.5) * 44
        const n = brokenTo(this.front, e, w.n)
        // Not into the lens.
        if (n < BREAK.to && Math.hypot(e - this.camera.position.x, n + this.camera.position.z) > 13) this.debris.burst(new THREE.Vector3(e, land(e, n), -n), 5, 2.2, 5.5, 1.3, Math.random() < 0.5 ? '#e9f3fb' : '#9cc6e2')
      }
    }
    for (const l of this.loose) {
      if (this.front && l.n < brokenTo(this.front, l.e, l.n)) l.fall += dt
      l.it.position.y = l.y - l.fall * l.fall * 8
      if (l.fall) l.it.rotation.x += dt * 1.5
    }
    this.debris.move(dt)
  }

  /** For what happens in one moment only. */
  hit(what: 'shatter' | 'splash' | 'edge' | 'stamp' | 'open' | 'fall' | 'bump') {
    const me = this.penguin.root.position
    this.shake = Math.max(this.shake, { shatter: 0.12, splash: 0.5, edge: 0.6, stamp: 0.3, open: 0.6, fall: 0.5, bump: 0.4 }[what])
    if (what === 'stamp') this.debris.burst(me, 7, 0.7, 2.4, 0.22, '#dff0fb')
    else if (what === 'open') this.debris.burst(me, 40, 1.4, 5, 0.42, '#bfe2f5')
    else if (what === 'edge') this.debris.burst(me, 26, 2, 3.5, 0.7, '#eef6fd')
    else if (what === 'splash') this.debris.burst(me, 26, 1.2, 5.5, 0.3, '#8ecbe8')
    else if (what === 'bump') this.debris.burst(me, 10, 0.6, 3, 0.3, '#dcebf7')
  }

  private leadBugle(w: World, me: THREE.Vector3, time: number, dt: number) {
    const gone = w.ending === 'cold' ? w.since : 0
    const here = this.scenery === 'trek' && w.n > BUGLE && w.ending !== 'snow'
    this.bugle.root.visible = here && gone < 14
    if (!here) {
      this.buglePlace.set(me.x - 3, me.y, me.z - 9)
      return
    }
    const p = this.buglePlace
    const old = p.clone()
    // Beside the penguin; when nobody was helped he turns back at the end.
    // In the last scene there is a place for him at the end of the row.
    const e = w.ending === 'kind' && w.since > REST ? w.e - (this.camera.aspect < 1 ? 1 : 6.8) : w.e - Math.cos(w.heading) * (w.sliding ? 2.2 : 1.7)
    const n = w.n + Math.sin(w.heading) * 1.7 + (w.near ? -1.6 : w.ending === 'kind' && this.camera.aspect < 1 ? 1.9 : 0.5)
    if (gone > 5) p.z += dt * 2.6
    else if (this.cut) p.set(e, 0, -n)
    else {
      p.x += (e - p.x) * Math.min(1, dt * 3.4)
      p.z += (-n - p.z) * Math.min(1, dt * 3.4)
    }
    p.y = this.height(p.x, -p.z)
    const speed = this.cut || !dt ? 0 : Math.hypot(p.x - old.x, p.z - old.z) / dt
    if (w.ring > this.rang) this.blowing = 0
    else if (this.blowing >= 0) this.blowing = this.blowing > 2 ? -1 : this.blowing + dt
    this.rang = w.ring
    this.bugle.root.position.copy(p)
    this.bugle.root.rotation.y = gone > 5 ? Math.PI : -w.heading
    this.bugle.pose(speed, w.sliding && w.speed > 5, this.blowing, time, dt)
  }

  private moveSouls(w: World, time: number, dt: number) {
    if (this.scenery !== 'trek') return
    const came = w.ending === 'kind' ? w.track.souls.filter((s) => s.state === 'helped') : []
    const narrow = this.camera.aspect < 1
    this.souls.forEach((m, i) => {
      const s = w.track.souls[i]!
      const place = came.indexOf(s)
      if (s.id === 'seal') m.crack?.(s.state === 'helped' ? 1 : w.stamps ? 1 - w.stamps / (STAMPS + 1) : 0)
      if (place < 0 || w.since < REST) {
        m.move(s.state, time, dt)
        m.root.position.y = this.height(m.root.position.x, -m.root.position.z) + m.lift
        return
      }
      // Everybody who was helped comes up behind the penguin and stays.
      const t = Math.min(1, (w.since - REST) / (6 + place * 0.7))
      const side = (place % 2 ? 1 : -1) * (1.3 + Math.floor(place / 2) * 1.25) * (narrow ? 0.72 : 1)
      const e = w.e + side * (1 + (1 - t) * 0.9)
      const n = w.n - 0.4 - Math.floor(place / 2) * 0.55 - (1 - t) * 17
      m.arrive(t, time + i)
      m.root.position.set(e, this.height(e, n), -n)
    })
  }

  private blowSnow(w: World, me: THREE.Vector3, dt: number) {
    const wind = (2 + this.storm * 9 + w.gust * 4) * dt
    const f = this.flakes
    for (let i = 0; i < f.length; i += 3) {
      // Wrapped around the penguin, so a small cloud is everywhere.
      f[i] = me.x - 20 + mod(f[i]! + wind - me.x + 20, 40)
      f[i + 1] = me.y - 1 + mod(f[i + 1]! - (0.7 + this.storm * 2) * dt - me.y + 1, 13)
      f[i + 2] = me.z - 37 + mod(f[i + 2]! + this.storm * 5 * dt - me.z + 37, 40)
    }
    const snow = this.snow.geometry
    snow.setDrawRange(0, Math.round(FLAKES * (0.22 + this.storm * 0.78)))
    snow.attributes.position!.needsUpdate = true
  }

  private film(w: World, me: THREE.Vector3, time: number, dt: number) {
    const spot = new THREE.Vector3()
    const aim = new THREE.Vector3()
    let ease = 3
    let open = 0
    if (w.phase === 'choice') {
      spot.set(Math.sin(time * 0.15) * 0.6, 2.1, 7.5)
      aim.set(0, 2.3, -8)
    } else if (w.ending === 'kind' || w.ending === 'cold') {
      // First from far away, as in the film. Then close, or further and further off when nobody comes.
      const t = Math.min(1, Math.max(0, (w.since - 4) / 12))
      const far = w.ending === 'kind' ? 20 - t * (this.camera.aspect < 1 ? 9 : 10) : 12 + t * 26
      spot.set(far * 0.12, 1.6 + far * 0.13, far)
      // Up to the summit first, then down to who lies there.
      aim.set(w.ending === 'kind' ? 1.5 : 0, w.ending === 'kind' ? 8 - t * 5 : 8 - t * 3, -12)
      open = 14 * (1 - t)
      ease = 0.6
    } else if (w.ending) {
      const t = time * 0.12
      spot.set(Math.sin(t) * 8, 3.4, Math.cos(t) * 8)
      aim.set(0, 0.7, 0)
      ease = 1
    } else {
      const turn = w.phase === 'crossing' ? w.heading : w.heading * 0.35
      const fork = forkAt(w)
      const cut = w.zone === 'gorge' && w.n > 600 && w.n < 700
      const race = w.front > 0 && w.front < BREAK.to
      const plates = w.n > THIN.from - 12 && w.n < THIN.to - 4
      const back = fork ? 13 : w.near || w.busy ? 6 : cut ? 7 : race ? 10.5 : w.sliding ? 8.6 : plates ? 8.4 : 7.6
      spot.set(-Math.sin(turn) * back, fork ? 6.4 : race ? 5 : plates ? 5.4 : w.zone === 'ridge' ? 4.2 : 3, Math.cos(turn) * back)
      // Looks along the land, up a hill and down a slope.
      const rise = this.scenery === 'trek' ? this.height(w.e + Math.sin(w.heading) * 9, w.n + Math.cos(w.heading) * 9) - me.y : 0
      aim.set(Math.sin(turn) * 6, (fork ? 1.7 : plates ? 0.2 : 2.3) + rise * 0.55, -Math.cos(turn) * 6)
    }
    spot.add(me)
    aim.add(me)
    spot.y = Math.max(spot.y, this.surface(spot.x, -spot.z) + 1, this.scenery === 'trek' && w.n < 420 && w.n > 160 ? LAKE + 0.8 : -Infinity)
    const k = this.cut ? 1 : 1 - Math.exp(-ease * dt)
    const fov = (this.camera.aspect < 1 ? 68 : 52) + open
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov
      this.camera.updateProjectionMatrix()
    }
    this.camera.position.lerp(spot, k)
    this.look.lerp(aim, k)
    this.camera.lookAt(this.look)
    if (this.shake > 0.01 && !this.calm.matches) {
      const s = this.shake * this.shake * 0.22
      this.camera.position.x += Math.sin(time * 71) * s
      this.camera.position.y += Math.sin(time * 83 + 2) * s
      this.camera.rotateZ(Math.sin(time * 59) * s * 0.06)
    }
    if (w.phase === 'crossing' && !this.calm.matches) {
      this.camera.rotateZ(Math.sin(time * 1.1) * 0.11 * w.daze)
      this.camera.rotateY(Math.sin(time * 0.7) * 0.06 * w.daze)
    }
  }

  dispose() {
    this.watch.disconnect()
    this.lake.mesh.dispose()
    this.sea.mesh.dispose()
    this.floes.dispose()
    this.field.dispose()
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose()
      if (o instanceof THREE.InstancedMesh) o.dispose()
    })
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}

const mod = (v: number, by: number) => ((v % by) + by) % by

/** One range with light on its western faces, fading into the haze at its foot. */
function makeMountains() {
  const wide = 170
  const deep = 30
  const rnd = random(1912)
  const peaks = Array.from({ length: 34 }, (_, i) => ({ x: -830 + i * 50 + (rnd() - 0.5) * 34, z: (rnd() - 0.5) * 90, h: 55 + rnd() * 70, r: 60 + rnd() * 45 }))
  // The one everybody would walk to.
  peaks.push({ x: 0, z: 0, h: 178, r: 120 }, { x: 78, z: 12, h: 122, r: 80 }, { x: -92, z: 8, h: 112, r: 84 })
  const height = (x: number, z: number) => {
    let h = 0
    // Sharp arms run down from every top.
    const crag = 1 + 0.16 * Math.sin(x * 0.11 + z * 0.05) * Math.sin(z * 0.13 - x * 0.03)
    for (const p of peaks) h = Math.max(h, crag * p.h * (1 - Math.hypot(x - p.x, (z - p.z) * 1.1) / p.r))
    return h
  }
  const g = new THREE.PlaneGeometry(1700, 260, wide, deep).rotateX(-Math.PI / 2)
  const at = g.attributes.position!
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + (rnd() - 0.5) * 6
    const z = at.getZ(i) + (rnd() - 0.5) * 6
    const h = height(x, z)
    at.setXYZ(i, x, h > 0 ? h + (rnd() - 0.5) * 8 : 0, z)
  }
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  const p = flat.attributes.position!
  const normal = flat.attributes.normal!
  const colors = new Float32Array(p.count * 3)
  const light = new THREE.Vector3(-0.8, 0.45, 0.35).normalize()
  const lit = new THREE.Color('#fff0e0')
  const shade = new THREE.Color('#6f8fb8')
  const stone = new THREE.Color('#5b6480')
  for (let i = 0; i < p.count; i++) {
    const face = new THREE.Vector3().fromBufferAttribute(normal, i)
    const c = shade.clone().lerp(lit, Math.max(0, Math.min(1, face.dot(light) * 1.25)))
    if (face.y < 0.42) c.lerp(stone, 0.55)
    c.lerp(HAZE, Math.max(0, 1 - p.getY(i) / 60) * 0.95 + 0.05)
    c.toArray(colors, i * 3)
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true }))
  m.frustumCulled = false
  // Behind all the ice, whatever the distance.
  m.renderOrder = -1
  return m
}
