import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { Air, type AirLook } from './air'
import { forgetShared, GLOW } from './voxels'

/** Fog distances count from the hero, so zooming out does not drown the view. */
export interface Mood { sky: number; fogNear: number; fogFar: number; ambient: number; ground: number; ambientPower: number; sun: number; sunPower: number; lamp: number; air: AirLook }
export interface Lamp { x: number; y: number; z: number; color: number; power: number; /** Burns with a live flame at this point. */ flame?: boolean }

const LAMPS = 8
/** Lamps fade in between these distances from the focus, so none switches on in view. */
const LAMP_NEAR = 17
const LAMP_FAR = 25
const EXPOSURE = 1.25
const STEP_DOWN = 0.85
const PARTICLES = 900
const FLAMES = [0xffb83c, 0xff8a1e, 0xff6412, 0xff3e0a]
const DIRECTION = new THREE.Vector3(1, 1.32, 1).normalize()
const flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

interface Particle { life: number; total: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; gravity: number }

/** Renderer, camera, lights, particles and floating text. Knows nothing of the rules. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly bloom: UnrealBloomPass
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 160)
  readonly focus = new THREE.Vector3()
  distance = 27
  shakeOn = true
  time = 0
  private shakeAmount = 0
  private readonly host: HTMLElement
  private readonly overlay: HTMLElement
  private readonly hemi = new THREE.HemisphereLight()
  private readonly sun = new THREE.DirectionalLight()
  private readonly heroLamp = new THREE.PointLight(0xffdcb0, 0, 9, 1.6)
  private readonly points: THREE.PointLight[] = []
  private lamps: Lamp[] = []
  private mood: Mood | null = null
  private airLook: AirLook | null = null
  private readonly air = new Air()
  private readonly particles: Particle[] = []
  private readonly sparks: THREE.InstancedMesh
  private nextSpark = 0
  private readonly texts: { el: HTMLElement; life: number; x: number; y: number; z: number }[] = []
  private nextText = 0
  private readonly observer: ResizeObserver
  private readonly ray = new THREE.Raycaster()
  private readonly m = new THREE.Matrix4()
  private readonly v = new THREE.Vector3()

  constructor(host: HTMLElement, overlay: HTMLElement) {
    this.host = host
    this.overlay = overlay
    // The composer smooths edges itself; a second smoothing on the canvas would be paid for and never seen.
    this.renderer = new THREE.WebGLRenderer({ antialias: false, stencil: false, powerPreference: 'high-performance' })
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = EXPOSURE
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.domElement.style.display = 'block'
    host.appendChild(this.renderer.domElement)
    // Colours stay unclamped until the last pass, so only what is really bright gets a halo.
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.5, 0.72)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.scene.fog = new THREE.Fog(0, 10, 60)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1536, 1536)
    const cam = this.sun.shadow.camera
    cam.left = cam.bottom = -28
    cam.right = cam.top = 28
    cam.near = 1
    cam.far = 70
    this.sun.shadow.bias = -0.0008
    this.sun.shadow.normalBias = 0.03
    this.scene.add(this.air.root, this.hemi, this.sun, this.sun.target, this.heroLamp)
    for (let i = 0; i < LAMPS; i++) {
      const p = new THREE.PointLight(0xffa040, 0, 14, 1.35)
      this.points.push(p)
      this.scene.add(p)
    }
    this.sparks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6), new THREE.MeshBasicMaterial(), PARTICLES)
    this.sparks.frustumCulled = false
    const zero = new THREE.Matrix4().makeScale(0, 0, 0)
    for (let i = 0; i < PARTICLES; i++) {
      this.particles.push({ life: 0, total: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, gravity: 0 })
      this.sparks.setMatrixAt(i, zero)
      this.sparks.setColorAt(i, new THREE.Color(1, 1, 1))
    }
    this.scene.add(this.sparks)
    for (let i = 0; i < 36; i++) {
      const el = document.createElement('div')
      el.className = 'lh-float'
      el.hidden = true
      overlay.appendChild(el)
      this.texts.push({ el, life: 0, x: 0, y: 0, z: 0 })
    }
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(host)
    this.resize()
  }

  /** A narrow window shows less to the sides, so the camera steps back. */
  private get reach() {
    return this.distance * Math.min(1.6, Math.max(1, 1.2 / this.camera.aspect))
  }
  private lift = 0
  /** Moves the picture up by a share of its height, clear of controls at the lower edge. */
  setLift(share: number) {
    if (share === this.lift) return
    this.lift = share
    this.frameView()
  }
  private density = 0
  private resize() {
    this.density = window.devicePixelRatio
    // Retina at full density costs four times the pixels and hardly looks better.
    const full = Math.min(this.density, 1.5)
    const ratio = Math.min(full, Math.max(0.75, full * this.share))
    if (ratio !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(ratio)
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.renderer.setSize(w, h)
    this.composer.setPixelRatio(this.renderer.getPixelRatio())
    this.composer.setSize(w, h)
    this.camera.aspect = w / h
    this.frameView()
  }
  private frameView() {
    const w = Math.max(1, this.host.clientWidth)
    const h = Math.max(1, this.host.clientHeight)
    this.camera.setViewOffset(w, h, 0, h * this.lift, w, h)
  }

  setMood(m: Mood, lamps: Lamp[]) {
    this.redrawShadows()
    this.scene.background = new THREE.Color(m.sky)
    const fog = this.scene.fog as THREE.Fog
    fog.color.setHex(m.sky)
    this.mood = m
    this.hemi.color.setHex(m.ambient)
    this.hemi.groundColor.setHex(m.ground)
    this.hemi.intensity = m.ambientPower
    this.sun.color.setHex(m.sun)
    this.sun.intensity = m.sunPower
    this.heroLamp.intensity = m.lamp
    this.lamps = lamps
    if (this.airLook !== m.air) this.air.set(m.air)
    this.airLook = m.air
  }
  /** Shadows are drawn anew only every so many frames: seen from here nobody can tell, and they cost a second pass over every model. */
  shadowEvery = 2
  private sinceShadow = 0
  redrawShadows() {
    this.sinceShadow = 0
    this.renderer.shadowMap.needsUpdate = true
  }
  private slow = 0
  private counted = 0
  /** Part of the full resolution that is drawn now, and what the last fight came down to. */
  private share = 1
  private fightShare = 1
  /** Seconds per frame: the sum of this count, and the mean at full resolution when it first got slow. */
  private took = 0
  private tookFull = 0
  /** Fewer pixels did not help, as on a phone that saves power and only shows 30 frames a second. */
  private helpless = false
  /** The hold is always sharp. A fight starts one step better than the last one ended, so one busy moment does not blur the rest of the evening. */
  freshPlace(fight: boolean) {
    this.counted = this.slow = this.took = 0
    const share = fight ? Math.min(1, this.fightShare / STEP_DOWN) : 1
    if (fight) this.fightShare = share
    if (share === this.share) return
    this.share = share
    this.resize()
  }
  /** Lowers the resolution in small steps while a fight cannot keep up. `late` is the true time since the last frame. */
  keepPace(late: number) {
    // Longer gaps come from switching windows, not from drawing.
    if (late > 0.25 || this.helpless) return
    this.counted++
    this.took += late
    if (late > 0.024) this.slow++
    if (this.counted < 90) return
    if (this.slow > 60) {
      const mean = this.took / this.counted
      if (this.share === 1) this.tookFull = mean
      if (this.renderer.getPixelRatio() > 0.75) this.share = this.fightShare = this.share * STEP_DOWN
      else if (mean > this.tookFull * 0.9) {
        this.helpless = true
        this.share = this.fightShare = 1
      }
      this.resize()
    }
    this.counted = this.slow = this.took = 0
  }
  setShadows(on: boolean) {
    this.sun.castShadow = on
    this.redrawShadows()
  }
  setMist(on: boolean) {
    this.air.root.visible = on
  }
  setGlow(on: boolean) {
    this.bloom.enabled = on
  }
  heroLight(x: number, z: number, on: boolean) {
    this.heroLamp.position.set(x, 2.2, z)
    this.heroLamp.visible = on
  }

  shake(amount: number) {
    if (this.shakeOn) this.shakeAmount = Math.min(0.6, Math.max(this.shakeAmount, amount))
  }

  spark(x: number, y: number, z: number, color: number, n: number, o: { speed?: number; up?: number; size?: number; life?: number; gravity?: number } = {}) {
    const c = new THREE.Color(color)
    // Fire and magic shine, dust and smoke do not.
    if (Math.max(c.r, c.g, c.b) > 0.95) c.multiplyScalar(GLOW)
    for (let i = 0; i < n; i++) {
      const id = this.nextSpark++ % PARTICLES
      const p = this.particles[id]!
      const a = Math.random() * Math.PI * 2
      const s = (o.speed ?? 3) * (0.3 + Math.random() * 0.7)
      p.life = p.total = (o.life ?? 0.5) * (0.6 + Math.random() * 0.6)
      p.x = x
      p.y = y
      p.z = z
      p.vx = Math.cos(a) * s
      p.vz = Math.sin(a) * s
      p.vy = (o.up ?? 3) * (0.4 + Math.random() * 0.8)
      p.size = (o.size ?? 0.14) * (0.6 + Math.random() * 0.8)
      p.gravity = o.gravity ?? 10
      this.sparks.setColorAt(id, c)
    }
    if (this.sparks.instanceColor) this.sparks.instanceColor.needsUpdate = true
  }

  text(x: number, y: number, z: number, value: string, tone: string) {
    const t = this.texts[this.nextText++ % this.texts.length]!
    t.el.textContent = value
    t.el.dataset.tone = tone
    t.el.hidden = false
    t.life = 0.8
    t.x = x + (Math.random() - 0.5) * 0.6
    t.y = y
    t.z = z
  }

  /** Screen position in CSS pixels of a point in the world. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    this.v.set(x, y, z).project(this.camera)
    return { x: ((this.v.x + 1) / 2) * this.host.clientWidth, y: ((1 - this.v.y) / 2) * this.host.clientHeight }
  }
  private aimRay(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.camera)
  }
  groundAt(clientX: number, clientY: number, height = 0): { x: number; y: number } | null {
    this.aimRay(clientX, clientY)
    flat.constant = -height
    const hit = this.ray.ray.intersectPlane(flat, this.v)
    return hit ? { x: hit.x, y: hit.z } : null
  }
  pick(clientX: number, clientY: number, objects: THREE.Object3D[]): THREE.Object3D | null {
    this.aimRay(clientX, clientY)
    return this.ray.intersectObjects(objects, true)[0]?.object ?? null
  }

  frame(dt: number) {
    // The window went to another screen, or the page was zoomed.
    if (window.devicePixelRatio !== this.density) this.resize()
    this.time += dt
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.6)
    const k = this.shakeAmount * 0.5
    this.camera.position.copy(DIRECTION).multiplyScalar(this.reach).add(this.focus)
    this.camera.lookAt(this.focus)
    this.camera.position.x += Math.sin(this.time * 71) * k
    this.camera.position.y += Math.sin(this.time * 93) * k
    this.camera.updateMatrixWorld()
    if (this.mood) {
      const fog = this.scene.fog as THREE.Fog
      fog.near = this.reach + this.mood.fogNear
      fog.far = this.reach + this.mood.fogFar
    }
    // Snapping the light to whole units keeps shadow edges from crawling.
    const sx = Math.round(this.focus.x)
    const sz = Math.round(this.focus.z)
    this.sun.target.position.set(sx, 0, sz)
    this.sun.position.set(sx - 12, 26, sz + 7)

    const near = this.lamps
      .map((l) => ({ l, d: (l.x - this.focus.x) ** 2 + (l.z - this.focus.z) ** 2 }))
      .sort((a, b) => a.d - b.d)
    for (const { l, d } of near) {
      if (d > 900) break
      if (l.flame && Math.random() < dt * 22) this.flame(l)
    }
    this.air.frame(this.time, this.focus, this.reach, (this.renderer.domElement.height * this.camera.projectionMatrix.elements[5]!) / 2)
    this.points.forEach((p, i) => {
      const lamp = near[i]?.l
      const fade = lamp ? Math.min(1, Math.max(0, (LAMP_FAR - Math.sqrt(near[i]!.d)) / (LAMP_FAR - LAMP_NEAR))) : 0
      if (!lamp) {
        p.intensity = 0
        return
      }
      p.position.set(lamp.x, lamp.y, lamp.z)
      p.color.setHex(lamp.color)
      p.intensity = lamp.power * fade * (0.88 + 0.12 * Math.sin(this.time * 9 + lamp.x * 3) * Math.sin(this.time * 5.3 + lamp.z))
    })

    for (let i = 0; i < PARTICLES; i++) {
      const p = this.particles[i]!
      if (p.life <= 0) continue
      p.life -= dt
      p.vy -= p.gravity * dt
      p.x += p.vx * dt
      p.y = Math.max(0.05, p.y + p.vy * dt)
      p.z += p.vz * dt
      const s = p.life > 0 ? p.size * Math.min(1, (p.life / p.total) * 2) : 0
      this.m.makeScale(s, s, s).setPosition(p.x, p.y, p.z)
      this.sparks.setMatrixAt(i, this.m)
    }
    this.sparks.instanceMatrix.needsUpdate = true

    for (const t of this.texts) {
      if (t.life <= 0) continue
      t.life -= dt
      if (t.life <= 0) {
        t.el.hidden = true
        continue
      }
      const s = this.project(t.x, t.y + (0.8 - t.life) * 1.6, t.z)
      t.el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`
      t.el.style.opacity = String(Math.min(1, t.life * 3))
    }
    if (++this.sinceShadow >= this.shadowEvery) this.redrawShadows()
    this.composer.render(dt)
  }
  private flame(l: Lamp) {
    const color = FLAMES[Math.floor(Math.random() * FLAMES.length)]!
    const ember = Math.random() < 0.14
    this.spark(l.x + (Math.random() - 0.5) * 0.14, l.y, l.z + (Math.random() - 0.5) * 0.14, color, 1, ember
      ? { speed: 0.7, up: 1.8, gravity: -0.6, size: 0.07, life: 1.5 }
      : { speed: 0.16, up: 0.9, gravity: -1.2, size: 0.24, life: 0.5 })
  }

  clearEffects() {
    for (const p of this.particles) if (p.life > 0) p.life = 0.001
    for (const t of this.texts) {
      t.life = 0
      t.el.hidden = true
    }
    this.shakeAmount = 0
  }

  dispose() {
    this.observer.disconnect()
    forgetShared()
    this.air.clear()
    for (const t of this.texts) t.el.remove()
    this.sparks.geometry.dispose()
    ;(this.sparks.material as THREE.Material).dispose()
    this.sparks.dispose()
    this.sun.shadow.map?.dispose()
    for (const pass of this.composer.passes) pass.dispose()
    this.composer.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.overlay.replaceChildren()
  }
}

/**
 * How bright flat ground looks without any lamp, 0 to 1 as shown on screen.
 * Follows the renderer: Lambert shading, exposure, filmic curve, sRGB.
 */
export function brightness(m: Mood, ground: number): number {
  const lum = (hex: number) => {
    const c = new THREE.Color(hex)
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  }
  const light = lum(m.ambient) * m.ambientPower + lum(m.sun) * m.sunPower * 0.88
  // 0.75 is the mean of the grain texture.
  const x = ((light / Math.PI) * lum(ground) * 0.75 * EXPOSURE) / 0.6
  const film = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081)
  const v = Math.max(0, film)
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}

/** Frees everything below a node except shared models and materials. */
export function release(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (!o.geometry.userData.shared) (o.geometry as THREE.BufferGeometry).dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
    if (o.userData.ownMaterial) (o.material as THREE.Material).dispose()
  })
  root.removeFromParent()
}
