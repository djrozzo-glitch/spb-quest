import type { SkateInput } from './skate'

export type SkateAction = NonNullable<SkateInput['action']>

export function skateKey(event: Pick<KeyboardEvent, 'code' | 'shiftKey'>): SkateAction | undefined {
  switch (event.code) {
    case 'Space': return 'jump'
    case 'KeyO': return event.shiftKey ? 'grab' : 'flip'
    case 'KeyP': return 'heel'
    case 'KeyL': return 'backflip'
    case 'KeyK': return 'spin'
  }
}

export function skateTouch(controls: HTMLElement, enabled: () => boolean, queue: (action: SkateAction) => void) {
  const stick = controls.querySelector<HTMLElement>('#skate-stick')!
  const knob = stick.querySelector<HTMLElement>('.skate-stick-knob')!
  const manual = controls.querySelector<HTMLButtonElement>('#skate-manual-hold')!
  let stickId: number | undefined
  let manualId: number | undefined
  let throttle = 0, steer = 0

  function move(event: PointerEvent) {
    const rect = stick.getBoundingClientRect()
    const dx = event.clientX - rect.left - rect.width / 2
    const dy = event.clientY - rect.top - rect.height / 2
    const radius = Math.max(1, rect.width * .35)
    const length = Math.hypot(dx, dy)
    const scale = length > radius ? radius / length : 1
    knob.style.translate = `${dx * scale}px ${dy * scale}px`
    const axis = (value: number) => Math.sign(value) * Math.max(0, (Math.abs(value) - .16) / .84)
    steer = axis(dx * scale / radius)
    throttle = -axis(dy * scale / radius)
  }

  function resetStick() {
    const id = stickId
    stickId = undefined
    throttle = steer = 0
    knob.style.removeProperty('translate')
    stick.removeAttribute('data-held')
    if (id !== undefined && stick.hasPointerCapture(id)) stick.releasePointerCapture(id)
  }

  function resetManual() {
    const id = manualId
    manualId = undefined
    manual.setAttribute('aria-pressed', 'false')
    if (id !== undefined && manual.hasPointerCapture(id)) manual.releasePointerCapture(id)
  }

  stick.addEventListener('pointerdown', event => {
    if (!enabled() || stickId !== undefined || event.button !== 0) return
    event.preventDefault()
    stickId = event.pointerId
    stick.setPointerCapture(stickId)
    stick.setAttribute('data-held', '')
    move(event)
  })
  stick.addEventListener('pointermove', event => {
    if (event.pointerId === stickId) move(event)
  })

  manual.addEventListener('pointerdown', event => {
    if (!enabled() || manualId !== undefined || event.button !== 0) return
    event.preventDefault()
    manualId = event.pointerId
    manual.setPointerCapture(manualId)
    manual.setAttribute('aria-pressed', 'true')
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    stick.addEventListener(type, event => { if (event.pointerId === stickId) resetStick() })
    manual.addEventListener(type, event => { if (event.pointerId === manualId) resetManual() })
  }

  for (const button of controls.querySelectorAll<HTMLButtonElement>('[data-trick]')) {
    const action = button.dataset.trick as SkateAction
    button.addEventListener('pointerdown', event => {
      if (!enabled() || event.button !== 0) return
      event.preventDefault()
      queue(action)
    })
    button.addEventListener('click', event => {
      if (enabled() && event.detail === 0) queue(action)
    })
  }
  controls.addEventListener('contextmenu', event => event.preventDefault())
  return {
    get steer() { return steer },
    get throttle() { return throttle },
    get manual() { return manualId !== undefined },
    reset() { resetStick(); resetManual() },
  }
}
