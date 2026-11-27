import * as T from 'three'
import { createStreet } from './street'
import './style.css'

const byId = <TElement extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as TElement

function launch() {
  const renderer = new T.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.21
  byId('scene').append(renderer.domElement)
  const camera = new T.PerspectiveCamera(61, 1, 0.075, 700)
  camera.rotation.order = 'YXZ'
  const street = createStreet()
  const intro = byId('intro')
  const pause = byId('pause-panel')
  const reference = byId('reference-panel')
  const note = byId('note-panel')
  const address = byId('address-panel')
  const complete = byId('complete-panel')
  const hud = byId('hud')
  const viewfinder = byId('viewfinder')
  const feedback = byId('address-feedback')
  const print = byId<HTMLImageElement>('photo-print')
  const location = byId('location')
  const direction = byId('direction')
  const held = new Set<string>()
  const handled = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyJ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'])
  const step = new T.Vector2()
  const projected = new T.Vector3()

  type Mode = 'intro' | 'walking' | 'pause' | 'reference' | 'note' | 'address' | 'complete'
  type Progress = 'search' | 'framing'
  const panels = { intro, pause, reference, note, address, complete }
  let mode: Mode = 'intro'
  let activity: 'walk' | 'quest' = 'walk'
  let progress: Progress = 'search'
  let yaw = Math.PI
  let pitch = -0.015
  let stride = 0
  let last = performance.now()

  function setMode(next: Mode) {
    mode = next
    held.clear()
    for (const [name,panel] of Object.entries(panels)) panel.hidden = name !== mode
    hud.hidden = mode !== 'walking'
    byId('notebook-key').hidden = activity !== 'quest'
    byId('walk-shortcuts').hidden = activity !== 'walk'
    if (mode !== 'walking' && document.pointerLockElement === renderer.domElement) document.exitPointerLock()
    if (mode === 'pause') byId('resume').focus()
    if (mode === 'reference') byId('back').focus()
    if (mode === 'note') byId('close-note').focus()
    if (mode === 'address') byId('close-address').focus()
    if (mode === 'complete') byId('restart').focus()
  }

  function grabPointer() {
    if (document.pointerLockElement || !renderer.domElement.requestPointerLock) return
    try {
      const request = renderer.domElement.requestPointerLock()
      if (request && typeof request.catch === 'function') void request.catch(() => undefined)
    } catch {
      // Arrow keys also control the view.
    }
  }

  function viewpoint(at: 'crossing' | 'gate') {
    if (at === 'gate') {
      camera.position.set(-7.8, 1.65, 126.0)
      yaw = 1.98
      pitch = 0.12
    } else {
      camera.position.set(5.65, 1.65, -29.5)
      yaw = Math.PI - 0.088
      pitch = 0.07
    }
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  }

  function start(at: 'crossing' | 'gate') {
    activity = 'walk'
    viewpoint(at)
    setMode('walking')
    grabPointer()
  }

  function startQuest() {
    activity = 'quest'
    progress = 'search'
    feedback.hidden = true
    print.hidden = true
    print.removeAttribute('src')
    viewpoint('crossing')
    showNote(true)
  }

  function showNote(first = false) {
    byId('note-task').textContent = progress === 'framing'
      ? 'Адрес уже записан. В кадр должны войти обе створки и столбы с фонарями.'
      : 'Найди место и сверь номер на табличке.'
    byId('close-note').textContent = first ? 'Выйти на улицу' : 'Вернуться на улицу'
    setMode('note')
  }

  function resume() {
    setMode('walking')
    grabPointer()
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  }

  function nearGate() {
    return camera.position.x < -4 && camera.position.z > 117 && camera.position.z < 148
  }

  function lookingAtGate() {
    const dx = street.gateCenter.x - camera.position.x
    const dz = street.gateCenter.z - camera.position.z
    const distance = Math.hypot(dx,dz)
    return nearGate() && distance < 16 && (-dx*Math.sin(yaw)-dz*Math.cos(yaw))/distance > .68
  }

  function canFrameGate() {
    if (camera.position.distanceTo(street.gateCenter) > 27 || camera.position.x < street.gateCenter.x + 2) return false
    camera.updateMatrixWorld(true)
    const halfWidth = Math.min(.85,1020/innerWidth)-.02
    const halfHeight = Math.min(.73,560/innerHeight)-.02
    let left = 1, right = -1
    for (const corner of street.gateFrame) {
      projected.copy(corner).project(camera)
      if (projected.z < -1 || projected.z > 1 || Math.abs(projected.x) > halfWidth || Math.abs(projected.y) > halfHeight) return false
      left = Math.min(left,projected.x)
      right = Math.max(right,projected.x)
    }
    return right-left > .23
  }

  function chooseAddress(button: HTMLButtonElement) {
    if (mode !== 'address') return
    if (button.dataset.address !== '27–29') {
      feedback.textContent = 'Этот номер пока не сходится с табличкой. Проверь столб у ворот.'
      feedback.hidden = false
      return
    }
    progress = 'framing'
    resume()
  }

  function takePhoto() {
    if (!canFrameGate()) return
    renderer.render(street.scene,camera)
    print.src = renderer.domElement.toDataURL('image/jpeg',.84)
    print.hidden = false
    setMode('complete')
  }

  function update(delta: number) {
    if (held.has('ArrowLeft')) yaw += delta * 1.75
    if (held.has('ArrowRight')) yaw -= delta * 1.75
    const vertical = Number(held.has('PageUp'))-Number(held.has('PageDown'))
    pitch = T.MathUtils.clamp(pitch + vertical * delta * .9,-1.2,1.2)
    step.set(Number(held.has('KeyD')) - Number(held.has('KeyA')),
      Number(held.has('KeyW') || held.has('ArrowUp')) - Number(held.has('KeyS') || held.has('ArrowDown')))
    let walking = false
    if (step.lengthSq() > 0) {
      step.normalize().multiplyScalar(delta * 3.65)
      const { x,z } = camera.position
      const nextX = x + Math.cos(yaw) * step.x - Math.sin(yaw) * step.y
      const nextZ = z - Math.sin(yaw) * step.x - Math.cos(yaw) * step.y
      if (!street.isBlocked(nextX,z)) camera.position.x = nextX
      if (!street.isBlocked(camera.position.x,nextZ)) camera.position.z = nextZ
      walking = Math.hypot(x-camera.position.x,z-camera.position.z) > 0.001
    }
    if (walking) stride += delta * 11
    const floor = street.floor(camera.position.x,camera.position.z)
    camera.position.y = T.MathUtils.lerp(camera.position.y,floor + 1.65 + (walking ? Math.sin(stride) * 0.027 : 0),Math.min(1,delta * 12))
    camera.rotation.set(pitch,yaw,0,'YXZ')
    const quest = activity === 'quest'
    const framing = quest && progress === 'framing'
    const ready = framing && canFrameGate()
    viewfinder.hidden = !framing
    viewfinder.dataset.ready = String(ready)
    const place = nearGate() && (!quest || framing) ? 'Дом №27–29'
      : Math.abs(camera.position.z) < 12 ? 'Перекрёсток с Пестеля' : 'Моховая улица'
    let cue = 'Иди по Моховой на юг. Ворота №27–29 будут справа.'
    if (!quest && nearGate()) cue = 'E · Архивные фотографии ворот'
    if (quest && !framing) cue = lookingAtGate() ? 'E · Сверить номер' : 'Найди ограду с двумя фонарями. J · записка'
    if (framing) cue = ready ? 'F · Сделать снимок' : 'Наведи рамку на створки и фонари. Если они не помещаются, отойди на шаг.'
    if (location.textContent !== place) location.textContent = place
    if (direction.textContent !== cue) direction.textContent = cue
  }

  byId('start').onclick = () => start('crossing')
  byId('start-quest').onclick = startQuest
  byId('start-gate').onclick = () => start('gate')
  byId('to-crossing').onclick = () => start('crossing')
  byId('to-gate').onclick = () => start('gate')
  byId('resume').onclick = resume
  byId('back').onclick = resume
  byId('close-note').onclick = resume
  byId('close-address').onclick = resume
  byId('to-menu').onclick = () => setMode('intro')
  byId('restart').onclick = startQuest
  byId('free-walk').onclick = () => start('gate')
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-address]')) {
    button.onclick = () => chooseAddress(button)
  }
  renderer.domElement.addEventListener('click', () => { if (mode === 'walking') grabPointer() })
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && mode === 'walking') setMode('pause')
  })
  document.addEventListener('mousemove', event => {
    if (mode !== 'walking' || document.pointerLockElement !== renderer.domElement) return
    yaw -= event.movementX * 0.0023
    pitch = T.MathUtils.clamp(pitch - event.movementY * 0.0022, -1.2, 1.2)
  })
  window.addEventListener('keydown', event => {
    if ((mode === 'reference' || mode === 'note' || mode === 'address') && event.code === 'Escape') {
      event.preventDefault()
      setMode('pause')
      return
    }
    if (mode !== 'walking') return
    if (event.code === 'Escape' && !document.pointerLockElement) setMode('pause')
    if (!handled.has(event.code)) return
    event.preventDefault()
    switch (event.code) {
      case 'KeyJ':
        if (!event.repeat && activity === 'quest') showNote()
        break
      case 'KeyE':
        if (event.repeat) break
        if (activity === 'walk' && nearGate()) setMode('reference')
        if (activity === 'quest' && progress === 'search' && lookingAtGate()) {
          feedback.hidden = true
          setMode('address')
        }
        break
      case 'KeyF':
        if (!event.repeat && activity === 'quest' && progress === 'framing') takePhoto()
        break
      default:
        held.add(event.code)
    }
  })
  window.addEventListener('keyup', event => held.delete(event.code))
  window.addEventListener('blur', () => held.clear())
  window.addEventListener('resize',resize)

  viewpoint('gate')
  // Start with the same courtyard view available in the walking mode.
  camera.position.set(-6.45,1.87,122.3)
  camera.lookAt(-21.4,6.1,134.2)
  resize()
  renderer.setAnimationLoop(time => {
    const delta = Math.min(0.045, Math.max(0, (time-last)/1000))
    last = time
    if (mode === 'walking') update(delta)
    renderer.render(street.scene,camera)
  })
}

try { launch() }
catch (error) {
  console.error(error)
  byId('intro').hidden = true
  byId('error').hidden = false
}
