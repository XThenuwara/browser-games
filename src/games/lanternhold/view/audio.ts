export type Sound =
  | 'swing' | 'heavy' | 'hit' | 'crit' | 'hurt' | 'shoot' | 'cannon' | 'boom' | 'frost' | 'roll' | 'break' | 'die' | 'pickup' | 'item' | 'chest'
  | 'potion' | 'thunder' | 'lock' | 'relic' | 'rally' | 'deploy' | 'gate' | 'portal' | 'level' | 'down' | 'click' | 'deny' | 'build' | 'done' | 'coin' | 'win' | 'lose' | 'horn'

type Scene = 'hold' | 'dungeon' | 'battle' | 'boss'
const SCALES: Record<Scene, { root: number; notes: number[]; beat: number; drum: boolean }> = {
  hold: { root: 220, notes: [0, 3, 7, 10, 12, 15], beat: 0.62, drum: false },
  dungeon: { root: 146.8, notes: [0, 1, 5, 7, 8, 12], beat: 0.8, drum: false },
  battle: { root: 164.8, notes: [0, 2, 3, 7, 8, 12], beat: 0.34, drum: true },
  boss: { root: 130.8, notes: [0, 1, 3, 6, 7, 12], beat: 0.28, drum: true },
}

/** Every sound is synthesised here; the game ships no audio files. */
export class Audio {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private music!: GainNode
  private noise!: AudioBuffer
  private last = new Map<Sound, number>()
  private scene: Scene = 'hold'
  private nextBeat = 0
  private beat = 0
  private volume = 0.7
  private musicVolume = 0.5
  private paused = false

  /** Browsers only allow sound after a click or key press. */
  unlock() {
    if (this.ctx) {
      // Also after a phone call, which some browsers report as a state of its own.
      if (this.ctx.state !== 'running' && !this.paused) void this.ctx.resume()
      return
    }
    if (typeof AudioContext === 'undefined') return
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.music = ctx.createGain()
    const limit = ctx.createDynamicsCompressor()
    this.music.connect(this.master)
    this.master.connect(limit).connect(ctx.destination)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.setVolume(this.volume, this.musicVolume)
  }
  setVolume(master: number, music: number) {
    this.volume = master
    this.musicVolume = music
    if (!this.ctx) return
    this.master.gain.setTargetAtTime(master * master, this.ctx.currentTime, 0.03)
    this.music.gain.setTargetAtTime(music * music * 0.6, this.ctx.currentTime, 0.1)
  }
  setPaused(paused: boolean) {
    this.paused = paused
    if (paused) void this.ctx?.suspend()
    else void this.ctx?.resume()
  }
  setScene(scene: Scene) {
    this.scene = scene
  }

  private tone(f0: number, f1: number, time: number, gain: number, type: OscillatorType = 'square', delay = 0, out: AudioNode = this.master) {
    const ctx = this.ctx!
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + time)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.012, time / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, t + time)
    o.connect(g).connect(out)
    o.start(t)
    o.stop(t + time + 0.02)
  }
  private hiss(f0: number, f1: number, time: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0, out: AudioNode = this.master) {
    const ctx = this.ctx!
    const t = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    const filter = ctx.createBiquadFilter()
    const g = ctx.createGain()
    src.buffer = this.noise
    src.loop = true
    filter.type = type
    filter.frequency.setValueAtTime(f0, t)
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + time)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + time)
    src.connect(filter).connect(g).connect(out)
    src.start(t, Math.random() * 0.5)
    src.stop(t + time + 0.02)
  }

  play(name: Sound) {
    if (!this.ctx || this.paused || this.volume === 0) return
    // Crowds would otherwise stack the same sound dozens of times.
    const now = this.ctx.currentTime
    if (now - (this.last.get(name) ?? -1) < 0.045) return
    this.last.set(name, now)
    const arp = (notes: number[], step: number, gain: number, type: OscillatorType = 'triangle') => notes.forEach((n, i) => this.tone(n, n, 0.22, gain, type, i * step))
    switch (name) {
      case 'swing': return this.hiss(2400, 700, 0.12, 0.22)
      case 'heavy': this.hiss(1500, 300, 0.2, 0.34); return this.tone(150, 60, 0.18, 0.2, 'triangle')
      case 'hit': this.tone(210, 90, 0.08, 0.16); return this.hiss(1800, 500, 0.06, 0.2)
      case 'crit': this.tone(520, 160, 0.13, 0.2); return this.hiss(3200, 900, 0.1, 0.26)
      case 'hurt': return this.tone(170, 70, 0.2, 0.28, 'sawtooth')
      case 'shoot': this.tone(720, 260, 0.08, 0.09, 'triangle'); return this.hiss(3400, 1800, 0.06, 0.09)
      case 'cannon': this.tone(120, 38, 0.24, 0.42, 'triangle'); return this.hiss(900, 120, 0.2, 0.34, 'lowpass')
      case 'boom': this.tone(95, 28, 0.4, 0.5, 'triangle'); return this.hiss(1300, 80, 0.45, 0.5, 'lowpass')
      case 'frost': this.tone(1500, 800, 0.24, 0.05, 'sine'); return this.hiss(5200, 2400, 0.26, 0.06)
      case 'roll': return this.hiss(700, 260, 0.22, 0.26)
      case 'break': this.tone(80, 30, 0.5, 0.42, 'triangle'); this.hiss(700, 100, 0.55, 0.5, 'lowpass'); return this.hiss(2200, 600, 0.2, 0.18, 'bandpass', 0.08)
      case 'die': return this.tone(300, 60, 0.24, 0.16, 'sawtooth')
      case 'pickup': return this.tone(880, 1320, 0.07, 0.07, 'triangle')
      case 'item': return arp([660, 880, 1320], 0.07, 0.13)
      case 'chest': this.tone(140, 220, 0.18, 0.18, 'sawtooth'); return arp([523, 659, 784, 1046], 0.08, 0.13)
      case 'potion': return arp([392, 523, 659], 0.06, 0.13, 'sine')
      case 'thunder': this.hiss(5200, 300, 0.16, 0.3); return this.tone(110, 34, 0.4, 0.34, 'sawtooth', 0.04)
      case 'lock': this.tone(700, 700, 0.05, 0.09, 'triangle'); return this.tone(1050, 1050, 0.07, 0.09, 'triangle', 0.06)
      case 'relic': this.tone(260, 1100, 0.3, 0.15, 'sawtooth'); return this.hiss(600, 4000, 0.32, 0.18)
      case 'rally': this.tone(196, 294, 0.24, 0.22, 'sawtooth'); return this.tone(294, 294, 0.4, 0.22, 'sawtooth', 0.22)
      case 'deploy': return this.tone(330, 180, 0.09, 0.13)
      case 'gate': this.hiss(420, 90, 0.7, 0.5, 'lowpass'); return this.tone(62, 40, 0.7, 0.4, 'square')
      case 'portal': return arp([262, 392, 523, 784, 1046], 0.11, 0.13, 'sine')
      case 'level': return arp([523, 659, 784, 1046, 1318], 0.08, 0.15)
      case 'down': return this.tone(330, 48, 0.9, 0.3, 'sawtooth')
      case 'click': return this.tone(420, 300, 0.045, 0.1)
      case 'deny': this.tone(170, 150, 0.09, 0.13); return this.tone(140, 120, 0.12, 0.13, 'square', 0.1)
      case 'build': this.tone(180, 110, 0.08, 0.24, 'triangle'); return this.tone(210, 120, 0.09, 0.24, 'triangle', 0.13)
      case 'done': return arp([440, 554, 659], 0.09, 0.14)
      case 'coin': this.tone(990, 990, 0.06, 0.09, 'triangle'); return this.tone(1320, 1320, 0.14, 0.09, 'triangle', 0.06)
      case 'win': return arp([392, 494, 587, 784, 988, 1175], 0.12, 0.17)
      case 'lose': return arp([392, 330, 262, 196], 0.2, 0.17, 'sawtooth')
      case 'horn': this.tone(110, 147, 0.5, 0.3, 'sawtooth'); return this.tone(147, 147, 0.9, 0.3, 'sawtooth', 0.45)
    }
  }

  /** Called every frame: schedules a slow generated tune that follows the scene. */
  tick() {
    if (!this.ctx || this.paused || this.musicVolume === 0) return
    const now = this.ctx.currentTime
    if (now < this.nextBeat) return
    const s = SCALES[this.scene]
    this.nextBeat = Math.max(this.nextBeat, now - 0.05) + s.beat
    const i = this.beat++
    const note = (n: number) => s.root * 2 ** (n / 12)
    if (i % 8 === 0) {
      const low = note(s.notes[[0, 3, 1, 2][(i / 8) % 4]!]!) / 2
      this.tone(low, low, s.beat * 8, 0.14, 'triangle', 0, this.music)
      this.tone(low * 1.5, low * 1.5, s.beat * 7, 0.06, 'sine', 0, this.music)
    }
    if (Math.random() < (s.drum ? 0.55 : 0.4)) {
      const f = note(s.notes[Math.floor(Math.random() * s.notes.length)]!)
      this.tone(f, f, s.beat * 2.2, 0.085, s.drum ? 'square' : 'sine', 0, this.music)
    }
    if (s.drum) {
      if (i % 4 === 0) this.tone(90, 40, 0.18, 0.3, 'triangle', 0, this.music)
      if (i % 4 === 2) this.hiss(2600, 1400, 0.08, 0.1, 'bandpass', 0, this.music)
    }
  }

  dispose() {
    void this.ctx?.close()
    this.ctx = null
  }
}
