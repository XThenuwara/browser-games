import * as THREE from 'three'
import { random } from '../rules/track'
import { NOISE } from './noise'

/** A square of land around the penguin. The fine one lies near, the coarse one reaches to the horizon. */
export class Snowfield {
  readonly root = new THREE.Group()
  private near = { cell: 3, cells: 66, key: '', mesh: null as unknown as THREE.Mesh }
  private far = { cell: 14, cells: 78, key: '', mesh: null as unknown as THREE.Mesh }
  private texture = snowTexture()
  private uniforms = { time: { value: 0 }, wind: { value: 0 } }

  constructor() {
    const material = new THREE.MeshLambertMaterial({ map: this.texture, color: '#f4f8ff' })
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal;')
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt; varying vec3 vUp; uniform float time, wind; ${NOISE}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Steep faces are bare blue ice.
          float steep = 1. - smoothstep(.6, .93, normalize(vUp).y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .52, .74) * (.75 + .5 * noise2(vec2(vAt.x * .3, vAt.y * 2.))), steep);
          // Snow that runs over the ground in long snakes.
          float drift = noise2(vec2(vAt.x * .055 - time * (.5 + wind), vAt.z * .5 + noise2(vAt.xz * .06 + time * .1) * 5.));
          diffuseColor.rgb += smoothstep(.6, .9, drift) * (.1 + wind * .13) * (1. - steep);
          diffuseColor.rgb *= .97 + .16 * fbm(vAt.xz * .035);
          // Single crystals catch the light.
          vec2 fleck = vAt.xz * 13.;
          // Kept small: far from the start the numbers get too coarse for the noise.
          vec2 grain = mod(floor(fleck), 251.);
          float glint = step(.9965, hash21(grain * 1.37 + 11.)) * (1. - smoothstep(.12, .4, length(fract(fleck) - .5))) * pow(.5 + .5 * sin(hash21(grain + 5.) * 60. + cameraPosition.x * 2. + cameraPosition.z * 2.6 + time), 12.);
          diffuseColor.rgb += glint * (1. - smoothstep(8., 34., distance(cameraPosition, vAt))) * 1.4;`)
    }
    for (const g of [this.near, this.far]) {
      const size = g.cell * g.cells
      g.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, g.cells, g.cells).rotateX(-Math.PI / 2), material)
      g.mesh.receiveShadow = g === this.near
      g.mesh.frustumCulled = false
      this.root.add(g.mesh)
    }
  }

  /** mark: changes when the land itself has changed. Lays at most one of the two in a frame. */
  lay(e: number, n: number, height: (e: number, n: number) => number, mark: string, all: boolean, time: number, wind: number) {
    this.uniforms.time.value = time
    this.uniforms.wind.value = wind
    if (this.put(this.near, e, n, 1, height, mark) && !all) return
    this.put(this.far, e, n, 2, height, mark)
  }

  private put(g: Snowfield['near'], e: number, n: number, every: number, height: (e: number, n: number) => number, mark: string) {
    const snap = g.cell * every
    const ce = Math.round(e / snap) * snap
    const cn = Math.round(n / snap) * snap
    const key = `${mark} ${ce} ${cn}`
    if (key === g.key) return false
    g.key = key
    const at = g.mesh.geometry.attributes.position!
    const uv = g.mesh.geometry.attributes.uv!
    const half = (g.cell * g.cells) / 2
    // The coarse land hides below the fine one.
    const hidden = g === this.far ? (this.near.cell * this.near.cells) / 2 - snap : 0
    for (let i = 0; i < at.count; i++) {
      const x = ce - half + (i % (g.cells + 1)) * g.cell
      const z = -cn - half + Math.floor(i / (g.cells + 1)) * g.cell
      const under = !hidden ? 0 : Math.abs(x - ce) < hidden && Math.abs(z + cn) < hidden ? 5 : 0.5
      at.setXYZ(i, x, height(x, -z) - under, z)
      uv.setXY(i, x / 18, z / 18)
    }
    at.needsUpdate = true
    uv.needsUpdate = true
    g.mesh.geometry.computeVertexNormals()
    return true
  }

  dispose() {
    this.texture.dispose()
  }
}

/** Wind-carved snow: faint streaks on white, the same on every edge so that it repeats. */
function snowTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')!
  c.fillStyle = '#f6f9fd'
  c.fillRect(0, 0, size, size)
  const rnd = random(77)
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size
    const y = rnd() * size
    const long = 8 + rnd() * 46
    c.strokeStyle = i % 3 ? `rgba(140,170,205,${0.05 + rnd() * 0.13})` : 'rgba(255,255,255,.7)'
    c.lineWidth = 1 + rnd() * 3
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        c.beginPath()
        c.moveTo(x + dx, y + dy)
        c.quadraticCurveTo(x + dx + long / 2, y + dy + 5, x + dx + long, y + dy + 1)
        c.stroke()
      }
    }
  }
  const t = new THREE.CanvasTexture(canvas)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
