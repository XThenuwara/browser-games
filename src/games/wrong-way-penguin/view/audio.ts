/** Wind and a few small sounds, all made in code. */
export class Sound {
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private wind: GainNode | null = null
  private tone: BiquadFilterNode | null = null
  private noise: AudioBuffer | null = null
  private muted = false

  /** Browsers allow sound only after a click or a key. */
  start() {
    if (this.ctx || typeof AudioContext === 'undefined') return
    try {
      const ctx = new AudioContext()
      this.ctx = ctx
      this.out = ctx.createGain()
      this.out.gain.value = this.muted ? 0 : 0.5
      this.out.connect(ctx.destination)
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.noise = buffer
      const noise = ctx.createBufferSource()
      noise.buffer = buffer
      noise.loop = true
      this.tone = ctx.createBiquadFilter()
      this.tone.type = 'bandpass'
      this.tone.Q.value = 0.8
      this.wind = ctx.createGain()
      this.wind.gain.value = 0
      noise.connect(this.tone).connect(this.wind).connect(this.out)
      noise.start()
    } catch {
      this.ctx = null
    }
  }

  blow(force: number, time: number) {
    if (!this.ctx || !this.wind || !this.tone) return
    const wave = 0.7 + 0.3 * Math.sin(time * 0.6) * Math.sin(time * 0.23)
    this.wind.gain.setTargetAtTime((0.08 + force * 0.4) * wave, this.ctx.currentTime, 0.3)
    this.tone.frequency.setTargetAtTime((260 + force * 420) * wave, this.ctx.currentTime, 0.3)
  }

  mute(muted: boolean) {
    this.muted = muted
    if (this.ctx && this.out) this.out.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05)
  }

  private note(from: number, to: number, long: number, loud: number, type: OscillatorType = 'sine', wait = 0) {
    if (!this.ctx || !this.out) return
    const at = this.ctx.currentTime + wait
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + long)
    gain.gain.setValueAtTime(loud, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + long)
    osc.connect(gain).connect(this.out)
    osc.start(at)
    osc.stop(at + long)
  }

  /** A burst of filtered noise: ice that breaks is mostly this. */
  private crash(from: number, to: number, long: number, loud: number, sharp = 1, wait = 0) {
    if (!this.ctx || !this.out || !this.noise) return
    const at = this.ctx.currentTime + wait
    const source = this.ctx.createBufferSource()
    source.buffer = this.noise
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = sharp
    filter.frequency.setValueAtTime(from, at)
    filter.frequency.exponentialRampToValueAtTime(to, at + long)
    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(loud, at)
    gain.gain.exponentialRampToValueAtTime(0.001, at + long)
    source.connect(filter).connect(gain).connect(this.out)
    source.start(at, Math.random() * 3)
    source.stop(at + long)
  }
  /** Ice that settles somewhere far off: a note that falls, as over a frozen lake. */
  groan() {
    const from = 500 + Math.random() * 900
    this.note(from, from * 0.18, 0.7 + Math.random() * 0.6, 0.07)
    this.note(60 + Math.random() * 30, 42, 1.8, 0.16, 'triangle', 0.1)
  }
  /** The horn: one long, cracked blast that slides up and falls over. */
  honk() {
    for (const [f, loud] of [[233, 0.13], [235.5, 0.1], [466, 0.04]] as const) {
      this.note(f * 0.72, f * 1.06, 0.34, loud, 'sawtooth')
      this.note(f * 1.06, f * 0.8, 0.5, loud, 'sawtooth', 0.32)
    }
  }
  quake() {
    this.crash(130, 60, 3.4, 1.3, 0.6)
    for (let i = 0; i < 6; i++) this.crash(900 - i * 90, 200, 0.4, 0.4, 0.8, i * 0.4)
  }

  step() {
    this.note(190 + Math.random() * 60, 70, 0.06, 0.12, 'triangle')
  }
  play(what: 'fish' | 'bump' | 'fall' | 'daze' | 'kind' | 'cold' | 'help' | 'take' | 'crackle' | 'shatter' | 'splash' | 'stamp' | 'open' | 'drop' | 'crash') {
    if (what === 'fish') [520, 780].forEach((f, i) => this.note(f, f * 1.2, 0.14, 0.2, 'sine', i * 0.08))
    else if (what === 'bump') this.note(160, 50, 0.2, 0.5, 'triangle')
    else if (what === 'fall') this.note(420, 60, 0.7, 0.35, 'triangle')
    else if (what === 'daze') [220, 233].forEach((f) => this.note(f, f * 0.94, 2.6, 0.16))
    else if (what === 'crackle') this.crash(3200, 1500, 0.09, 0.3, 3)
    else if (what === 'shatter' || what === 'open') {
      this.crash(2600, 500, 0.45, what === 'open' ? 1 : 0.4)
      ;[1900, 2600, 3300].forEach((f, i) => this.note(f, f * 0.8, 0.2, 0.05, 'triangle', i * 0.05))
    } else if (what === 'splash') this.crash(900, 180, 0.9, 1)
    else if (what === 'drop') this.crash(1500, 3400, 0.5, 0.16, 5)
    else if (what === 'crash') this.crash(1700, 220, 0.5, 0.8)
    else if (what === 'stamp') {
      this.note(150, 55, 0.14, 0.5, 'triangle')
      this.crash(2400, 1200, 0.12, 0.4, 2)
    } else if (what === 'help') [392, 494, 587].forEach((f, i) => this.note(f, f, 0.5, 0.13, 'sine', i * 0.13))
    else if (what === 'take') [196, 185].forEach((f, i) => this.note(f, f * 0.9, 0.5, 0.18, 'triangle', i * 0.2))
    else if (what === 'kind') [196, 294, 392, 494, 587, 494, 392, 588, 784].forEach((f, i) => this.note(f, f, 5, 0.12, 'sine', i * 1.3))
    else [147, 175, 139, 131].forEach((f, i) => this.note(f, f * 0.98, 6, 0.16, 'sine', i * 2.6))
  }

  dispose() {
    void this.ctx?.close()
    this.ctx = null
  }
}
