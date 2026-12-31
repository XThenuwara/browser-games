import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { THIN } from '../rules/plates'
import { NOISE } from './noise'

/** A level sheet of ice or water that shows the world upside down. */
export class Mirror {
  readonly mesh: Reflector
  constructor(wide: number, long: number, open: boolean) {
    const color = () => ({ value: new THREE.Color() })
    this.mesh = new Reflector(new THREE.PlaneGeometry(wide, long), {
      textureWidth: 1024, textureHeight: 1024, clipBias: 0.02, multisample: 0,
      shader: {
        name: 'Mirror',
        uniforms: { color: color(), tDiffuse: { value: null }, textureMatrix: { value: null }, fogColor: color(), sunColor: color(), toSun: { value: new THREE.Vector3() }, near: { value: 1 }, far: { value: 2 }, time: { value: 0 }, bright: { value: 1 }, open: { value: open ? 1 : 0 } },
        vertexShader: 'uniform mat4 textureMatrix; varying vec4 at; varying vec3 w; void main(){ at = textureMatrix * vec4(position, 1.); w = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
        fragmentShader: `uniform vec3 color, fogColor, sunColor, toSun; uniform sampler2D tDiffuse; uniform float near, far, time, bright, open; varying vec4 at; varying vec3 w;
          ${NOISE}
          void main(){
            vec3 eye = cameraPosition - w;
            float away = length(eye);
            eye /= away;
            // Where the ice is thin the water lies open between the plates.
            float n = -w.z;
            float water = max(open, smoothstep(${THIN.from - 2}., ${THIN.from}., n) * (1. - smoothstep(${THIN.to}., ${THIN.to + 2}., n)));
            vec2 swell = vec2(noise2(w.xz * .8 + time * .5), noise2(w.xz * .8 - time * .4 + 31.)) - .5;
            vec2 rough = vec2(noise2(w.xz * 2.7), noise2(w.xz * 2.7 + 57.)) - .5;
            vec3 up = normalize(vec3(mix(rough * .05, swell * .3, water), 1.).xzy);
            vec2 uv = clamp(at.xy / at.w + mix(rough * .012, swell * .06, water), .006, .994);
            vec3 seen = min(texture2D(tDiffuse, uv).rgb, vec3(1.05));
            float grazing = pow(1. - max(dot(eye, up), 0.), 3.);
            // Old ice: deep blue, clouded, with white fissures and patches of blown snow.
            float cloud = fbm(w.xz * .11);
            float vein = 1. - smoothstep(0., .035, abs(noise2(w.xz * .23 + cloud * 2.) - .5));
            float fine = 1. - smoothstep(0., .05, abs(noise2(w.xz * .8 + 40.) - .5));
            vec3 ice = mix(vec3(.05, .2, .34), vec3(.2, .46, .62), cloud) + vein * .3 + fine * .07;
            vec3 c = mix(ice, vec3(.012, .06, .11), water) * bright;
            c = mix(c, seen, mix(.42, .3, water) + grazing * .5);
            float snow = smoothstep(.56, .74, fbm(w.xz * vec2(.045, .09) + 3.)) * (1. - water);
            c = mix(c, vec3(.82, .88, .95) * bright, snow * .8);
            float spark = pow(max(dot(reflect(-eye, up), toSun), 0.), mix(900., 200., water));
            c += sunColor * spark * .55 * bright;
            c = mix(c, fogColor, smoothstep(near, far, away));
            gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
          }`,
      },
    })
    this.mesh.rotation.x = -Math.PI / 2
  }

  set(fog: THREE.Fog, sun: THREE.Color, toSun: THREE.Vector3, bright: number, time: number) {
    const u = (this.mesh.material as THREE.ShaderMaterial).uniforms
    u.fogColor!.value.copy(fog.color)
    u.sunColor!.value.copy(sun)
    u.toSun!.value.copy(toSun)
    u.near!.value = fog.near
    u.far!.value = fog.far
    u.bright!.value = bright
    u.time!.value = time
  }
}
