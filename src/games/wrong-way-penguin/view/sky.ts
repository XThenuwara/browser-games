import * as THREE from 'three'
import { NOISE } from './noise'

/** The light at one moment: from the horizon up, then the sun and what the sky gives back. */
type Light = { low: THREE.Color; mid: THREE.Color; top: THREE.Color; sun: THREE.Color; power: number; fill: number; high: number; night: number }
const light = (low: string, mid: string, top: string, sun: string, power: number, fill: number, high: number, night: number): Light => ({
  low: new THREE.Color(low), mid: new THREE.Color(mid), top: new THREE.Color(top), sun: new THREE.Color(sun), power, fill, high, night,
})
const MORNING = light('#f0dccb', '#7fadd6', '#2a5792', '#ffd9ae', 2.6, 1.75, 0.24, 0)
/** One day on the way, by how much of it is walked. */
const DAY: [at: number, Light][] = [
  [0, MORNING],
  [0.2, light('#dcebf5', '#6ba7dd', '#20539c', '#fff0d8', 2.9, 1.8, 0.46, 0)],
  [0.45, light('#d3dfe9', '#7ba5cb', '#2f5c94', '#fff0dc', 2.4, 1.8, 0.4, 0)],
  [0.68, light('#f8cda0', '#a3a3c9', '#38548f', '#ffba7c', 2.7, 1.5, 0.2, 0)],
  [0.81, light('#cf96a2', '#6a70a8', '#1d2f63', '#ff9c84', 1.8, 1.35, 0.12, 0.4)],
  [0.93, light('#6d7fac', '#2c4078', '#0a1638', '#a9c2f2', 1.3, 1.25, 0.42, 1)],
]
const DAWN = light('#ffc391', '#dc99a4', '#4568ad', '#ffd2a4', 2.5, 1.55, 0.24, 0)
const NIGHT = light('#2b3b56', '#17233d', '#070c1a', '#7f98c4', 0.5, 0.7, 0.4, 0)
const STORM = new THREE.Color('#c9d5df')

function blend(out: Light, a: Light, b: Light, t: number) {
  out.low.lerpColors(a.low, b.low, t)
  out.mid.lerpColors(a.mid, b.mid, t)
  out.top.lerpColors(a.top, b.top, t)
  out.sun.lerpColors(a.sun, b.sun, t)
  for (const k of ['power', 'fill', 'high', 'night'] as const) out[k] = a[k] + (b[k] - a[k]) * t
  return out
}

export class Sky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  readonly now = light('#000', '#000', '#000', '#000', 0, 0, 0, 0)
  readonly toSun = new THREE.Vector3()

  constructor() {
    const color = () => ({ value: new THREE.Color() })
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1200, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false,
        uniforms: { low: color(), mid: color(), top: color(), sunColor: color(), toSun: { value: this.toSun }, storm: { value: 0 }, glow: { value: 0 }, night: { value: 0 }, time: { value: 0 } },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 low, mid, top, sunColor, toSun; uniform float storm, glow, night, time; varying vec3 p;
          ${NOISE}
          void main(){
            vec3 dir = normalize(p);
            float h = max(dir.y, 0.);
            vec3 c = mix(low, mid, smoothstep(0., .3, h));
            c = mix(c, top, smoothstep(.22, .95, h));
            float day = (1. - abs(glow)) * (1. - night);
            // Thin, high clouds, lit from below when the sun is low.
            float veil = fbm(dir.xz / (h + .14) * .9 + time * .006);
            c = mix(c, mix(low, vec3(1.), .35), smoothstep(.46, .82, veil) * smoothstep(.02, .2, h) * .5 * (1. - night * .8));
            float s = max(dot(dir, toSun), 0.);
            c += sunColor * (pow(s, 20.) * .28 + pow(s, 1400.) * 2.4) * day;
            // Ice in the air bends the light into a ring, with a mock sun on either side.
            float ring = acos(min(s, 1.));
            float halo = smoothstep(.355, .385, ring) * (1. - smoothstep(.385, .47, ring));
            float level = 1. - smoothstep(0., .035, abs(dir.y - toSun.y));
            c += (sunColor * .1 + vec3(.08, .02, -.02) * (1. - smoothstep(.38, .4, ring))) * halo * (1. + level * 3.5) * day;
            // Stars and the southern lights.
            vec2 cell = floor(dir.xy * 210. / (abs(dir.z) + .35));
            float star = step(.9965, hash21(cell)) * (.6 + .4 * sin(time * 2. + hash21(cell + 3.) * 40.));
            c += star * smoothstep(.06, .3, h) * night * .8;
            vec2 a = dir.xz / (h + .22);
            float curtain = a.y + 1.75 + .5 * sin(a.x * 1.1 + time * .07) + (fbm(vec2(a.x * 1.4, time * .05)) - .5) * 1.3;
            float rays = .35 + .65 * noise2(vec2(a.x * 11. + time * .35, time * .15));
            float shine = exp(-curtain * curtain * 5.) + .55 * exp(-pow(curtain - .95, 2.) * 9.);
            c += mix(vec3(.1, .85, .5), vec3(.5, .25, .9), smoothstep(.18, .6, h)) * shine * rays * night * smoothstep(.03, .16, h) * .62;
            // The last sunrise stands straight ahead.
            float d = max(dot(dir, normalize(vec3(.34, .16, -.9))), 0.);
            c = mix(c, vec3(1., .55, .3), max(glow, 0.) * smoothstep(.75, 1., d) * .7);
            c += max(glow, 0.) * vec3(1., .8, .5) * (pow(d, 40.) * .5 + pow(d, 1100.) * 2.);
            c = mix(c, low, storm * .93);
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      }),
    )
  }

  /** part: share of the way walked. last: 0 to 1 into the ending, positive for dawn and negative for night. */
  set(part: number, last: number, storm: number, time: number) {
    const i = Math.max(1, DAY.findIndex(([at]) => at > part))
    const [from, to] = part >= DAY.at(-1)![0] ? [DAY.at(-1)!, DAY.at(-1)!] : [DAY[i - 1]!, DAY[i]!]
    const now = blend(this.now, from[1], to[1], from === to ? 0 : Math.max(0, (part - from[0]) / (to[0] - from[0])))
    if (last) blend(now, now, last > 0 ? DAWN : NIGHT, Math.abs(last))
    now.low.lerp(STORM, storm * (1 - now.night * 0.6) * (1 - Math.abs(last) * 0.8))
    this.toSun.set(-0.62, now.high, -0.72).normalize()
    const u = this.mesh.material.uniforms
    u.low!.value.copy(now.low)
    u.mid!.value.copy(now.mid)
    u.top!.value.copy(now.top)
    u.sunColor!.value.copy(now.sun)
    u.storm!.value = storm
    u.glow!.value = last
    u.night!.value = now.night
    u.time!.value = time
    return now
  }
}
