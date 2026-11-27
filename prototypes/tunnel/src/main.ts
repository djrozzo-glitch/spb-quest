import * as T from 'three'
import { ClubAudio } from './audio'
import { makeWorld } from './world'
import './style.css'

function element<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id)! as T
}

function launch() {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.13
  element('world').append(renderer.domElement)

  const camera = new T.PerspectiveCamera(69, 1, 0.055, 65)
  camera.rotation.order = 'YXZ'
  const world = makeWorld()
  const audio = new ClubAudio(world.soundSources)

  const intro = element('intro')
  const pausePanel = element('pause-panel')
  const endPanel = element('end-panel')
  const hud = element('hud')
  const actions = element('actions')
  const objective = element('objective')
  const location = element('location')
  const inventory = element('inventory')
  const interaction = element('interaction')
  const subtitle = element('subtitle')
  const mute = element<HTMLButtonElement>('mute')
  const retry = element<HTMLButtonElement>('restart')
  const resume = element<HTMLButtonElement>('resume')

  const steps = [
    {
      text: 'Спустись по лестнице к двери бомбоубежища.',
      action: 'Открыть дверь',
      target: new T.Vector3(0.08, 1.6, 2.58),
    },
    {
      text: 'Найди диджея за решёткой в дальнем конце зала.',
      action: 'Поговорить с диджеем',
      target: new T.Vector3(3.61, 1.59, -5.54),
    },
    {
      text: 'Проверь микшер на столе между вертушками.',
      action: 'Проверить микшер',
      target: world.mixer,
    },
    {
      text: 'Возьми кабель из кейса в боковой нише у входа.',
      action: 'Взять кабель',
      target: world.spare.position,
    },
    {
      text: 'Вернись к микшеру и подключи правый канал.',
      action: 'Подключить кабель',
      target: world.mixer,
    },
    {
      text: 'Открой правый канал на микшере и послушай обе колонки.',
      action: 'Открыть правый канал',
      target: world.mixer,
    },
  ]
  const keys = new Set<string>()
  const walk = new T.Vector2()
  const keysToCapture = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
  const spawn = new T.Vector3(0.02, world.floorHeight(9.82) + 1.63, 9.82)
  const radius = 0.22
  const clock = new T.Clock()

  let stage = 0
  let mode: 'intro' | 'active' | 'pause' | 'end' = 'intro'
  let yaw = 0
  let pitch = 0
  let doorOpen = 0
  let footTime = 0
  let subtitleUntil = 0
  let muted = false
  let hintAction = ''

  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(innerWidth, innerHeight)
  }

  function speak(name: string, text: string, seconds = 8) {
    element('speaker').textContent = name
    element('line').textContent = text
    subtitleUntil = clock.elapsedTime + seconds
    subtitle.hidden = false
  }

  function changeMode(next: typeof mode) {
    mode = next
    intro.hidden = mode !== 'intro'
    hud.hidden = mode !== 'active'
    actions.hidden = mode !== 'active' && mode !== 'pause'
    pausePanel.hidden = mode !== 'pause'
    endPanel.hidden = mode !== 'end'
    audio.setPaused(mode === 'intro' || mode === 'pause')
    keys.clear()
    if (mode !== 'active' && document.pointerLockElement === renderer.domElement) document.exitPointerLock()
    if (mode === 'pause') resume.focus()
    if (mode === 'end') retry.focus()
  }

  function capturePointer() {
    if (!renderer.domElement.requestPointerLock || document.pointerLockElement) return
    try {
      const request = renderer.domElement.requestPointerLock()
      if (request && typeof request.catch === 'function') void request.catch(() => undefined)
    } catch {
      // Keyboard turning remains available outside pointer lock.
    }
  }

  function startAudio() {
    void audio.start().catch(() => {
      mute.textContent = 'Звук недоступен'
      mute.disabled = true
    })
  }

  function refreshStage() {
    objective.textContent = steps[stage]?.text ?? ''
    inventory.hidden = stage !== 4
    world.spare.visible = stage < 4
    world.fixedCable.visible = stage >= 5
    world.repairAudio(stage >= 5, stage >= 6)
  }

  function play() {
    stage = 0
    doorOpen = 0
    yaw = 0
    pitch = -0.13
    footTime = 0
    subtitleUntil = 0
    subtitle.hidden = true
    camera.position.copy(spawn)
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    refreshStage()
    changeMode('active')
    capturePointer()
    startAudio()
  }

  function occupied(x: number, z: number) {
    if (stage === 0 && Math.abs(x) < 1 && Math.abs(z - 2.33) < 0.14 + radius) return true
    if (world.outsideWalkway(x, z)) return true
    return world.obstacles.some((obstacle) =>
      x + radius > obstacle.left && x - radius < obstacle.right &&
      z + radius > obstacle.front && z - radius < obstacle.back,
    )
  }

  function move(delta: number) {
    if (keys.has('ArrowLeft')) yaw += 2.1 * delta
    if (keys.has('ArrowRight')) yaw -= 2.1 * delta
    walk.set(
      Number(keys.has('KeyD')) - Number(keys.has('KeyA')),
      Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')),
    )
    let moving = false
    if (walk.lengthSq() > 0) {
      walk.normalize().multiplyScalar(delta * 3.25)
      const { x, z } = camera.position
      const nextX = x + Math.cos(yaw) * walk.x - Math.sin(yaw) * walk.y
      const nextZ = z - Math.sin(yaw) * walk.x - Math.cos(yaw) * walk.y
      if (!occupied(nextX, z)) camera.position.x = nextX
      if (!occupied(camera.position.x, nextZ)) camera.position.z = nextZ
      moving = Math.hypot(x - camera.position.x, z - camera.position.z) > 0.001
    }
    if (moving) footTime += delta * 10.8
    const headBob = moving ? Math.sin(footTime) * 0.026 : 0
    camera.position.y = T.MathUtils.lerp(camera.position.y, world.floorHeight(camera.position.z) + 1.63 + headBob, Math.min(1, delta * 13))
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
  }

  function available() {
    if (mode !== 'active' || stage >= steps.length) return false
    const inClub = camera.position.z < 2.25
    if ((stage === 0 && inClub) || (stage > 0 && !inClub)) return false
    const target = steps[stage].target
    const dx = target.x - camera.position.x
    const dz = target.z - camera.position.z
    const distance = Math.hypot(dx, dz)
    if (distance > 1.85) return false
    return distance < 0.46 || (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / distance > 0.48
  }

  function showInteraction(action: string) {
    interaction.hidden = !action
    if (hintAction === action) return
    hintAction = action
    const key = document.createElement('kbd')
    key.textContent = 'E'
    interaction.replaceChildren(key, action)
  }

  function interact() {
    if (!available()) return
    const activeStep = stage++
    showInteraction('')
    refreshStage()
    switch (activeStep) {
      case 0:
        audio.click('door')
        speak('Из бункера', 'Осторожно, дверь тяжёлая. Звукарь? Иди по красной трубе до решётки.')
        break
      case 1:
        speak('Диджей', 'Пластинка крутится, левый канал живой. Глянь на микшер, пока я держу тестовый трек.')
        break
      case 2:
        speak('Микшер', 'Штекер правого выхода болтается. Запасной кабель лежит в кейсе у входа.')
        break
      case 3:
        audio.click('cable')
        speak('Кейс', 'Нашёлся запасной сигнальный кабель.')
        break
      case 4:
        audio.click('cable')
        speak('Диджей', 'Контакт есть. Давай теперь правый канал.')
        break
      case 5:
        audio.click('switch')
        changeMode('end')
        break
    }
  }

  element('start').addEventListener('click', play)
  retry.addEventListener('click', play)
  resume.addEventListener('click', () => {
    changeMode('active')
    capturePointer()
    startAudio()
  })
  element('pause').addEventListener('click', () => {
    if (mode === 'active') changeMode('pause')
  })
  mute.addEventListener('click', () => {
    muted = !muted
    audio.setMuted(muted)
    mute.textContent = muted ? 'Звук выкл.' : 'Звук вкл.'
    mute.setAttribute('aria-pressed', String(muted))
    if (!muted) startAudio()
  })
  renderer.domElement.addEventListener('click', () => {
    if (mode === 'active') {
      capturePointer()
      startAudio()
    }
  })
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && mode === 'active') changeMode('pause')
  })
  document.addEventListener('mousemove', (event) => {
    if (mode !== 'active' || document.pointerLockElement !== renderer.domElement) return
    yaw -= event.movementX * 0.0024
    pitch = T.MathUtils.clamp(pitch - event.movementY * 0.0022, -1.26, 1.26)
  })
  window.addEventListener('keydown', (event) => {
    if (mode !== 'active') return
    if (event.code === 'Escape' && !document.pointerLockElement) changeMode('pause')
    if (!keysToCapture.has(event.code)) return
    event.preventDefault()
    if (event.code === 'KeyE') {
      if (!event.repeat) interact()
      return
    }
    keys.add(event.code)
  })
  window.addEventListener('keyup', (event) => keys.delete(event.code))
  window.addEventListener('blur', () => keys.clear())
  window.addEventListener('resize', resize)

  function animate() {
    const delta = Math.min(clock.getDelta(), 0.05)
    const time = clock.elapsedTime
    if (mode === 'intro') {
      camera.position.copy(spawn)
      camera.position.x = 0.32 * Math.sin(time * 0.34)
      camera.lookAt(0.64, 1.75, 2.55)
    }
    if (mode === 'active') {
      move(delta)
      const zone = camera.position.z > 7.8 ? 'Зверинская улица' : camera.position.z > 2.35 ? 'Спуск' : camera.position.z < -4.25 ? 'Диджейка' : 'Танцпол'
      if (zone !== location.textContent) location.textContent = zone
      if (time > subtitleUntil) subtitle.hidden = true
      showInteraction(available() ? steps[stage].action : '')
    }

    doorOpen = T.MathUtils.lerp(doorOpen, Number(stage > 0), Math.min(1, delta * 8.5))
    world.door.rotation.y = doorOpen * 1.67
    world.beacon.visible = mode === 'active' && stage < steps.length
    if (world.beacon.visible) {
      const target = steps[stage].target
      world.beacon.position.set(target.x, target.y + 0.39 + Math.sin(time * 3.2) * 0.08, target.z)
      world.beacon.rotation.y = time * 1.9
    }
    for (const record of world.records) record.rotation.y = time * 3.49
    world.dj.rotation.y = -0.16 + Math.sin(time * 2.7) * 0.046
    if (mode === 'active' || mode === 'end') audio.update(camera, yaw, pitch, doorOpen, stage >= 6)
    renderer.render(world.scene, camera)
  }

  resize()
  renderer.setAnimationLoop(animate)
}

try {
  launch()
} catch (error) {
  console.error(error)
  element('intro').hidden = true
  element('error-panel').hidden = false
}
