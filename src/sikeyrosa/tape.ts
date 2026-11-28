export async function playTape() {
  const audio = new AudioContext()
  await audio.resume()
  const start = audio.currentTime + .09
  const beat = .465
  const output = audio.createGain()
  output.gain.value = .27
  output.connect(audio.destination)

  function voice(at: number, length: number, type: OscillatorType, frequency: number, end: number, volume: number) {
    const oscillator = audio.createOscillator()
    const envelope = audio.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, at)
    oscillator.frequency.exponentialRampToValueAtTime(end, at + length)
    envelope.gain.setValueAtTime(.001, at)
    envelope.gain.exponentialRampToValueAtTime(volume, at + .011)
    envelope.gain.exponentialRampToValueAtTime(.001, at + length)
    oscillator.connect(envelope)
    envelope.connect(output)
    oscillator.start(at)
    oscillator.stop(at + length + .01)
  }

  const bass = [55, 55, 65.41, 49, 55, 55, 73.42, 65.41]
  const melody = [220, 261.63, 293.66, 329.63, 349.23, 293.66, 261.63, 196]
  for (let step = 0; step < 32; step++) {
    const at = start + step * beat / 2
    if (step % 2 === 0) voice(at, .23, 'sine', 108, 37, .72)
    else voice(at, .11, 'triangle', 7400, 3300, .075)
    const f = bass[Math.floor(step / 4)]
    voice(at + .065, .21, 'triangle', f, f, .27)
    if (step % 4 !== 0) {
      const note = melody[(step + Math.floor(step / 4)) % melody.length]
      voice(at + .03, .20, 'sine', note, note, .14)
    }
  }

  const knock = start + beat * 16 + .36
  voice(knock, .13, 'triangle', 178, 81, .13)
  voice(knock + .18, .12, 'triangle', 164, 79, .11)
  voice(knock + .50, .31, 'triangle', 151, 62, .095)

  return new Promise<void>(resolve => {
    window.setTimeout(() => { void audio.close(); resolve() }, (beat * 16 + 1.55) * 1000)
  })
}
