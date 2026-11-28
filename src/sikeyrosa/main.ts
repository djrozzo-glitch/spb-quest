import * as T from 'three'
import { isBlocked, spawn, stages, type Stage } from './district'
import { tales, type Tale } from './folklore'
import { streetAudio } from './street-audio'
import { districtMap } from './map'
import { playTape } from './tape'
import { buildWorld } from './world'
import './style.css'

const get = <Element extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as Element
const sceneView = get('view')
const hud = get('hud')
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
const witnessed = new Set<Tale>()
const heard = new Set<Tale>()
const cueText = get('spirit-cue')
const actionLabel = get('inspect-label')
const panels = Object.fromEntries(['intro', 'pause', 'notebook', 'map', 'interaction', 'encounter', 'complete']
  .map(name => [name, get(name)]))
type Mode = 'intro' | 'walk' | 'pause' | 'notebook' | 'map' | 'interaction' | 'encounter' | 'complete'

const held = new Set<string>()
const arrows = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'ShiftLeft', 'ShiftRight'])
const camera = new T.PerspectiveCamera(64, 1, .075, 2700)
camera.rotation.order = 'YXZ'
const player = { x: spawn[0], y: 1.66, z: spawn[1], yaw: Math.PI / 2, pitch: -.055 }
let renderer: T.WebGLRenderer | undefined
let world: ReturnType<typeof buildWorld> | undefined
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

function setView(chooseMap: boolean) {
  overhead = chooseMap || !webglAvailable
  walkingMap.hidden = !overhead
  if (renderer) renderer.domElement.hidden = overhead
  switchView.disabled = !webglAvailable
  switchView.textContent = overhead && webglAvailable ? 'Вернуться в 3D' : 'Вид сверху'
  switchView.setAttribute('aria-pressed', String(overhead))
  notice.hidden = webglAvailable
  get('reticle').hidden = overhead
  nextMap = 0
}

function resize() {
  camera.aspect = Math.max(1, sceneView.clientWidth) / Math.max(1, sceneView.clientHeight)
  camera.updateProjectionMatrix()
  renderer?.setSize(sceneView.clientWidth, sceneView.clientHeight, false)
  nextMap = 0
}

try {
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.55))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.19
  world = buildWorld()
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
} catch {
  renderer?.dispose()
  renderer = undefined
  world = undefined
}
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
  ambience.walk(mode === 'walk')
  held.clear()
  drag = undefined
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== mode
  hud.hidden = mode !== 'walk'
  if (mode !== 'walk' && document.pointerLockElement) document.exitPointerLock()
  if (mode === 'walk') refreshObjective()
  else if (mode === 'pause') get('resume').focus()
  else if (mode === 'map') get('close-map').focus()
  else if (mode === 'notebook') get('close-notebook').focus()
  else if (mode === 'encounter') get('close-encounter').focus()
  else if (mode === 'interaction') {
    (options.querySelector('button') ?? collect).focus()
  } else if (mode === 'complete') get('listen').focus()
  nextMap = 0
}

function begin(asQuest: boolean) {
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
  if (mode !== 'walk') return
  const list = stages.map((entry, index) => {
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
get('main-menu').onclick = () => screen('intro')
get('pause-button').onclick = () => screen('pause')
get('map-button').onclick = openMap
get('close-map').onclick = continueWalk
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
  if (mode !== 'walk' || hadLock) return
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY }
  sceneView.setPointerCapture(event.pointerId)
})
sceneView.addEventListener('pointermove', event => {
  if (mode !== 'walk' || drag?.id !== event.pointerId || hadLock) return
  look(event.clientX - drag.x, event.clientY - drag.y, event.pointerType === 'touch' ? .0062 : .0045)
  drag.x = event.clientX; drag.y = event.clientY
})
sceneView.addEventListener('lostpointercapture', () => { drag = undefined })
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
  if (mode !== 'walk') {
    if (code === 'Escape' && (mode === 'pause' || mode === 'notebook' || mode === 'map' || mode === 'interaction' || mode === 'encounter')) screen('walk')
    if (code === 'KeyM' && mode === 'map') screen('walk')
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
window.addEventListener('blur', () => held.clear())

function animate(now: number) {
  const delta = Math.min(.046, Math.max(0, (now - last) / 1000))
  last = now
  if (mode === 'walk') move(delta)
  if (renderer && world && !overhead && webglAvailable) {
    camera.position.set(player.x, player.y, player.z)
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ')
    world.update(player, now / 1000)
    renderer.render(world.scene, camera)
  }
  if (now >= nextMap) {
    if (mode === 'walk') {
      refreshObjective()
      drawMap(minimap, player, quest ? stageIndex : -1, 'mini')
    }
    if (overhead) drawMap(walkingMap, player, quest ? stageIndex : -1, 'street')
    if (mode === 'map') drawMap(chart, player, quest ? stageIndex : -1, 'overview')
    nextMap = now + 95
  }
  requestAnimationFrame(animate)
}
requestAnimationFrame(animate)
