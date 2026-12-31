/** Value noise for the shaders of sky, snow and ice. */
export const NOISE = `
  float hash21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise2(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1.)), f.x), f.y);
  }
  float fbm(vec2 p){ return noise2(p) * .55 + noise2(p * 2.1 + 7.) * .3 + noise2(p * 4.3 + 19.) * .15; }`
