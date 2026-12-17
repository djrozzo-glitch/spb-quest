import * as T from 'three'
import { spawn, stages, type Stage } from './district'
import { tales, type Tale } from './folklore'
import { streetAudio } from './street-audio'
import { districtMap } from './map'
import { playTape } from './tape'
import { buildWorld } from './world'
import authored from './assets/district-layout.json'
import { cityBlocks, installArt, lighting } from './workshop'
import { rideHeight, skateSpots, southYard, startSkate, updateSkate, type Skate } from './skate'
import { skateView, type SkateCamera } from './skate-view'
import { skateSession, type challenges, type RideResult } from './skate-session'
import { skateInterface } from './skate-interface'
import { skateKey, skateTouch, type SkateAction } from './skate-controls'
import { skateReplay } from './skate-replay'
import { rideGuide, yardAlbum } from './ride-guide'
import { skateAudio } from './skate-audio'
import type { SkateSky } from './sky'
import { mappedCollision, type Blocked } from './street-collision'
import './style.css'
import './ride-style.css'
import { soundtrack } from './soundtrack'

const get = <Element extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as Element
const sceneView = get('view')
sceneView.tabIndex = -1
const hud = get('hud')
const rideHud = get('skate-hud')
const rideMini = get<HTMLCanvasElement>('skate-minimap')
const walkingMap = get<HTMLCanvasElement>('street-map')
const minimap = get<HTMLCanvasElement>('minimap')
const chart = get<HTMLCanvasElement>('map-canvas')
const notice = get('fallback-notice')
const switchView = get<HTMLButtonElement>('switch-view')
const collect = get<HTMLButtonElement>('collect')
const options = get('options')
const feedback = get('answer-feedback')
const inspectButton = get<HTMLButtonElement>('inspect-button')
const drawMap = districtMap()
const ambience = streetAudio()
const rideAudio = skateAudio()
const music = soundtrack()
const session = skateSession()
const rideUI = skateInterface(session)
const replay = skateReplay()
const guide = rideGuide(get('skate-practice'), get('skate-practice-skip'), get('skate-practice-next'),
  () => sceneView.focus({ preventScroll: true }))
const witnessed = new Set<Tale>()
const heard = new Set<Tale>()
const cueText = get('spirit-cue')
const actionLabel = get('inspect-label')
const views = ['intro', 'pause', 'notebook', 'map', 'interaction', 'encounter', 'complete', 'skate-pause', 'skate-desk', 'skate-result', 'skate-replay'] as const
const panels = Object.fromEntries(views.map(name => [name, get(name)]))
type Mode = typeof views[number] | 'walk' | 'skate'
type Challenge = typeof challenges[number]

const held = new Set<string>()
const arrows = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'ShiftLeft', 'ShiftRight'])
const camera = new T.PerspectiveCamera(64, 1, .075, 2700)
camera.rotation.order = 'YXZ'
const player = { x: spawn[0], y: 1.66, z: spawn[1], yaw: Math.PI / 2, pitch: -.055 }
let renderer: T.WebGLRenderer | undefined
let world: ReturnType<typeof buildWorld> | undefined
const isBlocked: Blocked = (x, z, y, radius) => (world?.blocked ?? mappedCollision)(x, z, y, radius)
let rideView: ReturnType<typeof skateView> | undefined
let skating = false
let redrawSkate = true
let visibleBlocks: ReturnType<typeof cityBlocks> | undefined
let board = startSkate()
let spotIndex = 0
let startMarker: Pick<Skate, 'x' | 'z' | 'yaw'> | undefined
const actions: SkateAction[] = []
function queueTrick(action: SkateAction) {
  if (actions.length < 2) actions.push(action)
}
let orbit = .21
let latestResult: RideResult | undefined
let returnFromDesk: 'skate' | 'skate-pause' | 'skate-result' = 'skate'
let playback: { from: 'skate-pause' | 'skate-result'; time: number; playing: boolean } | undefined
const replaySeek = get<HTMLInputElement>('skate-replay-seek')
const weatherControl = get<HTMLSelectElement>('skate-weather')
const cameraControl = get<HTMLSelectElement>('skate-camera')
const audioControl = get<HTMLInputElement>('skate-audio')
const cameraModes: readonly SkateCamera[] = ['follow', 'low', 'pov']
let webglAvailable = false
let overhead = false
let mode: Mode = 'intro'
let quest = false
let stageIndex = 0
let answered = false
let hadLock = false
let drag: { id: number; x: number; y: number } | undefined
let elapsedWalk = 0
let nextMap = 0
let last = performance.now()
const touchRide = skateTouch(get('skate-touch'), () => mode === 'skate', queueTrick)

try {
  const settings = JSON.parse(localStorage.getItem('sikeyrosa-skate-settings') ?? '{}')
  if (settings.lighting === 2 && ['evening', 'day', 'overcast', 'dusk'].includes(settings.sky)) weatherControl.value = settings.sky
  if (cameraModes.includes(settings.camera)) cameraControl.value = settings.camera
  if (typeof settings.audio === 'boolean') audioControl.checked = settings.audio
} catch { /* Defaults still work without browser storage. */ }
rideAudio.setEnabled(audioControl.checked, false)

function saveRideSettings() {
  try { localStorage.setItem('sikeyrosa-skate-settings', JSON.stringify({
    lighting: 2, sky: weatherControl.value, camera: cameraControl.value, audio: audioControl.checked,
  })) } catch { /* Settings still apply for the current visit. */ }
}
const rideCamera = () => cameraControl.value as SkateCamera

function setView(chooseMap: boolean) {
  overhead = chooseMap || !webglAvailable
  walkingMap.hidden = !overhead
  if (renderer) renderer.domElement.hidden = overhead
  switchView.disabled = !webglAvailable
  switchView.textContent = overhead && webglAvailable ? 'Вернуться в 3D' : 'Вид сверху'
  switchView.setAttribute('aria-pressed', String(overhead))
  notice.hidden = webglAvailable
  get('reticle').hidden = overhead
  redrawSkate = true
  nextMap = 0
}

function resize() {
  camera.aspect = Math.max(1, sceneView.clientWidth) / Math.max(1, sceneView.clientHeight)
  camera.updateProjectionMatrix()
  renderer?.setSize(sceneView.clientWidth, sceneView.clientHeight, false)
  redrawSkate = true
  nextMap = 0
}

try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.19
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  world = buildWorld(false, authored.houses)
  rideView = skateView(world.scene, world.skatePavement, world.blocked)
  visibleBlocks = cityBlocks(world.scene)
  lighting(world.scene)
  void installArt(world, rideView).then(() => { redrawSkate = true })
    .catch(error => console.warn('Using street and ramp fallback geometry',error))
  sceneView.prepend(renderer.domElement)
  renderer.domElement.setAttribute('aria-label', 'Трёхмерный вид улицы')
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    webglAvailable = false
    setView(true)
  })
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    webglAvailable = true
    setView(overhead)
  })
  webglAvailable = true
} catch (error) {
  console.warn('3D view unavailable', error)
  renderer?.dispose()
  renderer = undefined
  world = undefined
}
const album = yardAlbum(world?.finds ?? [])
setView(!webglAvailable)
window.addEventListener('resize', resize)
resize()

function grabPointer() {
  if (overhead || matchMedia('(pointer: coarse)').matches || !renderer?.domElement.requestPointerLock || document.pointerLockElement) return
  try {
    const attempt = renderer.domElement.requestPointerLock()
    if (attempt) void attempt.catch(() => undefined)
  } catch {
    // Arrow keys and dragging also rotate the view.
  }
}

const distanceFrom = (stage: Stage) => Math.hypot(player.x - stage.at[0], player.z - stage.at[1])
const active = () => quest ? stages[stageIndex] : undefined
const isClose = (stage: Stage) => distanceFrom(stage) <= 9.25
const rangeTo = (tale: Tale) => Math.hypot(player.x - tale.at[0], player.z - tale.at[1])
const nearTale = () => tales.find(tale => rangeTo(tale) <= 7.75)
const compass = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ']

function refreshObjective() {
  const stage = active()
  const nearby = stages.find(entry => distanceFrom(entry) < 36)
  get('location-text').textContent = nearby?.place ?? 'Улица Сикейроса'
  get('progress-text').textContent = stage ? `Точка ${stageIndex + 1} из ${stages.length} · ${stage.place}` : 'Свободная прогулка'
  const text = stage?.clue ?? 'Пройди вдоль Сикейроса, сверни во дворы или спустись к озеру. В записке сохраняются встречи.'
  if (get('objective-text').textContent !== text) get('objective-text').textContent = text
  const questReady = Boolean(stage && isClose(stage))
  const close = nearTale()
  const tale = tales.find(tale => rangeTo(tale) <= 17)
  const cue = tale?.cue ?? ''
  if (cueText.textContent !== cue) cueText.textContent = cue
  cueText.hidden = !cue
  inspectButton.hidden = !questReady && !close
  actionLabel.textContent = questReady || !close ? 'Осмотреть' : 'Прислушаться'
  if (tale && !heard.has(tale)) {
    const dx = tale.at[0] - player.x, dz = tale.at[1] - player.z
    ambience.cue(tale.kind, (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / Math.max(1, rangeTo(tale)))
    heard.add(tale)
  }
  const bearing = stage ? Math.atan2(stage.at[0] - player.x, player.z - stage.at[1]) : 0
  const direction = compass[T.MathUtils.euclideanModulo(Math.round(bearing / (Math.PI / 4)), 8)]
  get('distance').textContent = stage ? `До точки · ${Math.round(distanceFrom(stage))} м · ${direction}` : ''
  if (world) world.markers.forEach((marker, index) => { marker.visible = Boolean(stage) && index === stageIndex })
}

function screen(next: Mode) {
  mode = next
  redrawSkate = true
  ambience.walk(mode === 'walk')
  rideAudio.setActive(mode === 'skate')
  music.screen(mode, skating)
  clearInput()
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== mode
  hud.hidden = mode !== 'walk'
  rideHud.hidden = mode !== 'skate'
  sceneView.classList.toggle('riding', mode === 'skate')
  rideHud.classList.remove('keyboard-ride')
  if (mode !== 'walk' && document.pointerLockElement) document.exitPointerLock()
  if (mode === 'walk') refreshObjective()
  else if (mode === 'skate') sceneView.focus({ preventScroll: true })
  else if (mode === 'pause') get('resume').focus()
  else if (mode === 'skate-pause') {
    get<HTMLButtonElement>('skate-watch').disabled = replay.length < .6 || overhead
    get('skate-cancel-attempt').hidden = !session.attempt
    get('skate-train').hidden = Boolean(session.attempt)
    get('skate-resume').focus()
  } else if (mode === 'skate-desk') get('skate-challenge-list').querySelector('button')?.focus()
  else if (mode === 'skate-result') get('skate-result-retry').focus()
  else if (mode === 'skate-replay') get('skate-replay-close').focus()
  else if (mode === 'map') get('close-map').focus()
  else if (mode === 'notebook') get('close-notebook').focus()
  else if (mode === 'encounter') get('close-encounter').focus()
  else if (mode === 'interaction') {
    (options.querySelector('button') ?? collect).focus()
  } else if (mode === 'complete') get('listen').focus()
  nextMap = 0
}

function toggleSkate(enabled: boolean) {
  skating = enabled
  world?.setSkating(enabled, weatherControl.value as SkateSky)
  if (rideView) rideView.root.visible = enabled
  if (!enabled) {
    camera.fov = 64
    camera.updateProjectionMatrix()
  }
}

function resetRide(index: number, challenge?: Challenge, marker?: typeof startMarker) {
  board = startSkate(index)
  if (challenge?.id === 'esenina-rail') {
    const rail = skateSpots[index].rails[0]
    board.x = board.clearX = rail.x - 10.8
    board.z = board.clearZ = rail.z
  } else if (challenge?.id === 'school-manual') {
    board.x = board.clearX = 863
    board.z = board.clearZ = -59.5
  } else if (marker && !challenge) {
    board.x = board.clearX = marker.x
    board.z = board.clearZ = marker.z
    board.yaw = marker.yaw
    board.y = rideHeight(board.x, board.z)
  }
  spotIndex = index
  actions.length = 0
  touchRide.reset()
  session.restartLine()
  if (challenge) session.start(challenge)
  rideUI.clear()
  replay.clear()
  orbit = .21
  rideView?.render(camera, board, orbit, 0, true, rideCamera())
  nextMap = 0
}

function loadRider() {
  void rideView?.loadDefault().then(() => {
    if (rideView) lighting(rideView.rider)
    redrawSkate = true
  })
}

function beginRide(marker?: typeof startMarker) {
  toggleSkate(true)
  loadRider()
  if (webglAvailable) setView(false)
  session.reset()
  startMarker = marker
  resetRide(0, undefined, marker)
  guide.start()
  screen('skate')
}

function markStart() {
  if (session.attempt) { session.message('Метка доступна в свободном катании'); return }
  if (board.air || board.fall || board.rail) { session.message('Сначала приземлись'); return }
  startMarker = { x: board.x, z: board.z, yaw: board.yaw }
  session.message('Старт отмечен · R вернуться')
}

function startChallenge(challenge: Challenge) {
  startMarker = undefined
  guide.dismiss()
  resetRide(challenge.spot, challenge)
  screen('skate')
}

function openDesk() {
  returnFromDesk = mode === 'skate-pause' || mode === 'skate-result' ? mode : 'skate'
  rideUI.desk(startChallenge)
  screen('skate-desk')
}

function showRideResult(result: RideResult | undefined) {
  if (!result) return
  latestResult = result
  rideUI.result(result)
  get<HTMLButtonElement>('skate-result-watch').disabled = replay.length < .6 || overhead
  screen('skate-result')
}

function openReplay() {
  if ((mode !== 'skate-pause' && mode !== 'skate-result') || overhead || replay.length < .6) return
  playback = { from: mode, time: 0, playing: true }
  replaySeek.max = String(replay.length)
  replaySeek.value = '0'
  get('skate-replay-toggle').textContent = 'Пауза'
  screen('skate-replay')
}

function closeReplay() {
  if (!playback) return
  const source = playback.from
  playback = undefined
  rideView?.render(camera, board, orbit, 0, true, rideCamera())
  screen(source)
}

const cover = startSkate()
function menuScene() {
  if (!rideView || !world) return
  if (webglAvailable && overhead) setView(false)
  world.setSkating(true,'evening')
  rideView.root.visible = true
  loadRider()
}

function coverCamera() {
  // Leave the left of the park open for the menu, even on a narrow phone.
  rideView?.render(camera, cover, 0, 0, true)
  const narrow = camera.aspect < 1
  const offset = Math.atan((narrow ? .56 : .42) * camera.aspect * .625)
  const distance = narrow ? 3.65 : 2.45
  const facing = .56
  camera.position.set(cover.x - distance*Math.cos(facing), .64, cover.z - distance*Math.sin(facing))
  camera.rotation.set(narrow ? -.03 : .115, -Math.PI/2 - facing + offset, 0, 'YXZ')
}

function backToMenu() {
  toggleSkate(false)
  menuScene()
  quest = false
  player.x = spawn[0]; player.z = spawn[1]; player.y = 1.66
  player.yaw = Math.PI / 2; player.pitch = -.055
  if (location.hash === '#skate') history.replaceState(null, '', location.pathname + location.search)
  screen('intro')
}

function begin(asQuest: boolean) {
  toggleSkate(false)
  player.x = spawn[0]; player.z = spawn[1]; player.y = 1.66
  player.yaw = Math.PI / 2; player.pitch = -.055
  stageIndex = 0
  quest = asQuest
  elapsedWalk = 0
  get('sound-message').textContent = ''
  witnessed.clear()
  heard.clear()
  ambience.start()
  screen('walk')
  grabPointer()
}

function continueWalk() {
  screen('walk')
  grabPointer()
}

function openNotebook() {
  if (mode !== 'walk') return
  get('note-clue').textContent = quest ? active()?.clue ?? 'Кассета собрана.' : ''
  const list = stages.slice(0, stageIndex).map(stage => {
    const item = document.createElement('li')
    item.textContent = stage.item
    return item
  })
  if (!list.length && quest) {
    const item = document.createElement('li')
    item.textContent = 'Пока ничего не найдено.'
    list.push(item)
  }
  get('inventory').replaceChildren(...list)
  get('inventory').hidden = !quest && !list.length
  const accounts = [...witnessed].map(tale => {
    const item = document.createElement('li')
    item.textContent = tale.note
    return item
  })
  if (!accounts.length) {
    const item = document.createElement('li')
    item.textContent = 'Пока никто не отозвался.'
    accounts.push(item)
  }
  get('sightings').replaceChildren(...accounts)
  screen('notebook')
}

function openMap() {
  if (mode !== 'walk' && mode !== 'skate') return
  get('route-list').hidden = skating
  get('skate-map-info').hidden = !skating
  if (skating && album.finds.length) {
    get('skate-album').hidden = false
    get('skate-album-count').textContent = `Дворовые находки · ${album.found.size} из ${album.finds.length}`
    get('skate-album-list').replaceChildren(...album.finds.map(({ id, title, at }) => {
      const item = document.createElement('li')
      const found = album.found.has(id)
      item.toggleAttribute('data-found', found)
      item.textContent = found ? title : `Не осмотрено · ${Math.round(Math.hypot(board.x - at[0], board.z - at[1]))} м`
      return item
    }))
  }
  get('close-map').textContent = skating ? 'Продолжить кататься' : 'Вернуться на улицу'
  const list = skating ? [] : stages.map((entry, index) => {
    const item = document.createElement('li')
    item.textContent = entry.place
    if (quest && index === stageIndex) item.setAttribute('data-active', '')
    if (quest && index < stageIndex) item.setAttribute('data-done', '')
    return item
  })
  get('route-list').replaceChildren(...list)
  screen('map')
}

function inspect() {
  if (mode !== 'walk') return
  const stage = active()
  if (!stage || !isClose(stage)) {
    const tale = nearTale()
    if (tale) {
      witnessed.add(tale)
      get('encounter-place').textContent = tale.place
      get('encounter-title').textContent = tale.name
      get('encounter-line').textContent = tale.line
      screen('encounter')
    }
    return
  }
  get('interaction-place').textContent = stage.place
  get('interaction-title').textContent = stage.title
  get('interaction-story').textContent = stage.story
  get('question').hidden = !stage.options
  get('prompt').textContent = stage.question ?? ''
  collect.textContent = stage.take
  answered = !stage.options
  collect.disabled = !answered
  feedback.textContent = ''
  const buttons = (stage.options ?? []).map((label, index) => {
    const button = document.createElement('button')
    button.textContent = label
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      if (mode !== 'interaction' || stage !== active()) return
      answered = index === stage.answer
      for (const choice of buttons) choice.setAttribute('aria-pressed', String(choice === button))
      feedback.textContent = answered ? 'Верно.' : stage.hint ?? 'Попробуй ещё раз.'
      collect.disabled = !answered
      if (answered) collect.focus()
    }
    return button
  })
  options.replaceChildren(...buttons)
  screen('interaction')
}

function finishInteraction() {
  if (mode !== 'interaction' || !active() || !answered) return
  stageIndex++
  if (stageIndex === stages.length) {
    world?.markers.forEach(marker => { marker.visible = false })
    screen('complete')
  } else continueWalk()
}

function look(dx: number, dy: number, speed: number) {
  player.yaw = T.MathUtils.euclideanModulo(player.yaw - dx * speed + Math.PI, Math.PI * 2) - Math.PI
  player.pitch = T.MathUtils.clamp(player.pitch - dy * speed, -1.17, 1.17)
}

function move(delta: number) {
  const strafe = Number(held.has('KeyD')) - Number(held.has('KeyA'))
  const forward = Number(held.has('KeyW') || held.has('ArrowUp')) - Number(held.has('KeyS') || held.has('ArrowDown'))
  const turn = Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft'))
  const tilt = Number(held.has('PageDown')) - Number(held.has('PageUp'))
  if (turn || tilt) look(turn * 1.96, tilt * 1.36, delta)
  if (strafe || forward) {
    const speed = held.has('ShiftLeft') || held.has('ShiftRight') ? 8.7 : 5.15
    const step = speed * delta / Math.hypot(strafe, forward)
    const nextX = player.x + (Math.cos(player.yaw) * strafe - Math.sin(player.yaw) * forward) * step
    const nextZ = player.z + (-Math.sin(player.yaw) * strafe - Math.cos(player.yaw) * forward) * step
    if (!isBlocked(nextX, player.z)) player.x = nextX
    if (!isBlocked(player.x, nextZ)) player.z = nextZ
    elapsedWalk += delta * 11
  }
  player.y = T.MathUtils.lerp(player.y, 1.66 + (strafe || forward ? Math.sin(elapsedWalk) * .025 : 0), Math.min(1, delta * 10))
}

get('start-quest').onclick = () => begin(true)
get('free-walk').onclick = () => begin(false)
get('again').onclick = () => begin(true)
get('resume').onclick = continueWalk
get('main-menu').onclick = backToMenu
get('pause-button').onclick = () => screen('pause')
get('map-button').onclick = openMap
get('close-map').onclick = () => skating ? screen('skate') : continueWalk()
get('notebook-button').onclick = openNotebook
get('close-notebook').onclick = continueWalk
inspectButton.onclick = inspect
get('close-interaction').onclick = continueWalk
get('close-encounter').onclick = continueWalk
get('street-sound').onclick = () => {
  const enabled = ambience.toggle()
  get('street-sound').setAttribute('aria-pressed', String(enabled))
  get('street-sound').textContent = enabled ? 'Звуки улицы включены' : 'Звуки улицы выключены'
}
collect.onclick = finishInteraction
switchView.onclick = () => setView(!overhead)
get('keep-walking').onclick = () => { quest = false; continueWalk() }
get('start-skate').onclick = () => { rideAudio.unlock(); beginRide() }
get('skate-map').onclick = openMap
get('skate-pause-button').onclick = () => screen('skate-pause')
get('skate-resume').onclick = () => screen('skate')
get('skate-restart').onclick = () => { resetRide(spotIndex, session.attempt?.challenge, startMarker); screen('skate') }
get('skate-train').onclick = () => {
  startMarker = undefined
  resetRide(0)
  guide.start(true)
  screen('skate')
}
get('skate-practice-next').onclick = () => { guide.dismiss(); openDesk() }
get('skate-quit').onclick = backToMenu
get('skate-challenges').onclick = get('skate-open-desk').onclick = get('skate-result-desk').onclick = openDesk
get('skate-close-desk').onclick = () => screen(returnFromDesk)
get('skate-finish').onclick = () => showRideResult(session.finish())
get('skate-cancel-attempt').onclick = () => {
  session.abandon()
  screen('skate')
}
get('skate-mark-start').onclick = () => { markStart(); screen('skate') }
get('skate-result-free').onclick = () => screen('skate')
get('skate-result-retry').onclick = () => { if (latestResult) startChallenge(latestResult.challenge) }
get('skate-watch').onclick = get('skate-result-watch').onclick = openReplay
get('skate-replay-close').onclick = closeReplay
get('skate-replay-toggle').onclick = () => {
  if (!playback) return
  if (playback.time >= replay.length) playback.time = 0
  playback.playing = !playback.playing
  get('skate-replay-toggle').textContent = playback.playing ? 'Пауза' : 'Воспроизвести'
  redrawSkate = true
}
replaySeek.oninput = () => {
  if (!playback) return
  playback.time = replaySeek.valueAsNumber
  playback.playing = false
  get('skate-replay-toggle').textContent = 'Воспроизвести'
  redrawSkate = true
}
weatherControl.onchange = () => {
  toggleSkate(true)
  redrawSkate = true
  saveRideSettings()
}
cameraControl.onchange = () => {
  rideView?.render(camera, board, orbit, 0, true, rideCamera())
  redrawSkate = true
  saveRideSettings()
}
audioControl.onchange = () => {
  rideAudio.setEnabled(audioControl.checked)
  saveRideSettings()
}
function nextCamera() {
  cameraControl.value = cameraModes[(cameraModes.indexOf(rideCamera()) + 1) % cameraModes.length]
  cameraControl.dispatchEvent(new Event('change'))
}
get('skate-camera-button').onclick = nextCamera
function jumpToSpot(index: number, marker?: typeof startMarker) {
  session.abandon()
  startMarker = marker
  resetRide(index, undefined, marker)
  guide.hide()
  screen('skate')
}
for (const id of ['skate-spots', 'skate-map-spots']) {
  get(id).replaceChildren(...skateSpots.map((spot, index) => {
    const button = document.createElement('button')
    button.textContent = spot.name
    button.onclick = () => jumpToSpot(index)
    return button
  }))
}
const metroButton = document.createElement('button')
metroButton.textContent = 'Метро «Озерки»'
metroButton.onclick = () => jumpToSpot(0, { x: spawn[0], z: spawn[1], yaw: -Math.PI / 2 })
get('skate-map-spots').append(metroButton)
const yardButton = document.createElement('button')
yardButton.textContent = southYard.name
yardButton.onclick = () => jumpToSpot(0, southYard)
get('skate-map-spots').append(yardButton)
const listen = get<HTMLButtonElement>('listen')
listen.onclick = async () => {
  listen.disabled = true
  const status = get('sound-message')
  status.textContent = 'Идёт запись.'
  try { await playTape(); status.textContent = 'Запись закончилась.' }
  catch { status.textContent = 'Браузер не смог включить звук.' }
  finally { listen.disabled = false }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer?.domElement
  if (hadLock && !locked && mode === 'walk') screen('pause')
  hadLock = locked
})
document.addEventListener('mousemove', event => {
  if (mode === 'walk' && hadLock) look(event.movementX, event.movementY, .0024)
})
sceneView.addEventListener('pointerdown', event => {
  if ((mode !== 'walk' && mode !== 'skate') || hadLock || drag) return
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  sceneView.setPointerCapture(event.pointerId)
})
sceneView.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId || hadLock) return
  if (mode === 'skate') orbit -= (event.clientX - drag.x) * .008
  if (mode === 'walk') look(event.clientX - drag.x, event.clientY - drag.y, event.pointerType === 'touch' ? .0062 : .0045)
  drag.x = event.clientX; drag.y = event.clientY
})
window.addEventListener('pointerdown', () => { if (mode === 'skate') rideAudio.unlock() })
window.addEventListener('pointermove', event => {
  if (mode === 'skate' && event.pointerType === 'mouse') rideHud.classList.remove('keyboard-ride')
})
sceneView.addEventListener('lostpointercapture', event => {
  if (drag?.id === event.pointerId) drag = undefined
})
for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-motion]')) {
  const key = button.dataset.motion!
  button.addEventListener('pointerdown', event => {
    if (mode !== 'walk') return
    event.preventDefault()
    button.setPointerCapture(event.pointerId)
    held.add(key)
  })
  button.addEventListener('pointerup', () => held.delete(key))
  button.addEventListener('lostpointercapture', () => held.delete(key))
}

window.addEventListener('keydown', event => {
  const code = event.code
  if ((mode === 'intro' || mode === 'skate' || mode === 'skate-pause') && music.key(event)) return
  if (mode === 'intro' && !event.metaKey && !event.altKey && !event.ctrlKey) {
    if (event.target instanceof HTMLInputElement && event.target.closest('#player')) return
    const choices = [get('start-skate'), get('start-quest'), get('free-walk')]
    if (code === 'ArrowUp' || code === 'ArrowDown') {
      event.preventDefault()
      const i = choices.indexOf(document.activeElement as HTMLElement)
      choices[((i < 0 ? 0 : i) + (code === 'ArrowUp' ? 2 : 1)) % 3].focus()
    } else if (code === 'Enter' && document.activeElement === document.body && !event.repeat) {
      event.preventDefault()
      choices[0].click()
    }
    return
  }
  if (mode === 'skate') {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (!event.repeat) rideAudio.unlock()
    if (arrows.has(code)) {
      event.preventDefault()
      rideHud.classList.add('keyboard-ride')
      held.add(code)
      return
    }
    const trick = skateKey(event)
    if (code === 'Space' && event.target instanceof HTMLButtonElement &&
      event.target.matches(':focus-visible') && !event.target.closest('[hidden]')) return
    if (trick) {
      event.preventDefault()
      rideHud.classList.add('keyboard-ride')
      if (!event.repeat) queueTrick(trick)
      return
    }
    if (event.repeat) return
    if (code === 'KeyR') resetRide(spotIndex, session.attempt?.challenge, startMarker)
    if (code === 'KeyT') markStart()
    if (code === 'KeyM') openMap()
    if (code === 'KeyJ') openDesk()
    if (code === 'KeyV') nextCamera()
    if (code === 'Escape') screen('skate-pause')
    return
  }
  if (mode === 'skate-pause') {
    if (code === 'Escape') screen('skate')
    return
  }
  if (mode === 'skate-desk' || mode === 'skate-result' || mode === 'skate-replay') {
    if (code === 'Escape') {
      if (mode === 'skate-replay') closeReplay()
      else screen(mode === 'skate-desk' ? returnFromDesk : 'skate')
    }
    return
  }
  if (mode !== 'walk') {
    if (code === 'Escape' && (mode === 'pause' || mode === 'notebook' || mode === 'map' || mode === 'interaction' || mode === 'encounter')) screen(skating ? 'skate' : 'walk')
    if (code === 'KeyM' && mode === 'map') screen(skating ? 'skate' : 'walk')
    if (code === 'KeyJ' && mode === 'notebook') screen('walk')
    return
  }
  if (arrows.has(code)) {
    event.preventDefault()
    held.add(code)
    return
  }
  if (event.repeat) return
  if (code === 'Escape' && !hadLock) screen('pause')
  if (code === 'KeyJ') openNotebook()
  if (code === 'KeyM') openMap()
  if (code === 'KeyE') inspect()
})
window.addEventListener('keyup', event => held.delete(event.code))
function clearInput() {
  held.clear()
  actions.length = 0
  touchRide.reset()
  const capture = drag?.id
  drag = undefined
  if (capture !== undefined && sceneView.hasPointerCapture(capture)) sceneView.releasePointerCapture(capture)
}
window.addEventListener('blur', clearInput)
document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput() })

function rideFrame(delta: number) {
  const wasAirborne = board.air
  const wasWallFlip = board.trick === 'Сальто от стены'
  const previousLanding = board.landed, previousCrash = board.collision
  const steer = Number(held.has('KeyD') || held.has('ArrowRight')) - Number(held.has('KeyA') || held.has('ArrowLeft'))
  updateSkate(board, {
    push: held.has('KeyW') || held.has('ArrowUp'),
    reverse: held.has('KeyS') || held.has('ArrowDown'),
    manual: held.has('ShiftLeft') || held.has('ShiftRight') || touchRide.manual,
    throttle: touchRide.throttle,
    steer: steer || touchRide.steer,
    action: actions.shift(),
  }, delta, isBlocked)
  const crashed = board.collision !== previousCrash
  if (crashed) rideAudio.strike('crash')
  else if (board.landed !== previousLanding) rideAudio.strike('land')
  else if (board.air && (!wasAirborne || !wasWallFlip && board.trick === 'Сальто от стены')) rideAudio.strike('pop')
  rideAudio.update(board)
  replay.capture(board, delta)
  const result = session.update(board, delta, crashed)
  guide.update(board)
  const find = album.visit(board)
  if (find) session.message(`Находка · ${find.title} · ${album.found.size}/${album.finds.length}`)
  if (result) showRideResult(result)
}

function animate(now: number) {
  const delta = Math.min(.046, Math.max(0, (now - last) / 1000))
  last = now
  if (mode === 'walk') move(delta)
  if (mode === 'skate') rideFrame(delta)
  const pose = skating ? board : player
  const film = mode === 'skate-replay' ? playback : undefined
  if (film?.playing) {
    film.time = Math.min(replay.length, film.time + delta * .77)
    replaySeek.value = String(film.time)
    if (film.time >= replay.length) {
      film.playing = false
      get('skate-replay-toggle').textContent = 'Воспроизвести'
      redrawSkate = true
    }
  }
  if (renderer && world && !overhead && webglAvailable && (!skating || mode === 'skate' || film?.playing || redrawSkate)) {
    if (mode === 'intro') coverCamera()
    else if (film) {
      const sample = replay.sample(film.time)
      if (sample) rideView?.render(camera, sample, -.68 + film.time * .061, delta, !film.playing || redrawSkate, 'low')
    } else if (skating) rideView?.render(camera, board, orbit, mode === 'skate' ? delta : 0, false, rideCamera())
    else {
      camera.position.set(player.x, player.y, player.z)
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    }
    world.update(mode === 'intro' ? cover : pose, now / 1000)
    visibleBlocks?.(camera.position.x, camera.position.z)
    world.sky.update(camera, now / 1000)
    renderer.render(world.scene, camera)
    redrawSkate = false
  }
  if (now >= nextMap) {
    if (mode === 'walk') {
      refreshObjective()
      drawMap(minimap, player, quest ? stageIndex : -1, 'mini')
    }
    if (mode === 'skate') {
      rideUI.update(board, now)
      drawMap(rideMini, board, -1, 'mini', true, album)
    }
    if (overhead) drawMap(walkingMap, pose, quest ? stageIndex : -1, 'street', skating, album)
    if (mode === 'map') drawMap(chart, pose, quest ? stageIndex : -1, 'overview', skating, album)
    nextMap = now + 95
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)

if (location.hash === '#skate') {
  const spot = new URLSearchParams(location.search).get('spot')
  const starts: Record<string, {x:number; z:number; yaw:number}> = {
    yard: southYard,
    arches: {x:617.23,z:-121.22,yaw:-1.43527},
    aphex: {x:537.28,z:-120.60,yaw:1.45},
  }
  beginRide(spot && Object.hasOwn(starts,spot) ? starts[spot] : undefined)
} else menuScene()
