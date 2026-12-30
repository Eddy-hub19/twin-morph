/**
 * Звук без файлов: всё синтезируется WebAudio. Фон зависит от главы, источники
 * (вода, течения, кокон, насекомые, обвал) стоят в мире и панорамируются
 * относительно камеры, на события симуляции — короткие отклики.
 */
import type { LevelDefinition } from "@/shared/sim3d/level"
import type { Form, GameEvent, MatchSnapshot, Vec3 } from "@/shared/sim3d/types"

interface Listener {
  position: Vec3
  yaw: number
}

interface Loop {
  gain: GainNode
  pan: StereoPannerNode
  /** Ближайшая к слушателю точка источника и его громкость вблизи. */
  where: (from: Vec3, snapshot: MatchSnapshot) => Vec3 | null
  volume: number
  reach: number
}

const AMBIENCE: Partial<Record<Form, { drone: number; filter: number; chirp: [number, number]; every: number }>> = {
  worm: { drone: 55, filter: 220, chirp: [900, 500], every: 2.6 },
  ant: { drone: 82, filter: 500, chirp: [2400, 2100], every: 1.7 },
  frog: { drone: 98, filter: 900, chirp: [420, 610], every: 1.3 },
  fish: { drone: 46, filter: 160, chirp: [300, 700], every: 1.9 },
  crab: { drone: 62, filter: 700, chirp: [1500, 900], every: 2.2 },
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export class Soundscape {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private loops: Loop[] = []
  private ambient: { stop: () => void } | null = null
  private level: LevelDefinition | null = null
  private nextChirp = 0
  private stepAt = 0
  private wasSwimming = false
  private wasGrounded = true
  public muted = false

  /** Браузер разрешает звук только после жеста пользователя. */
  public readonly unlock = () => {
    if (!this.context) {
      this.context = new AudioContext()
      this.master = this.context.createGain()
      this.master.gain.value = this.muted ? 0 : 0.6
      this.master.connect(this.context.destination)
      const length = this.context.sampleRate * 2
      this.noise = this.context.createBuffer(1, length, this.context.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
      if (this.level) this.enter(this.level)
    }
    void this.context.resume()
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    this.master?.gain.setTargetAtTime(muted ? 0 : 0.6, this.context!.currentTime, 0.05)
  }

  public dispose(): void {
    void this.context?.close()
    this.context = null
    this.loops = []
    this.ambient = null
  }

  public enter(level: LevelDefinition): void {
    this.level = level
    const context = this.context
    if (!context) return
    this.ambient?.stop()
    for (const loop of this.loops) loop.gain.disconnect()
    this.loops = []

    const mood = AMBIENCE[level.form] ?? AMBIENCE.worm!
    const drone = context.createOscillator()
    drone.type = "triangle"
    drone.frequency.value = mood.drone
    const wind = context.createBufferSource()
    wind.buffer = this.noise
    wind.loop = true
    const filter = context.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.value = mood.filter
    const gain = context.createGain()
    gain.gain.value = 0.09
    drone.connect(gain)
    wind.connect(filter).connect(gain)
    gain.connect(this.master!)
    drone.start()
    wind.start()
    this.ambient = {
      stop: () => {
        drone.stop()
        wind.stop()
        gain.disconnect()
      },
    }

    const center = (min: Vec3, max: Vec3) => (from: Vec3) => ({
      x: clamp(from.x, min.x, max.x),
      y: clamp(from.y, min.y, max.y),
      z: clamp(from.z, min.z, max.z),
    })
    for (const current of level.currents ?? [])
      this.addLoop("lowpass", 900, 0.35, 9, (from, s) => (s.objects.flows.includes(current.id) ? center(current.min, current.max)(from) : null))
    for (const hazard of level.hazards) this.addLoop("bandpass", 420, 0.12, 6, center(hazard.min, hazard.max))
    this.addLoop("bandpass", 1900, 0.16, 7, () => level.cocoon.position)
    for (const enemy of level.enemies)
      this.addLoop("highpass", 4200, 0.09, 8, (_, s) => {
        const found = s.enemies.find((e) => e.id === enemy.id)
        return found && !found.stunned ? found : null
      })
    this.addLoop("lowpass", 130, 1.4, 16, (from, s) =>
      s.objects.chase ? { ...from, [s.objects.chase.axis]: s.objects.chase.front } : null,
    )
  }

  private addLoop(type: BiquadFilterType, frequency: number, volume: number, reach: number, where: Loop["where"]): void {
    const context = this.context!
    const source = context.createBufferSource()
    source.buffer = this.noise
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = frequency
    const gain = context.createGain()
    gain.gain.value = 0
    const pan = context.createStereoPanner()
    source.connect(filter).connect(gain).connect(pan).connect(this.master!)
    source.start(0, Math.random() * 2)
    this.loops.push({ gain, pan, where, volume, reach })
  }

  private spatial(listener: Listener, at: Vec3, reach: number): { volume: number; pan: number } {
    const dx = at.x - listener.position.x
    const dy = at.y - listener.position.y
    const dz = at.z - listener.position.z
    const distance = Math.hypot(dx, dy, dz)
    // «Вправо» для камеры с курсом yaw — (-cos, sin).
    const side = (-dx * Math.cos(listener.yaw) + dz * Math.sin(listener.yaw)) / Math.max(distance, 1)
    return { volume: clamp(1 - distance / reach, 0, 1) ** 2, pan: clamp(side, -0.9, 0.9) }
  }

  /** Раз в снапшот: двигает источники, добавляет шаги и фоновые голоса. */
  public update(listener: Listener, snapshot: MatchSnapshot, playerId: string): void {
    const context = this.context
    if (!context || !this.level) return
    const now = context.currentTime
    for (const loop of this.loops) {
      const at = loop.where(listener.position, snapshot)
      const s = at ? this.spatial(listener, at, loop.reach) : { volume: 0, pan: 0 }
      loop.gain.gain.setTargetAtTime(s.volume * loop.volume, now, 0.12)
      loop.pan.pan.setTargetAtTime(s.pan, now, 0.12)
    }

    if (now > this.nextChirp) {
      const mood = AMBIENCE[this.level.form] ?? AMBIENCE.worm!
      this.nextChirp = now + mood.every * (0.6 + Math.random())
      this.tone(mood.chirp[0], mood.chirp[1], 0.12, 0.025, "sine", Math.random() * 1.6 - 0.8)
    }

    const me = snapshot.players.find((p) => p.id === playerId)
    if (!me) return
    if (me.swimming !== this.wasSwimming) this.hiss(900, 0.3, 0.2)
    else if (this.wasGrounded && !me.grounded && me.vy > 3) this.tone(220, 520, 0.14, 0.08, "sine")
    this.wasSwimming = me.swimming
    this.wasGrounded = me.grounded
    const moving = Math.hypot(listener.position.x - this.lastStep.x, listener.position.z - this.lastStep.z)
    if (me.grounded && moving > 0.7 && now > this.stepAt) {
      this.stepAt = now + 0.22
      this.lastStep = { ...listener.position }
      this.hiss(this.level.form === "ant" ? 2600 : 600, 0.05, 0.06)
    }
  }
  private lastStep: Vec3 = { x: 0, y: 0, z: 0 }

  private tone(from: number, to: number, seconds: number, volume: number, type: OscillatorType = "triangle", pan = 0, delay = 0): void {
    const context = this.context
    if (!context || !this.master) return
    const start = context.currentTime + delay
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, start)
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds)
    const gain = context.createGain()
    gain.gain.setValueAtTime(volume, start)
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds)
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    oscillator.connect(gain).connect(panner).connect(this.master)
    oscillator.start(start)
    oscillator.stop(start + seconds)
  }

  private hiss(frequency: number, seconds: number, volume: number, pan = 0): void {
    const context = this.context
    if (!context || !this.master) return
    const source = context.createBufferSource()
    source.buffer = this.noise
    const filter = context.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.value = frequency
    const gain = context.createGain()
    gain.gain.setValueAtTime(volume, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds)
    const panner = context.createStereoPanner()
    panner.pan.value = pan
    source.connect(filter).connect(gain).connect(panner).connect(this.master)
    source.start(0, Math.random())
    source.stop(context.currentTime + seconds)
  }

  private chord(notes: number[], volume = 0.09, pan = 0): void {
    notes.forEach((note, i) => this.tone(note, note, 0.5, volume, "sine", pan, i * 0.09))
  }

  public event(event: GameEvent, listener: Listener, snapshot: MatchSnapshot): void {
    const level = this.level
    if (!this.context || !level) return
    // Откуда звучит: от игрока, клетки или объекта уровня.
    let at: Vec3 = listener.position
    if ("playerId" in event) at = snapshot.players.find((p) => p.id === event.playerId) ?? at
    else if ("enemyId" in event) at = snapshot.enemies.find((e) => e.id === event.enemyId) ?? at
    else if ("cell" in event) {
      const { x, z } = level.size
      at = { x: event.cell % x, y: Math.floor(event.cell / (x * z)), z: Math.floor(event.cell / x) % z }
    } else if ("leverId" in event) at = level.levers.find((l) => l.id === event.leverId)?.position ?? at
    else if ("plateId" in event) at = level.plates.find((l) => l.id === event.plateId)?.position ?? at
    else if ("gateId" in event) at = level.gates.find((g) => g.id === event.gateId)?.cells[0] ?? at
    else if ("socketId" in event) at = level.sockets.find((s) => s.id === event.socketId)?.position ?? at
    const { volume, pan } = this.spatial(listener, at, 18)
    if (volume <= 0.01 && !["chaseStarted", "metamorphosis", "checkpoint"].includes(event.type)) return

    switch (event.type) {
      case "digHit": return this.hiss(500, 0.08, 0.3 * volume, pan)
      case "cellDestroyed": return this.hiss(280, 0.28, 0.5 * volume, pan)
      case "crumble": return this.hiss(180, 0.6, 0.6 * volume, pan)
      case "lever": return this.tone(180, 90, 0.18, 0.3 * volume, "square", pan)
      case "plate": return this.tone(event.pressed ? 260 : 200, event.pressed ? 200 : 260, 0.12, 0.2 * volume, "square", pan)
      case "gateOpened": return this.tone(70, 130, 0.9, 0.3 * volume, "sawtooth", pan)
      case "gateClosed": return this.tone(120, 60, 0.6, 0.25 * volume, "sawtooth", pan)
      case "socketFilled": return this.chord([392, 523, 659], 0.12 * volume, pan)
      case "crystal": return this.chord([880, 1175, 1568], 0.08)
      case "checkpoint": return this.chord([523, 659, 784], 0.07)
      case "downed": return this.tone(400, 90, 0.5, 0.3 * volume, "sawtooth", pan)
      case "revived": return this.chord([330, 440, 660], 0.12 * volume, pan)
      case "respawned": return this.tone(200, 600, 0.3, 0.15 * volume, "sine", pan)
      case "tongue": return this.tone(700, event.hit ? 180 : 500, 0.16, 0.25 * volume, "triangle", pan)
      case "dash": return this.hiss(1300, 0.25, 0.35 * volume, pan)
      case "stunned": return this.tone(1200, 300, 0.35, 0.2 * volume, "square", pan)
      case "emote": return this.chord([660, 880], 0.1 * volume, pan)
      case "chaseStarted": return this.tone(60, 40, 1.6, 0.5, "sawtooth")
      case "chaseReset": return this.tone(90, 45, 0.8, 0.35, "sawtooth")
      case "metamorphosis": return this.chord([262, 330, 392, 523, 659, 784, 1047], 0.14)
    }
  }
}
