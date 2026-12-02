import { randomSeed } from '../facade'
import type { Skate } from './skate'

export function skateAudio() {
  let sound: { context: AudioContext; master: GainNode; roll: GainNode; filter: BiquadFilterNode; noise: AudioBuffer } | undefined
  let enabled = true
  let active = false

  function volume() {
    if (sound) sound.master.gain.setTargetAtTime(enabled && active ? .35 : 0, sound.context.currentTime, .10)
  }

  function unlock() {
    if (!enabled) return
    try {
      if (!sound) {
        const context = new AudioContext()
        const master = context.createGain(), roll = context.createGain(), filter = context.createBiquadFilter()
        master.gain.value = 0
        roll.gain.value = 0
        filter.type = 'bandpass'
        filter.Q.value = .55
        filter.frequency.value = 600
        const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate)
        const signal = noise.getChannelData(0), random = randomSeed(20713)
        let pebble = 0
        for (let i = 0; i < signal.length; i++) {
          pebble = pebble * .61 + (random() * 2 - 1) * .39
          signal[i] = pebble * (.70 + .30 * Math.sin(i / 73) * Math.sin(i / 151))
        }
        const source = context.createBufferSource()
        source.buffer = noise
        source.loop = true
        source.connect(filter).connect(roll).connect(master).connect(context.destination)
        source.start()
        sound = { context, master, roll, filter, noise }
      }
      if (sound.context.state !== 'running') void sound.context.resume().catch(() => undefined)
      volume()
    } catch { /* Audio is optional. */ }
  }

  function strike(kind: 'pop' | 'land' | 'crash') {
    if (!sound || !enabled || !active || sound.context.state !== 'running') return
    const { context, master, noise } = sound
    const now = context.currentTime
    const length = kind === 'crash' ? .24 : kind === 'land' ? .13 : .082
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = kind === 'land' ? 980 : kind === 'pop' ? 1920 : 590
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(kind === 'crash' ? .49 : .31, now)
    envelope.gain.exponentialRampToValueAtTime(.001, now + length)
    const source = context.createBufferSource()
    source.buffer = noise
    source.connect(filter).connect(envelope).connect(master)
    source.start(now, .22, length)
    source.onended = () => { filter.disconnect(); envelope.disconnect() }
    const knock = context.createOscillator(), low = context.createGain()
    knock.type = 'triangle'
    knock.frequency.setValueAtTime(kind === 'pop' ? 205 : 120, now)
    knock.frequency.exponentialRampToValueAtTime(53, now + length * .5)
    low.gain.setValueAtTime(kind === 'crash' ? .20 : .075, now)
    low.gain.exponentialRampToValueAtTime(.001, now + length * .58)
    knock.connect(low).connect(master)
    knock.start(now)
    knock.stop(now + length * .6)
    knock.onended = () => low.disconnect()
  }

  return {
    unlock, strike,
    setActive(value: boolean) { active = value; volume() },
    setEnabled(value: boolean, fromGesture = true) { enabled = value; if (value && fromGesture) unlock(); volume() },
    update(board: Skate) {
      if (!sound || sound.context.state !== 'running') return
      const { roll, filter, context } = sound
      const speed = Math.abs(board.speed)
      roll.gain.setTargetAtTime(board.air || board.fall ? 0 : Math.min(.19, speed * .016), context.currentTime, .065)
      filter.frequency.setTargetAtTime(board.rail ? 1850 : 240 + speed * 104, context.currentTime, .11)
      filter.Q.setTargetAtTime(board.rail ? 2.3 : .55, context.currentTime, .11)
    },
  }
}
