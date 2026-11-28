import { randomSeed } from '../facade'
import type { Creature } from './folklore'

export function streetAudio() {
  let audio: AudioContext | undefined
  let output: GainNode | undefined
  let enabled = true
  let walking = false

  function update() {
    if (audio && output) output.gain.setTargetAtTime(enabled && walking ? .23 : 0, audio.currentTime, .16)
  }

  function start() {
    if (!enabled) return
    try {
      if (!audio) {
        const context = new AudioContext()
        const volume = context.createGain()
        volume.gain.value = 0
        volume.connect(context.destination)

        const length = context.sampleRate * 4
        const background = context.createBuffer(1, length, context.sampleRate)
        const signal = background.getChannelData(0)
        const random = randomSeed(143519)
        let low = 0
        for (let i = 0; i < length; i++) {
          low = .989 * low + (random() * 2 - 1) * .011
          signal[i] = low * (.70 + .30 * Math.cos(i / length * Math.PI * 2))
        }
        const breeze = context.createBufferSource()
        breeze.buffer = background
        breeze.loop = true
        const filter = context.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 390
        breeze.connect(filter).connect(volume)
        breeze.start()
        audio = context
        output = volume
      }
      void audio.resume().catch(() => undefined)
      update()
    } catch {
      // The encounter captions still work if sound cannot be initialized.
    }
  }

  function cue(kind: Creature, direction: number) {
    const context = audio, volume = output
    if (!enabled || !walking || !context || !volume || context.state !== 'running') return
    const location = context.createStereoPanner()
    location.pan.value = Math.max(-.85, Math.min(.85, direction))
    location.connect(volume)
    const notes: Record<Creature, readonly [delay: number, pitch: number, end: number, length: number, type: OscillatorType][]> = {
      conductor: [[0, 420, 171, .09, 'triangle'], [.18, 310, 153, .09, 'triangle'], [.46, 299, 120, .26, 'triangle']],
      domovoi: [[0, 328, 95, .11, 'triangle'], [.19, 285, 103, .13, 'triangle'], [.65, 1471, 1220, .36, 'sine']],
      leshy: [[0, 147, 71, .31, 'triangle'], [.21, 510, 211, .17, 'triangle'], [.58, 84, 66, .80, 'sine']],
      waterman: [[0, 172, 371, .26, 'sine'], [.29, 186, 332, .27, 'sine'], [.61, 127, 209, .37, 'sine']],
    }
    const voices = notes[kind]
    voices.forEach(([delay, pitch, end, length, type], index) => {
      const at = context.currentTime + .05 + delay
      const tone = context.createOscillator()
      const envelope = context.createGain()
      tone.type = type
      tone.frequency.setValueAtTime(pitch, at)
      tone.frequency.exponentialRampToValueAtTime(end, at + length)
      envelope.gain.setValueAtTime(.001, at)
      envelope.gain.exponentialRampToValueAtTime(.14, at + .026)
      envelope.gain.exponentialRampToValueAtTime(.001, at + length)
      tone.connect(envelope).connect(location)
      tone.start(at)
      tone.stop(at + length + .02)
      if (index === voices.length - 1) tone.onended = () => location.disconnect()
    })
  }

  return {
    start, cue,
    walk(active: boolean) { walking = active; update() },
    toggle() { enabled = !enabled; if (enabled) start(); update(); return enabled },
  }
}
