import type { PerspectiveCamera, Vector3 } from 'three'

type Speaker = {
  source: AudioBufferSourceNode
  channel: GainNode
  door: BiquadFilterNode
  volume: GainNode
}

function makeLoop(context: AudioContext) {
  const rate = 24_000
  const beat = 60 / 135
  const buffer = context.createBuffer(1, Math.round(rate * beat * 32), rate)
  const samples = buffer.getChannelData(0)
  let seed = 7246
  const noise = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  const tau = Math.PI * 2

  function stamp(at: number, seconds: number, voice: (time: number) => number) {
    const offset = Math.round(at * beat * rate)
    for (let sample = 0; sample < seconds * rate; sample++) {
      samples[(offset + sample) % samples.length] += voice(sample / rate)
    }
  }

  function kick(at: number) {
    stamp(at, 0.22, (t) =>
      Math.sin(tau * (51 * t + 10.3 * (1 - Math.exp(-16 * t)))) * Math.exp(-19 * t) * 0.93 +
      noise() * Math.exp(-125 * t) * 0.085,
    )
  }

  function snare(at: number) {
    let previous = 0
    stamp(at, 0.18, (t) => {
      const current = noise()
      const high = current - previous * 0.71
      previous = current
      return high * Math.exp(-26 * t) * 0.42 +
        Math.sin(tau * (174 * t + 1.4 * (1 - Math.exp(-47 * t)))) * Math.exp(-29 * t) * 0.24
    })
  }

  function hat(at: number, accent: boolean) {
    let previous = 0
    stamp(at, accent ? 0.091 : 0.046, (t) => {
      const current = noise()
      const high = current - previous
      previous = current
      return high * Math.exp(-(accent ? 46 : 78) * t) * (accent ? 0.14 : 0.078)
    })
  }

  function acid(at: number, frequency: number, accented: boolean) {
    const duration = beat * (accented ? 0.43 : 0.25)
    stamp(at, duration, (t) => {
      const phase = tau * frequency * t
      const decay = Math.exp(-9.5 * t)
      const resonance = 0.04 * Math.sin(phase * (accented ? 9 : 6)) * Math.exp(-25 * t)
      const attack = Math.min(1, t * 150)
      const release = Math.min(1, (duration - t) * 50)
      const saw = Math.sin(phase) * 0.19 + Math.sin(phase * 2) * 0.075 + Math.sin(phase * 3) * 0.04
      return (saw * decay + resonance) * attack * release
    })
  }

  const pattern = [43.65, 0, 43.65, 87.31, 0, 43.65, 65.41, 0, 43.65, 0, 51.91, 43.65, 0, 103.83, 0, 65.41]
  for (let bar = 0; bar < 8; bar++) {
    const at = bar * 4
    for (let pulse = 0; pulse < 4; pulse++) kick(at + pulse)
    snare(at + 1)
    snare(at + 3)
    for (let step = 0; step < 8; step++) hat(at + step / 2 + (step % 2 ? 0.014 : 0), step % 2 === 1)
    for (const [step, frequency] of pattern.entries()) {
      if (frequency) acid(at + step / 4, frequency * (bar % 4 === 3 ? 0.89 : 1), step % 4 === 3)
    }
  }
  for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh(samples[i] * 1.1) * 0.73
  return buffer
}

export class ClubAudio {
  private context?: AudioContext
  private master?: GainNode
  private speakers: Speaker[] = []
  private muted = false
  private paused = false

  constructor(private positions: Vector3[]) {}

  async start() {
    if (typeof AudioContext === 'undefined') return
    if (this.context) {
      await this.context.resume()
      return
    }
    const context = new AudioContext()
    const master = context.createGain()
    const compressor = context.createDynamicsCompressor()
    master.gain.value = this.muted || this.paused ? 0 : 0.48
    master.connect(compressor)
    compressor.connect(context.destination)
    this.context = context
    this.master = master

    const loop = makeLoop(context)
    const start = context.currentTime + 0.06
    this.speakers = this.positions.map((position) => {
      const source = context.createBufferSource()
      source.buffer = loop
      source.loop = true
      const channel = context.createGain()
      channel.gain.value = 0
      const volume = context.createGain()
      volume.gain.value = 0
      const door = context.createBiquadFilter()
      door.type = 'lowpass'
      door.frequency.value = 210
      door.Q.value = 0.32
      const panner = context.createPanner()
      panner.panningModel = 'HRTF'
      panner.distanceModel = 'inverse'
      panner.refDistance = 2.8
      panner.rolloffFactor = 0.49
      panner.positionX.value = position.x
      panner.positionY.value = position.y
      panner.positionZ.value = position.z
      source.connect(channel).connect(door).connect(volume).connect(panner).connect(master)
      source.start(start)
      return { source, channel, door, volume }
    })
    await context.resume()
  }

  setMuted(muted: boolean) {
    this.muted = muted
    this.updateMaster()
  }

  setPaused(paused: boolean) {
    this.paused = paused
    this.updateMaster()
  }

  private updateMaster() {
    if (!this.master || !this.context) return
    this.master.gain.setTargetAtTime(this.muted || this.paused ? 0 : 0.48, this.context.currentTime, 0.045)
  }

  click(kind: 'door' | 'cable' | 'switch') {
    if (!this.context || !this.master) return
    const ctx = this.context
    const oscillator = ctx.createOscillator()
    const envelope = ctx.createGain()
    const now = ctx.currentTime
    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(kind === 'door' ? 125 : 630, now)
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'door' ? 36 : 170, now + 0.08)
    envelope.gain.setValueAtTime(0.33, now)
    envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.13)
    oscillator.connect(envelope).connect(this.master)
    oscillator.start(now)
    oscillator.stop(now + 0.14)
  }

  update(camera: PerspectiveCamera, yaw: number, pitch: number, doorOpen: number, rightOn: boolean) {
    if (!this.context || !this.speakers.length) return
    const { listener, currentTime } = this.context
    const x = -Math.sin(yaw) * Math.cos(pitch)
    const y = Math.sin(pitch)
    const z = -Math.cos(yaw) * Math.cos(pitch)
    const values: [AudioParam, number][] = [
      [listener.positionX, camera.position.x], [listener.positionY, camera.position.y],
      [listener.positionZ, camera.position.z], [listener.forwardX, x], [listener.forwardY, y],
      [listener.forwardZ, z], [listener.upX, Math.sin(yaw) * Math.sin(pitch)],
      [listener.upY, Math.cos(pitch)], [listener.upZ, Math.cos(yaw) * Math.sin(pitch)],
    ]
    for (const [parameter, value] of values) parameter.setTargetAtTime(value, currentTime, 0.03)

    const inside = camera.position.z < 2.28
    for (const [index, speaker] of this.speakers.entries()) {
      speaker.channel.gain.setTargetAtTime(index === 0 || rightOn ? 1 : 0, currentTime, 0.08)
      speaker.door.frequency.setTargetAtTime(inside ? 9700 : 205 + doorOpen * 830, currentTime, 0.095)
      speaker.volume.gain.setTargetAtTime(inside ? 0.72 : 0.33 + doorOpen * 0.09, currentTime, 0.095)
    }
  }
}
