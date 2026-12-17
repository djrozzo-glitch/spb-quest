import humble from '../../sikeyrosa/music/lowq-humble-game.mp3?url'
import waves from '../../sikeyrosa/music/lowq-waves-of-light.mp3?url'
import jungle from '../../sikeyrosa/music/420-lowq-jungle-remix-002.mp3?url'
import './soundtrack.css'

// RMS envelopes sampled offline, one bar per 1/72 of the recording.
// Showing the menu shouldn't fetch or decode any music.
const songs = [
  { url: humble, artist: 'lowQ', title: 'Humble game', length: 200.69,
    wave: [3,4,4,4,3,4,4,4,8,8,8,7,8,8,8,8,7,7,7,6,8,7,7,7,5,5,6,4,9,8,10,6,8,7,7,8,7,7,8,6,6,4,6,5,9,8,10,7,9,8,8,7,9,8,8,9,9,8,9,7,9,8,9,9,7,7,7,6,7,7,7,7] },
  { url: waves, artist: 'lowQ', title: 'Waves of light', length: 222.38,
    wave: [4,4,4,4,8,8,8,8,8,8,8,8,8,8,9,8,4,5,5,7,9,9,9,9,8,7,7,10,9,8,8,9,8,8,8,8,8,8,9,3,3,3,5,10,10,10,9,8,7,9,8,8,8,7,7,9,9,9,9,9,7,7,8,8,9,8,8,8,7,7,1,1] },
  { url: jungle, artist: 'Триагрутрика', title: '420 (lowQ jungle remix 002)', length: 234.53,
    wave: [7,7,7,8,9,9,9,9,8,8,9,9,9,9,9,9,9,9,9,9,9,8,8,8,9,9,9,8,8,8,8,9,10,9,9,9,8,8,9,9,9,8,8,9,9,10,9,10,10,10,9,10,8,6,9,9,9,10,9,9,9,9,9,10,10,9,8,9,8,8,9,3] },
]
const key = 'ozerki-soundtrack'
const digits = (n: number) => String(n).padStart(2, '0')
const time = (n: number) => Math.floor(n / 60) + ':' + digits(Math.floor(n % 60))

export function soundtrack() {
  const get = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
  // Only the controls change parents. Keep the same media element (including
  // its gesture permission, current time and buffer) throughout the session.
  const audio = get<HTMLAudioElement>('music')
  const player = get('player')
  const seek = get<HTMLInputElement>('song-seek')
  const volume = get<HTMLInputElement>('song-volume')
  const play = get('song-toggle')
  const mute = get('song-mute')
  const error = get('song-error')
  const stops = player.querySelectorAll('#playhead stop')
  let index = 0
  let paused = false
  let wanted = false
  let lastLevel = volume.valueAsNumber
  let pendingSeek = 0
  let failure = false
  let gain: GainNode | undefined
  let context: AudioContext | undefined
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (Number.isInteger(saved.index) && songs[saved.index]) index = saved.index
    if (Number.isFinite(saved.level)) volume.valueAsNumber = saved.level
    paused = saved.paused === true
  } catch { /* Private browsing can disable storage. */ }

  function save() {
    try { localStorage.setItem(key, JSON.stringify({ index, paused, level: volume.valueAsNumber })) }
    catch { /* Changes still apply for this visit. */ }
  }

  function setVolume() {
    const level = volume.valueAsNumber
    if (level) lastLevel = level
    audio.muted = level === 0
    if (gain && context) gain.gain.setTargetAtTime(level / 100, context.currentTime, .02)
    else audio.volume = level / 100
    player.classList.toggle('muted', !level)
    mute.title = level ? 'Выключить звук музыки' : 'Вернуть звук музыки'
    mute.setAttribute('aria-label', mute.title)
    volume.setAttribute('aria-valuetext', level + '%')
    volume.style.setProperty('--level', level + '%')
  }

  function progress() {
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : songs[index].length
    const elapsed = pendingSeek || audio.currentTime
    const ratio = Math.min(1, elapsed / duration)
    seek.max = String(Math.ceil(duration))
    seek.value = String(Math.round(elapsed))
    const label = time(elapsed) + ' / ' + time(duration)
    get('song-time').textContent = label
    seek.setAttribute('aria-valuetext', label)
    for (const stop of stops) stop.setAttribute('offset', String(ratio))
    player.style.setProperty('--played', ratio * 100 + '%')
  }

  function transport() {
    const playing = !audio.paused && !audio.ended && !failure
    player.classList.toggle('playing', playing)
    const label = playing ? 'Пауза музыки' : 'Включить музыку'
    play.setAttribute('aria-label', label)
    play.title = label + ' · H'
  }

  function showSong() {
    const song = songs[index]
    get('song-artist').textContent = song.artist
    get('song-title').textContent = song.title
    get('song-number').textContent = digits(index + 1) + ' / ' + digits(songs.length)
    player.dataset.track = String(index)
    player.querySelector('#song-wave path')!.setAttribute('d',
      song.wave.map((a,i) => 'M' + (i*3+1) + ' ' + (10-a) + 'v' + (2*a)).join(''))
    progress()
    transport()
  }

  function failed(reason: string) {
    failure = true
    error.textContent = reason
    error.hidden = false
    transport()
  }

  function start() {
    if (document.hidden || !wanted || paused || !audio.paused && !failure) return
    // Some mobile browsers ignore the media volume setter. In that case
    // use a separate gain stage, leaving the board effects untouched.
    if (!context && Math.abs(audio.volume - volume.valueAsNumber / 100) > .001) {
      try {
        context = new AudioContext()
        gain = context.createGain()
        gain.gain.value = volume.valueAsNumber / 100
        context.createMediaElementSource(audio).connect(gain).connect(context.destination)
      } catch { /* Native playback and mute remain available. */ }
    }
    if (context?.state === 'suspended') void context.resume().catch(() => undefined)
    if (!audio.hasAttribute('src') || audio.error) audio.src = songs[index].url
    failure = false
    error.hidden = true
    const track = index
    void audio.play().catch(e => {
      if (e.name === 'AbortError' || track !== index || paused || !wanted || document.hidden) return
      if (e.name === 'NotAllowedError') transport()
      else failed('Трек недоступен. Попробуй ещё раз или переключи трек.')
    })
  }

  function change(step: number) {
    index = (index + step + songs.length) % songs.length
    pendingSeek = 0
    audio.pause()
    audio.src = songs[index].url
    paused = false
    wanted = true
    showSong()
    save()
    start()
  }

  function toggle() {
    paused = !audio.paused && !failure
    wanted = !paused
    if (paused) audio.pause()
    else start()
    save()
  }

  play.onclick = toggle
  player.addEventListener('click', event => {
    // A pointer click on the HUD must leave Space free for the next ollie.
    if (event.detail && player.parentElement?.id === 'music-ride' && document.activeElement instanceof HTMLButtonElement) {
      document.activeElement.blur()
    }
  })
  get('song-prev').onclick = () => change(-1)
  get('song-next').onclick = () => change(1)
  volume.oninput = () => { setVolume(); save() }
  mute.onclick = () => {
    volume.valueAsNumber = volume.valueAsNumber ? 0 : lastLevel
    setVolume()
    save()
  }
  seek.oninput = () => {
    if (audio.readyState >= 1) audio.currentTime = seek.valueAsNumber
    else pendingSeek = seek.valueAsNumber
    progress()
  }
  audio.onloadedmetadata = () => {
    if (pendingSeek) audio.currentTime = pendingSeek
    pendingSeek = 0
    progress()
  }
  audio.ontimeupdate = progress
  audio.onplay = audio.onpause = transport
  audio.onended = () => { if (wanted && !paused) change(1) }
  audio.onerror = () => failed('Не удалось загрузить трек')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio.pause()
    else if (!failure) start()
  })
  // Direct #skate visits have no preceding menu click to unlock playback.
  function unlock(event: Event) {
    if (!failure && !player.contains(event.target as Node)) start()
  }
  window.addEventListener('pointerup', unlock)
  window.addEventListener('keydown', event => {
    if (!['KeyH','KeyB','KeyN'].includes(event.code)) unlock(event)
  })
  setVolume()
  showSong()

  return {
    screen(mode: string, skating: boolean) {
      const slot = get(mode === 'skate' ? 'music-ride' : mode === 'skate-pause' ? 'music-pause' : 'music-menu')
      if (player.parentElement !== slot) slot.append(player)
      if (!skating && mode !== 'intro') {
        wanted = false
        audio.pause()
      } else if (mode === 'skate' && !paused) {
        wanted = true
        if (!failure && navigator.userActivation?.isActive !== false) start()
      }
    },
    key(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return false
      if (!['KeyH','KeyB','KeyN'].includes(event.code)) return false
      if (!event.repeat) {
        if (event.code === 'KeyH') toggle()
        else change(event.code === 'KeyN' ? 1 : -1)
      }
      return true
    },
  }
}
