import * as THREE from 'three'
import { land, trail } from '../rules/land'
import { random } from '../rules/track'

const SNOW = new THREE.Color('#f7faff')
const SHADE = new THREE.Color('#9db9d8')
const STONE = new THREE.Color('#4d5468')

/**
 * Real mountains on both sides of the way, not a backdrop: they grow as the penguin walks and stand over it in the end.
 * None in the first half, which stays empty.
 */
export function makePeaks() {
  const rnd = random(4711)
  const all = new THREE.Group()
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  // Haze takes them later than what stands on the ground, or they would be white paper against a blue sky.
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.72 * smoothstep(fogNear, fogFar * 2.6, vFogDepth) + 0.28 * smoothstep(fogFar * 2.0, fogFar * 3.2, vFogDepth));\n#endif')
  }
  for (let i = 0; i < 20; i++) {
    const part = i / 19
    const side = i % 2 ? 1 : -1
    const n = 470 + i * 38 + rnd() * 24
    const wide = 105 + part * 85 + rnd() * 45
    const tall = 95 + part * 190 + rnd() * 60
    // Its foot stays clear of everywhere a penguin can stray.
    const e = trail(Math.min(n, 900)) + side * (150 + wide * 0.86 + rnd() * 50)
    all.add(peak(wide, tall, rnd, material, e, n))
  }
  return all
}

function peak(wide: number, tall: number, rnd: () => number, material: THREE.Material, e: number, n: number) {
  const g = new THREE.ConeGeometry(wide, tall, 44, 20, true)
  const at = g.attributes.position!
  const phase = rnd() * 9
  const arms = 4 + Math.floor(rnd() * 3)
  const row = 45
  for (let i = 0; i < at.count; i++) {
    if (i % row === row - 1) {
      // The ring closes where it began.
      at.setXYZ(i, at.getX(i - row + 1), at.getY(i - row + 1), at.getZ(i - row + 1))
      continue
    }
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    const up = Math.max(0, y / tall + 0.5)
    const a = Math.atan2(z, x)
    // Ridges run down from the top like the arms of a star, with rough rock between them.
    const arm = 0.2 * Math.sin(a * arms + phase) + 0.1 * Math.sin(a * (arms * 2 + 1) + phase * 2 + up * 3)
    const rough = 0.05 * Math.sin(a * 13 + up * 17 + phase) + (rnd() - 0.5) * 0.07
    const out = 1 + (arm + rough) * Math.sin(Math.min(1, up * 1.15) * Math.PI) * 1.5
    // Steeper towards the top than a cone.
    at.setXYZ(i, x * out, (Math.pow(up, 1.35) - 0.08) * tall + (Math.sin(a * 5 + up * 9 + phase) * 0.025 + (rnd() - 0.5) * 0.035) * tall * (1 - up), z * out)
  }
  const flat = g.toNonIndexed()
  flat.computeVertexNormals()
  const p = flat.attributes.position!
  const normal = flat.attributes.normal!
  const colors = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i += 3) {
    const steep = 1 - normal.getY(i)
    const high = p.getY(i) / tall
    const c = SNOW.clone().lerp(SHADE, Math.min(1, steep * 0.6))
    // Snow lies in the gullies. Rock comes through on the arms, in streaks that run down.
    const a = Math.atan2(p.getZ(i), p.getX(i))
    const streak = Math.sin(a * arms + phase) * 0.5 + Math.sin(a * 17 + phase * 3 + high * 4) * 0.35 + (rnd() - 0.5) * 0.7
    if (steep > 0.3 && streak + high * 0.35 > 0.42) c.lerp(STONE, 0.8)
    for (let k = 0; k < 3; k++) c.toArray(colors, (i + k) * 3)
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const m = new THREE.Mesh(flat, material)
  m.position.set(e, Math.min(land(e, n), 20) - 6, -n)
  return m
}
